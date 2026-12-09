const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const pool = require('./db');
const { authenticateToken, authorizeAdmin, validateBody } = require('./middlewares');
const {
  loginSchema,
  createTemplateSchema,
  updateStatusSchema,
} = require('./validators');

const router = express.Router();
const AI_URL = process.env.AI_API_URL || process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';
const JWT_SECRET = process.env.JWT_SECRET || 'gymnasyum_secret_key_2026';

// Otomatis pastikan akun demo, kategori Lainnya, dan kolom tambahan tersedia
async function ensureDemoUsersAndDefaults() {
  try {
    const hashedPassword = await bcrypt.hash('secret', 10);

    const demoAccounts = [
      { name: 'Admin Gymnasyum', email: 'admin@gymnasyum.id', role: 'admin' },
      { name: 'Budi Santoso (OB)', email: 'budi@gymnasyum.id', role: 'staff' },
    ];

    let staffId = null;

    for (const acc of demoAccounts) {
      const existing = await pool.query('SELECT id FROM users WHERE email = $1', [acc.email]);
      if (existing.rowCount === 0) {
        const inserted = await pool.query(
          'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
          [acc.name, acc.email, hashedPassword, acc.role]
        );
        if (acc.role === 'staff') staffId = inserted.rows[0].id;
      } else {
        await pool.query(
          'UPDATE users SET password_hash = $1, role = $2 WHERE email = $3',
          [hashedPassword, acc.role, acc.email]
        );
        if (acc.role === 'staff') staffId = existing.rows[0].id;
      }
    }

    if (staffId) {
      await pool.query('UPDATE tasks SET assigned_to = $1 WHERE assigned_to IS NULL', [staffId]);
    }

    const otherCatName = 'Lainnya / Tugas Dadakan';
    let otherCatRes = await pool.query(
      'SELECT id FROM job_categories WHERE LOWER(name) = LOWER($1)',
      [otherCatName]
    );
    if (otherCatRes.rowCount === 0) {
      otherCatRes = await pool.query(
        'INSERT INTO job_categories (name) VALUES ($1) RETURNING id',
        [otherCatName]
      );
    }

    const otherCatId = otherCatRes.rows[0].id;
    const adhocTplRes = await pool.query(
      'SELECT id FROM checklist_templates WHERE category_id = $1 AND LOWER(title) = LOWER($2)',
      [otherCatId, 'Tugas Dadakan / Lainnya']
    );
    if (adhocTplRes.rowCount === 0) {
      await pool.query(
        'INSERT INTO checklist_templates (category_id, title, estimated_duration_minutes) VALUES ($1, $2, $3)',
        [otherCatId, 'Tugas Dadakan / Lainnya', 30]
      );
    }

    await pool.query(
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()'
    );

    await pool.query(
      "ALTER TABLE staff_todos ADD COLUMN IF NOT EXISTS frequency VARCHAR(20) DEFAULT 'daily'"
    );

    await pool.query(
      'ALTER TABLE staff_todos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()'
    );

    await pool.query(
      "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS recurrence VARCHAR(20) DEFAULT 'once'"
    );
  } catch (err) {
    console.error('Info sinkronisasi data default:', err.message);
  }
}

ensureDemoUsersAndDefaults();

// Helper: Reset otomatis catatan mandiri (staff_todos) yang sudah lewat periode hari/minggu/bulan (WITA)
async function autoResetExpiredTodos() {
  await pool.query(
    'ALTER TABLE staff_todos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()'
  );

  await pool.query(`
    UPDATE staff_todos
    SET is_done = FALSE, updated_at = NOW()
    WHERE is_done = TRUE
      AND (
        (COALESCE(frequency, 'daily') = 'daily'
          AND (COALESCE(updated_at, created_at) AT TIME ZONE 'Asia/Makassar')::date
              < (NOW() AT TIME ZONE 'Asia/Makassar')::date)
        OR
        (frequency = 'weekly'
          AND DATE_TRUNC('week', COALESCE(updated_at, created_at) AT TIME ZONE 'Asia/Makassar')
              < DATE_TRUNC('week', NOW() AT TIME ZONE 'Asia/Makassar'))
        OR
        (frequency = 'monthly'
          AND DATE_TRUNC('month', COALESCE(updated_at, created_at) AT TIME ZONE 'Asia/Makassar')
              < DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Makassar'))
      )
  `);
}

