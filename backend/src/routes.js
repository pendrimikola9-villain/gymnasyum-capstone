const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const pool = require('./db');
const { authenticateToken, authorizeAdmin, validateBody } = require('./middlewares');
const {
  loginSchema,
  createTemplateSchema,
  createTaskSchema,
  updateStatusSchema,
} = require('./validators');

const router = express.Router();

// Helper: Klasifikasi risiko ke layanan Python AI (dengan fallback lokal otomatis)
async function classifyTaskRisk(task, checkedCount, totalItems) {
  const now = new Date();
  const start = new Date(task.scheduled_start);
  const due = new Date(task.due_at);
  const totalDuration = Math.max((due - start) / 60000, 1);
  const elapsedMinutes = Math.max((now - start) / 60000, 0);
  const progressRatio = totalItems > 0 ? checkedCount / totalItems : 0;

  try {
    const response = await axios.post(
      `${process.env.AI_API_URL}/predict-risk`,
      {
        estimated_duration: totalDuration,
        elapsed_minutes: elapsedMinutes,
        progress_ratio: progressRatio,
        status: task.status,
      },
      { timeout: 2500 }
    );
    return response.data.risk_label;
  } catch (err) {
    if (task.status === 'completed') return now <= due ? 'On Track' : 'At Risk';
    if (now > due) return 'At Risk';
    if (elapsedMinutes / totalDuration > 0.7 && progressRatio < 0.5) return 'Need Attention';
    return 'On Track';
  }
}