// Helper: Hitung tanggal siklus berikutnya untuk tugas rutin (Harian / Mingguan / Bulanan)
function getNextCycleDates(scheduledStart, dueAt, recurrence) {
  const start = new Date(scheduledStart);
  const due = new Date(dueAt);
  const nextStart = new Date(start);
  const nextDue = new Date(due);

  if (recurrence === 'daily') {
    nextStart.setDate(nextStart.getDate() + 1);
    nextDue.setDate(nextDue.getDate() + 1);
  } else if (recurrence === 'weekly') {
    nextStart.setDate(nextStart.getDate() + 7);
    nextDue.setDate(nextDue.getDate() + 7);
  } else if (recurrence === 'monthly') {
    nextStart.setMonth(nextStart.getMonth() + 1);
    nextDue.setMonth(nextDue.getMonth() + 1);
  } else {
    return null;
  }

  return {
    scheduled_start: nextStart.toISOString(),
    due_at: nextDue.toISOString(),
  };
}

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
      `${AI_URL}/predict-risk`,
      {
        estimated_duration: totalDuration,
        elapsed_minutes: elapsedMinutes,
        progress_ratio: progressRatio,
        status: task.status,
      },
      { timeout: 2500 }
    );
    return response.data.risk_label;
  } catch {
    if (task.status === 'completed') return now <= due ? 'On Track' : 'At Risk';
    if (now > due) return 'At Risk';
    if (elapsedMinutes / totalDuration > 0.7 && progressRatio < 0.5) return 'Need Attention';
    return 'On Track';
  }
}

// Helper: Susun struktur 3 Card AI
function buildAiCards(tasks, feedbacks) {
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const attentionTasks = tasks.filter(
    (t) =>
      t.status !== 'completed' &&
      (t.risk_label === 'At Risk' || t.risk_label === 'Need Attention')
  );
  const pendingFeedbacks = feedbacks.filter((fb) => (fb.status || 'pending') !== 'resolved');

  const focus_tasks = attentionTasks.map((t) => ({
    title: t.title,
    risk_label: t.risk_label,
    status: t.status,
    action:
      t.risk_label === 'At Risk'
        ? 'Segera lakukan pengecekan lapangan dan selesaikan butir checklist tersisa.'
        : 'Pantau progres pengerjaan agar selesai sebelum batas tenggat.',
  }));

  const pending_messages = pendingFeedbacks.map((fb) => ({
    id: fb.id,
    sender_name: fb.sender_name || 'Staf OB',
    message: fb.message,
  }));

  const evaluation =
    attentionTasks.length > 0
      ? [
          `Dari ${tasks.length} tugas terdaftar, ${completedCount} selesai dan ${attentionTasks.length} tugas aktif memerlukan prioritas penanganan.`,
          'Evaluasi durasi: tinjau ulang estimasi menit atau majukan jadwal mulai 15–30 menit pada pekerjaan dengan tingkat keterlambatan tinggi.',
          'Kesiapan logistik: pastikan stok cairan sanitasi dan peralatan tersedia sebelum shift dimulai agar waktu pengerjaan lebih efisien.',
        ]
      : [
          `Seluruh ${tasks.length} tugas operasional berada pada jalur On Track (${completedCount} selesai).`,
          'Pertahankan pembagian durasi template checklist dan urutan jadwal shift yang berjalan saat ini.',
        ];

  return { focus_tasks, pending_messages, evaluation };
}

// 1. LOGIN (Admin & Staf)
router.post('/auth/login', validateBody(loginSchema), async (req, res) => {
  try {
    const email = req.body.email.trim().toLowerCase();
    const { password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [email]);
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ status: 'fail', message: 'Email atau kata sandi salah.' });
    }

    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      JWT_SECRET,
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
    console.error('Error POST /auth/login:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 1B. REGISTER AKUN BARU
router.post('/auth/register', async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const role = req.body.role === 'admin' ? 'admin' : 'staff';

    if (!name || !email || password.length < 4) {
      return res.status(400).json({
        status: 'fail',
        message: 'Nama, email, dan kata sandi minimal 4 karakter wajib diisi.',
      });
    }

    const exists = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    if (exists.rowCount > 0) {
      return res.status(409).json({ status: 'fail', message: 'Email sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name, email, passwordHash, role]
    );

    const user = created.rows[0];
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: '24h' });

    res.status(201).json({
      status: 'success',
      data: { token, user },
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
        WHERE LOWER(t.title) != LOWER('Tugas Dadakan / Lainnya')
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

// 2B. ADMIN: TAMBAH & HAPUS KATEGORI PEKERJAAN
router.post('/categories', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ status: 'fail', message: 'Nama kategori wajib diisi.' });
    }

    const exists = await pool.query(
      'SELECT id FROM job_categories WHERE LOWER(name) = LOWER($1)',
      [name]
    );
    if (exists.rowCount > 0) {
      return res.status(409).json({ status: 'fail', message: 'Nama kategori sudah tersedia.' });
    }

    const inserted = await pool.query(
      'INSERT INTO job_categories (name) VALUES ($1) RETURNING *',
      [name]
    );
    res.status(201).json({ status: 'success', data: inserted.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.delete('/categories/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const catCheck = await pool.query('SELECT * FROM job_categories WHERE id = $1', [id]);
    if (catCheck.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Kategori tidak ditemukan.' });
    }

    if (catCheck.rows[0].name.toLowerCase() === 'lainnya / tugas dadakan') {
      return res.status(400).json({
        status: 'fail',
        message: 'Kategori bawaan sistem tidak dapat dihapus.',
      });
    }

    const usedCheck = await pool.query(
      'SELECT id FROM checklist_templates WHERE category_id = $1 LIMIT 1',
      [id]
    );
    if (usedCheck.rowCount > 0) {
      return res.status(400).json({
        status: 'fail',
        message: 'Kategori masih digunakan oleh template checklist. Hapus atau pindahkan templatenya terlebih dahulu.',
      });
    }

    await pool.query('DELETE FROM job_categories WHERE id = $1', [id]);
    res.json({ status: 'success', message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 2C. ADMIN: TAMBAH & HAPUS DATA STAF OB
router.post('/staffs', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = (req.body.password || 'secret').trim();

    if (!name || !email) {
      return res.status(400).json({ status: 'fail', message: 'Nama dan email staf wajib diisi.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ status: 'fail', message: 'Kata sandi minimal 4 karakter.' });
    }

    const exists = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    if (exists.rowCount > 0) {
      return res.status(409).json({ status: 'fail', message: 'Email staf sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await pool.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'staff') RETURNING id, name, email, role",
      [name, email, passwordHash]
    );
    res.status(201).json({ status: 'success', data: created.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.delete('/staffs/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const taskCheck = await pool.query('SELECT id FROM tasks WHERE assigned_to = $1 LIMIT 1', [id]);
    if (taskCheck.rowCount > 0) {
      return res.status(400).json({
        status: 'fail',
        message: 'Akun staf memiliki riwayat tugas terdaftar sehingga tidak dapat dihapus.',
      });
    }

    await pool.query('DELETE FROM staff_todos WHERE user_id = $1', [id]);
    const deleted = await pool.query("DELETE FROM users WHERE id = $1 AND role = 'staff'", [id]);
    if (deleted.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Data staf tidak ditemukan.' });
    }

    res.json({ status: 'success', message: 'Data staf berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 2D. ADMIN: MANAJEMEN SELURUH AKUN PENGGUNA (ADMIN PENGELOLA & STAF OB)
router.get('/users', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.name, u.email, u.role, u.created_at,
             COUNT(t.id)::int AS total_tasks
      FROM users u
      LEFT JOIN tasks t ON t.assigned_to = u.id
      GROUP BY u.id
      ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END, u.id ASC
    `);

    res.json({ status: 'success', data: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.post('/users', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = (req.body.password || 'secret').trim();
    const role = req.body.role === 'admin' ? 'admin' : 'staff';

    if (!name || !email) {
      return res.status(400).json({ status: 'fail', message: 'Nama lengkap dan email wajib diisi.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ status: 'fail', message: 'Kata sandi minimal 4 karakter.' });
    }

    const exists = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    if (exists.rowCount > 0) {
      return res.status(409).json({ status: 'fail', message: 'Email tersebut sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, created_at',
      [name, email, passwordHash, role]
    );

    res.status(201).json({ status: 'success', data: created.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.patch('/users/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const existingRes = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
    if (existingRes.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Akun pengguna tidak ditemukan.' });
    }

    const targetUser = existingRes.rows[0];
    const nextName = req.body.name !== undefined ? String(req.body.name).trim() : targetUser.name;
    const nextRole =
      req.body.role !== undefined
        ? req.body.role === 'admin'
          ? 'admin'
          : 'staff'
        : targetUser.role;
    const newPassword = req.body.password ? String(req.body.password).trim() : '';

    if (!nextName) {
      return res.status(400).json({ status: 'fail', message: 'Nama pengguna tidak boleh kosong.' });
    }

    if (Number(id) === Number(req.user.id) && nextRole !== 'admin') {
      return res.status(400).json({
        status: 'fail',
        message: 'Anda tidak dapat mengubah peran akun Admin yang sedang digunakan login.',
      });
    }

    if (newPassword) {
      if (newPassword.length < 4) {
        return res.status(400).json({ status: 'fail', message: 'Kata sandi baru minimal 4 karakter.' });
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      const updated = await pool.query(
        'UPDATE users SET name = $1, role = $2, password_hash = $3 WHERE id = $4 RETURNING id, name, email, role, created_at',
        [nextName, nextRole, passwordHash, id]
      );
      return res.json({ status: 'success', data: updated.rows[0] });
    }

    const updated = await pool.query(
      'UPDATE users SET name = $1, role = $2 WHERE id = $3 RETURNING id, name, email, role, created_at',
      [nextName, nextRole, id]
    );
    res.json({ status: 'success', data: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.delete('/users/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    if (Number(id) === Number(req.user.id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Akun yang sedang dipakai login tidak dapat dihapus.',
      });
    }

    const checkUser = await pool.query('SELECT email FROM users WHERE id = $1', [id]);
    if (checkUser.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Akun pengguna tidak ditemukan.' });
    }

    if (['admin@gymnasyum.id', 'budi@gymnasyum.id'].includes(checkUser.rows[0].email.toLowerCase())) {
      return res.status(400).json({
        status: 'fail',
        message: 'Akun demo utama sistem tidak dapat dihapus.',
      });
    }

    const taskCheck = await pool.query('SELECT id FROM tasks WHERE assigned_to = $1 LIMIT 1', [id]);
    if (taskCheck.rowCount > 0) {
      return res.status(400).json({
        status: 'fail',
        message: 'Akun ini memiliki riwayat penugasan checklist sehingga tidak dapat dihapus.',
      });
    }

    await pool.query('DELETE FROM staff_todos WHERE user_id = $1', [id]);
    await pool.query('DELETE FROM users WHERE id = $1', [id]);

    res.json({ status: 'success', message: 'Akun pengguna berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 3. ADMIN: BUAT, UBAH (EDIT), & HAPUS TEMPLATE CHECKLIST DINAMIS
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

router.put('/templates/:id', authenticateToken, authorizeAdmin, validateBody(createTemplateSchema), async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { category_id, title, estimated_duration_minutes, items } = req.body;

    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE checklist_templates
       SET category_id = $1, title = $2, estimated_duration_minutes = $3
       WHERE id = $4 RETURNING *`,
      [category_id, title, estimated_duration_minutes, id]
    );

    if (updated.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ status: 'fail', message: 'Template checklist tidak ditemukan.' });
    }

    await client.query('DELETE FROM checklist_template_items WHERE template_id = $1', [id]);
    for (let idx = 0; idx < items.length; idx++) {
      await client.query(
        'INSERT INTO checklist_template_items (template_id, step_order, item_name) VALUES ($1, $2, $3)',
        [id, idx + 1, items[idx]]
      );
    }

    await client.query('COMMIT');
    res.json({ status: 'success', data: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    client.release();
  }
});

router.delete('/templates/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    await client.query('BEGIN');

    const check = await client.query('SELECT title FROM checklist_templates WHERE id = $1', [id]);
    if (check.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ status: 'fail', message: 'Template checklist tidak ditemukan.' });
    }

    if (check.rows[0].title.toLowerCase() === 'tugas dadakan / lainnya') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        status: 'fail',
        message: 'Template bawaan sistem tidak dapat dihapus.',
      });
    }

    await client.query('UPDATE tasks SET template_id = NULL WHERE template_id = $1', [id]);
    await client.query('DELETE FROM checklist_template_items WHERE template_id = $1', [id]);
    await client.query('DELETE FROM checklist_templates WHERE id = $1', [id]);

    await client.query('COMMIT');
    res.json({ status: 'success', message: 'Template checklist berhasil dihapus.' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ status: 'error', message: err.message });
  } finally {
    client.release();
  }
});

// 4. ADMIN: JADWALKAN TUGAS KE STAF
router.post('/tasks', authenticateToken, authorizeAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const { template_id, assigned_to, title, scheduled_start, due_at, custom_items, recurrence } = req.body;
    const validRecurrence = ['once', 'daily', 'weekly', 'monthly'].includes(String(recurrence))
      ? String(recurrence)
      : 'once';

    if (!assigned_to || !title || !title.trim() || !scheduled_start || !due_at) {
      return res.status(400).json({
        status: 'fail',
        message: 'Staf, judul tugas, waktu mulai, dan batas tenggat wajib diisi.',
      });
    }

    if (new Date(due_at) <= new Date(scheduled_start)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Batas tenggat harus lebih akhir dari waktu mulai.',
      });
    }

    await client.query('BEGIN');

    let resolvedTemplateId = template_id && template_id !== 'other' ? Number(template_id) : null;
    const cleanedCustomItems = Array.isArray(custom_items)
      ? custom_items.map((item) => String(item || '').trim()).filter(Boolean)
      : [];

    if (!resolvedTemplateId) {
      const adhocTpl = await client.query(
        "SELECT id FROM checklist_templates WHERE LOWER(title) = LOWER('Tugas Dadakan / Lainnya') LIMIT 1"
      );
      if (adhocTpl.rowCount > 0) {
        resolvedTemplateId = adhocTpl.rows[0].id;
      } else {
        const anyTpl = await client.query('SELECT id FROM checklist_templates ORDER BY id ASC LIMIT 1');
        resolvedTemplateId = anyTpl.rows[0]?.id || null;
      }
    }

    const taskRes = await client.query(
      `INSERT INTO tasks (template_id, assigned_to, assigned_by, title, scheduled_start, due_at, recurrence)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [resolvedTemplateId, Number(assigned_to), req.user.id, title.trim(), scheduled_start, due_at, validRecurrence]
    );
    const newTask = taskRes.rows[0];

    if (cleanedCustomItems.length > 0) {
      for (let idx = 0; idx < cleanedCustomItems.length; idx++) {
        await client.query(
          'INSERT INTO task_checklist_items (task_id, step_order, item_name) VALUES ($1, $2, $3)',
          [newTask.id, idx + 1, cleanedCustomItems[idx]]
        );
      }
    } else if (resolvedTemplateId) {
      const tplItems = await client.query(
        'SELECT step_order, item_name FROM checklist_template_items WHERE template_id = $1 ORDER BY step_order ASC',
        [resolvedTemplateId]
      );

      for (const item of tplItems.rows) {
        await client.query(
          'INSERT INTO task_checklist_items (task_id, step_order, item_name) VALUES ($1, $2, $3)',
          [newTask.id, item.step_order, item.item_name]
        );
      }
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

// 5. ADMIN & STAF: AMBIL DAFTAR TUGAS BESERTA BUTIR CHECKLIST & SIKLUS
router.get('/tasks', authenticateToken, async (req, res) => {
  try {
    const isStaff = req.user.role === 'staff';
    const query = `
      SELECT t.*, COALESCE(t.recurrence, 'once') AS recurrence, u.name AS staff_name, c.name AS category_name,
             tpl.estimated_duration_minutes,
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
      GROUP BY t.id, u.name, c.name, tpl.estimated_duration_minutes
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

// 7. STAF: PERBARUI STATUS TUGAS, SIMPAN FOTO BUKTI, HITUNG RISIKO AI & AUTO-JADWAL SIKLUS BERIKUTNYA
router.patch('/tasks/:id/status', authenticateToken, validateBody(updateStatusSchema), async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const proofPhotoUrl = req.body.proof_photo_url || null;

    const taskCheck = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (taskCheck.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Tugas tidak ditemukan.' });
    }

    const existingTask = taskCheck.rows[0];
    const itemsRes = await pool.query(
      'SELECT step_order, item_name, is_checked FROM task_checklist_items WHERE task_id = $1 ORDER BY step_order ASC',
      [id]
    );
    const totalItems = itemsRes.rowCount;
    const checkedCount = itemsRes.rows.filter((r) => r.is_checked).length;

    const updatedTask = { ...existingTask, status };
    const riskLabel = await classifyTaskRisk(updatedTask, checkedCount, totalItems);

    const params = [status, riskLabel, id];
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

    if (proofPhotoUrl && Object.prototype.hasOwnProperty.call(existingTask, 'proof_photo_url')) {
      params.push(proofPhotoUrl);
      setClauses.push(`proof_photo_url = $${params.length}`);
    }

    const result = await pool.query(
      `UPDATE tasks SET ${setClauses.join(', ')} WHERE id = $3 RETURNING *`,
      params
    );

    let autoCreatedNext = false;
    const recurrence = existingTask.recurrence || 'once';
    if (
      status === 'completed' &&
      existingTask.status !== 'completed' &&
      ['daily', 'weekly', 'monthly'].includes(recurrence)
    ) {
      const nextDates = getNextCycleDates(
        existingTask.scheduled_start,
        existingTask.due_at,
        recurrence
      );

      if (nextDates) {
        const duplicateCheck = await pool.query(
          `SELECT id FROM tasks
           WHERE assigned_to = $1 AND title = $2 AND scheduled_start = $3`,
          [existingTask.assigned_to, existingTask.title, nextDates.scheduled_start]
        );

        if (duplicateCheck.rowCount === 0) {
          const nextTaskRes = await pool.query(
            `INSERT INTO tasks (template_id, assigned_to, assigned_by, title, scheduled_start, due_at, recurrence)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [
              existingTask.template_id,
              existingTask.assigned_to,
              existingTask.assigned_by,
              existingTask.title,
              nextDates.scheduled_start,
              nextDates.due_at,
              recurrence,
            ]
          );
          const nextTaskId = nextTaskRes.rows[0].id;
          for (const item of itemsRes.rows) {
            await pool.query(
              'INSERT INTO task_checklist_items (task_id, step_order, item_name) VALUES ($1, $2, $3)',
              [nextTaskId, item.step_order, item.item_name]
            );
          }
          autoCreatedNext = true;
        }
      }
    }

    res.json({
      status: 'success',
      data: { ...result.rows[0], auto_created_next: autoCreatedNext },
    });
  } catch (err) {
    console.error('Error PATCH /tasks/:id/status:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 8. ADMIN: RINGKASAN DASBOR + 10 RIWAYAT AUDIT AI TERAKHIR
router.get('/dashboard/summary', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const [tasksRes, feedbacksRes, summaryRes] = await Promise.all([
      pool.query(`
        SELECT t.id, t.title, t.status, t.risk_label, t.due_at, COALESCE(t.recurrence, 'once') AS recurrence, u.name AS staff_name
        FROM tasks t
        LEFT JOIN users u ON t.assigned_to = u.id
        ORDER BY t.due_at DESC
      `),
      pool.query(`
        SELECT id, sender_name, message, COALESCE(status, 'pending') AS status
        FROM feedbacks
        ORDER BY created_at DESC
      `),
      pool.query('SELECT * FROM ai_summaries ORDER BY created_at DESC LIMIT 10'),
    ]);

    const allTasks = tasksRes.rows;
    const allFeedbacks = feedbacksRes.rows;
    const total_tasks = allTasks.length;
    const completed_count = allTasks.filter((t) => t.status === 'completed').length;
    const incomplete_count = total_tasks - completed_count;
    const on_track_count = allTasks.filter((t) => t.risk_label === 'On Track').length;
    const need_attention_count = allTasks.filter((t) => t.risk_label === 'Need Attention').length;
    const at_risk_count = allTasks.filter((t) => t.risk_label === 'At Risk').length;
    const completion_rate = total_tasks > 0 ? Math.round((completed_count / total_tasks) * 100) : 0;

    const aiHistory = summaryRes.rows.map((row) => {
      const savedCards =
        row.priority_tasks_json &&
        !Array.isArray(row.priority_tasks_json) &&
        row.priority_tasks_json.cards
          ? row.priority_tasks_json.cards
          : buildAiCards(allTasks, allFeedbacks);
      return { ...row, cards: savedCards };
    });

    const latestSummary = aiHistory[0] || null;

    res.json({
      status: 'success',
      data: {
        stats: {
          total_tasks,
          completed_count,
          incomplete_count,
          on_track_count,
          need_attention_count,
          at_risk_count,
          completion_rate,
        },
        latest_ai_summary: latestSummary,
        ai_history: aiHistory,
        last_updated: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('Error GET /dashboard/summary:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 9. ADMIN: GENERATE RINGKASAN OPERASIONAL AI (3 CARD TERSTRUKTUR)
router.post('/dashboard/ai-summary', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const [tasksRes, feedbacksRes] = await Promise.all([
      pool.query(`
        SELECT t.id, t.title, t.status, t.risk_label, t.due_at::text, u.name AS staff_name
        FROM tasks t
        LEFT JOIN users u ON t.assigned_to = u.id
        ORDER BY t.due_at DESC
      `),
      pool.query(`
        SELECT id, sender_name, message, COALESCE(status, 'pending') AS status
        FROM feedbacks
        ORDER BY created_at DESC
      `),
    ]);

    const tasks = tasksRes.rows;
    const feedbacks = feedbacksRes.rows;
    let cards = buildAiCards(tasks, feedbacks);
    let summaryText = cards.evaluation.join(' ');

    try {
      const aiResp = await axios.post(
        `${AI_URL}/generate-summary`,
        { tasks, feedbacks },
        { timeout: 8000 }
      );
      if (aiResp.data?.summary_text) {
        summaryText = aiResp.data.summary_text;
      }
      if (aiResp.data?.cards) {
        cards = aiResp.data.cards;
      }
    } catch {
      // Gunakan fallback cards otomatis
    }

    const priorityTasks = tasks.filter(
      (t) => t.status !== 'completed' && t.risk_label !== 'On Track'
    );
    const storedJson = { priority_tasks: priorityTasks, cards };

    const insertRes = await pool.query(
      'INSERT INTO ai_summaries (summary_date, summary_text, priority_tasks_json) VALUES (CURRENT_DATE, $1, $2) RETURNING *',
      [summaryText, JSON.stringify(storedJson)]
    );

    res.json({
      status: 'success',
      data: { ...insertRes.rows[0], cards },
    });
  } catch (err) {
    console.error('Error POST /dashboard/ai-summary:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 10. STAF (OB) & ADMIN: TO-DO LIST MANDIRI (DENGAN AUTO-RESET HARIAN/MINGGUAN/BULANAN)
router.get('/todos', authenticateToken, async (req, res) => {
  try {
    await autoResetExpiredTodos();

    if (req.user.role === 'admin') {
      const result = await pool.query(`
        SELECT st.*, COALESCE(st.frequency, 'daily') AS frequency, u.name AS staff_name, u.email AS staff_email
        FROM staff_todos st
        JOIN users u ON st.user_id = u.id
        ORDER BY st.is_done ASC, st.created_at DESC
      `);
      return res.json({ status: 'success', data: result.rows });
    }

    const result = await pool.query(
      "SELECT *, COALESCE(frequency, 'daily') AS frequency FROM staff_todos WHERE user_id = $1 ORDER BY is_done ASC, created_at DESC",
      [req.user.id]
    );
    res.json({ status: 'success', data: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.post('/todos', authenticateToken, async (req, res) => {
  try {
    const title = (req.body.title || '').trim();
    const rawFreq = String(req.body.frequency || 'daily').toLowerCase();
    const frequency = ['daily', 'weekly', 'monthly'].includes(rawFreq) ? rawFreq : 'daily';

    if (!title) {
      return res.status(400).json({ status: 'fail', message: 'Judul catatan wajib diisi.' });
    }

    const result = await pool.query(
      'INSERT INTO staff_todos (user_id, title, frequency, is_done, updated_at) VALUES ($1, $2, $3, false, NOW()) RETURNING *',
      [req.user.id, title, frequency]
    );
    res.status(201).json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.patch('/todos/:id', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE staff_todos SET is_done = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3 RETURNING *',
      [Boolean(req.body.is_done), req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Catatan tidak ditemukan.' });
    }
    res.json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.delete('/todos/:id', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM staff_todos WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Catatan tidak ditemukan.' });
    }
    res.json({ status: 'success', message: 'Catatan berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 11. PUBLIK & INTERNAL: KOTAK MASUKAN OPERASIONAL + BALASAN ADMIN
router.get('/feedbacks', authenticateToken, async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      const result = await pool.query(`
        SELECT * FROM feedbacks
        ORDER BY CASE WHEN COALESCE(status, 'pending') = 'pending' THEN 0 ELSE 1 END, created_at DESC
      `);
      return res.json({ status: 'success', data: result.rows });
    }

    const result = await pool.query(
      'SELECT * FROM feedbacks WHERE LOWER(sender_name) = LOWER($1) ORDER BY created_at DESC',
      [req.user.name]
    );
    res.json({ status: 'success', data: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.post('/feedbacks', async (req, res) => {
  try {
    const senderName = (req.body.sender_name || '').trim();
    const senderRole = (req.body.sender_role || 'Pengunjung Website').trim();
    const message = (req.body.message || '').trim();

    if (!senderName || !message) {
      return res.status(400).json({ status: 'fail', message: 'Nama pengirim dan isi masukan wajib diisi.' });
    }

    const result = await pool.query(
      "INSERT INTO feedbacks (sender_name, sender_role, message, status) VALUES ($1, $2, $3, 'pending') RETURNING *",
      [senderName, senderRole, message]
    );
    res.status(201).json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.patch('/feedbacks/:id/reply', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const adminReply = (req.body.admin_reply || '').trim();
    if (!adminReply) {
      return res.status(400).json({ status: 'fail', message: 'Isi balasan tindak lanjut wajib diisi.' });
    }

    const result = await pool.query(
      `UPDATE feedbacks
       SET admin_reply = $1, status = 'resolved', replied_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [adminReply, req.params.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ status: 'fail', message: 'Pesan masukan tidak ditemukan.' });
    }

    res.json({ status: 'success', data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;