// 1. LOGIN (Admin & Staf)
router.post('/auth/login', validateBody(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ status: 'fail', message: 'Email atau password salah.' });
    }

    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      status: 'success',
      data: {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      },
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 2. DATA REFERENSI UNTUK FORM ADMIN (Staf, Kategori, Template)
router.get('/meta', authenticateToken, async (req, res) => {
  try {
    const [staffs, categories, templates] = await Promise.all([
      pool.query("SELECT id, name, email FROM users WHERE role = 'staff' ORDER BY name ASC"),
      pool.query('SELECT * FROM job_categories ORDER BY id ASC'),
      pool.query(`
        SELECT t.*, c.name AS category_name,
        COALESCE(json_agg(
          json_build_object('id', i.id, 'step_order', i.step_order, 'item_name', i.item_name)
          ORDER BY i.step_order
        ) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
        FROM checklist_templates t
        LEFT JOIN job_categories c ON t.category_id = c.id
        LEFT JOIN checklist_template_items i ON t.id = i.template_id
        GROUP BY t.id, c.name
        ORDER BY t.id DESC
      `),
    ]);

    res.json({
      status: 'success',
      data: {
        staffs: staffs.rows,
        categories: categories.rows,
        templates: templates.rows,
      },
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 3. ADMIN: BUAT TEMPLATE CHECKLIST DINAMIS
router.post('/templates', authenticateToken, authorizeAdmin, validateBody(createTemplateSchema), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { category_id, title, estimated_duration_minutes, items } = req.body;

    const tplRes = await client.query(
      'INSERT INTO checklist_templates (category_id, title, estimated_duration_minutes) VALUES ($1, $2, $3) RETURNING *',
      [category_id, title, estimated_duration_minutes]
    );
    const template = tplRes.rows[0];

    for (let idx = 0; idx < items.length; idx++) {
      await client.query(
        'INSERT INTO checklist_template_items (template_id, step_order, item_name) VALUES ($1, $2, $3)',
        [template.id, idx + 1, items[idx]]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ status: 'success', data: template });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    client.release();
  }
});

// 4. ADMIN: JADWALKAN TUGAS KE STAF (Salin butir checklist otomatis)
router.post('/tasks', authenticateToken, authorizeAdmin, validateBody(createTaskSchema), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { template_id, assigned_to, title, scheduled_start, due_at } = req.body;

    const taskRes = await client.query(
      `INSERT INTO tasks (template_id, assigned_to, assigned_by, title, scheduled_start, due_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [template_id, assigned_to, req.user.id, title, scheduled_start, due_at]
    );
    const newTask = taskRes.rows[0];

    const tplItems = await client.query(
      'SELECT step_order, item_name FROM checklist_template_items WHERE template_id = $1 ORDER BY step_order ASC',
      [template_id]
    );

    for (const item of tplItems.rows) {
      await client.query(
        'INSERT INTO task_checklist_items (task_id, step_order, item_name) VALUES ($1, $2, $3)',
        [newTask.id, item.step_order, item.item_name]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ status: 'success', data: newTask });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    client.release();
  }
});

// 5. ADMIN & STAF: AMBIL DAFTAR TUGAS BESERTA BUTIR CHECKLIST
router.get('/tasks', authenticateToken, async (req, res) => {
  try {
    const isStaff = req.user.role === 'staff';
    const query = `
      SELECT t.*, u.name AS staff_name, c.name AS category_name,
      COALESCE(json_agg(
        json_build_object(
          'id', ci.id,
          'step_order', ci.step_order,
          'item_name', ci.item_name,
          'is_checked', ci.is_checked,
          'checked_at', ci.checked_at
        ) ORDER BY ci.step_order
      ) FILTER (WHERE ci.id IS NOT NULL), '[]') AS checklist_items
      FROM tasks t
      JOIN users u ON t.assigned_to = u.id
      LEFT JOIN checklist_templates tpl ON t.template_id = tpl.id
      LEFT JOIN job_categories c ON tpl.category_id = c.id
      LEFT JOIN task_checklist_items ci ON t.id = ci.task_id
      ${isStaff ? 'WHERE t.assigned_to = $1' : ''}
      GROUP BY t.id, u.name, c.name
      ORDER BY t.scheduled_start DESC
    `;

    const result = isStaff
      ? await pool.query(query, [req.user.id])
      : await pool.query(query);

    res.json({ status: 'success', data: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 6. STAF: CENTANG / BATAL CENTANG BUTIR CHECKLIST
router.patch('/tasks/:taskId/checklist/:itemId', authenticateToken, async (req, res) => {
  try {
    const { taskId, itemId } = req.params;
    const { is_checked } = req.body;

    const updated = await pool.query(
      `UPDATE task_checklist_items
       SET is_checked = $1, checked_at = CASE WHEN $1 = TRUE THEN NOW() ELSE NULL END
       WHERE id = $2 AND task_id = $3 RETURNING *`,
      [Boolean(is_checked), itemId, taskId]
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Item checklist tidak ditemukan.' });
    }

    res.json({ status: 'success', data: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 7. STAF: PERBARUI STATUS TUGAS & HITUNG RISIKO AI
router.patch('/tasks/:id/status', authenticateToken, validateBody(updateStatusSchema), async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const taskCheck = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (taskCheck.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Tugas tidak ditemukan.' });
    }

    const existingTask = taskCheck.rows[0];
    const itemsRes = await pool.query('SELECT is_checked FROM task_checklist_items WHERE task_id = $1', [id]);
    const totalItems = itemsRes.rowCount;
    const checkedCount = itemsRes.rows.filter((r) => r.is_checked).length;

    const updatedTask = { ...existingTask, status };
    const riskLabel = await classifyTaskRisk(updatedTask, checkedCount, totalItems);

    const setClauses = ['status = $1', 'risk_label = $2'];
    if (Object.prototype.hasOwnProperty.call(existingTask, 'started_at')) {
      if (status === 'in_progress' || status === 'completed') {
        setClauses.push('started_at = COALESCE(started_at, NOW())');
      }
    }
    if (Object.prototype.hasOwnProperty.call(existingTask, 'completed_at')) {
      if (status === 'completed') {
        setClauses.push('completed_at = NOW()');
      } else {
        setClauses.push('completed_at = NULL');
      }
    }

    const result = await pool.query(
      `UPDATE tasks SET ${setClauses.join(', ')} WHERE id = $3 RETURNING *`,
      [status, riskLabel, id]
    );

    res.json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    console.error('Error PATCH /tasks/:id/status:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 8. ADMIN: RINGKASAN DASBOR & GENERATIVE AI SUMMARY
router.get('/dashboard/summary', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const [statsRes, latestAiRes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total_tasks,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
          COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_count,
          COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count,
          COUNT(*) FILTER (WHERE risk_label = 'On Track')::int AS on_track_count,
          COUNT(*) FILTER (WHERE risk_label = 'Need Attention')::int AS need_attention_count,
          COUNT(*) FILTER (WHERE risk_label = 'At Risk')::int AS at_risk_count
        FROM tasks
      `),
      pool.query('SELECT * FROM ai_summaries ORDER BY created_at DESC LIMIT 1'),
    ]);

    res.json({
      status: 'success',
      data: {
        stats: statsRes.rows[0],
        latest_ai_summary: latestAiRes.rows[0] || null,
      },
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 9. ADMIN: PICU PEMBUATAN RINGKASAN OPERASIONAL GENERATIVE AI
router.post('/dashboard/ai-summary', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const tasksRes = await pool.query(`
      SELECT t.id, t.title, t.status, t.risk_label, t.due_at, u.name AS staff_name
      FROM tasks t JOIN users u ON t.assigned_to = u.id
      ORDER BY t.due_at ASC LIMIT 20
    `);

    let summaryText = '';
    try {
      const aiRes = await axios.post(
        `${process.env.AI_API_URL}/generate-summary`,
        { tasks: tasksRes.rows },
        { timeout: 8000 }
      );
      summaryText = aiRes.data.summary_text;
    } catch (err) {
      const atRisk = tasksRes.rows.filter((t) => t.risk_label !== 'On Track');
      summaryText =
        atRisk.length > 0
          ? `[Mode Fallback] Terdapat ${atRisk.length} tugas yang memerlukan perhatian Admin: ${atRisk
              .map((t) => `${t.title} (${t.staff_name} - ${t.risk_label})`)
              .join('; ')}. Segera lakukan pengecekan lapangan.`
          : '[Mode Fallback] Seluruh tugas operasional hari ini berada dalam kondisi On Track dan berjalan sesuai jadwal.';
    }

    const saved = await pool.query(
      'INSERT INTO ai_summaries (summary_date, summary_text, priority_tasks_json) VALUES (CURRENT_DATE, $1, $2) RETURNING *',
      [summaryText, JSON.stringify(tasksRes.rows.filter((t) => t.risk_label !== 'On Track'))]
    );

    res.json({ status: 'success', data: saved.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;