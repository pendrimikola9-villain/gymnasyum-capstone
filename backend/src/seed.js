const bcrypt = require('bcryptjs');
const pool = require('./db');

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const passwordHash = await bcrypt.hash('secret', 10);

    // 1. Masukkan atau perbarui hash password akun Admin & Staf
    const usersData = [
      ['Admin Gymnasyum', 'admin@gymnasyum.id', passwordHash, 'admin'],
      ['Budi Santoso (OB)', 'budi@gymnasyum.id', passwordHash, 'staff'],
      ['Siti Rahma (Staf)', 'siti@gymnasyum.id', passwordHash, 'staff'],
    ];

    for (const [name, email, hash, role] of usersData) {
      await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
        [name, email, hash, role]
      );
    }

    // 2. Isi kategori, template, dan tugas contoh jika masih kosong
    const catCheck = await client.query('SELECT COUNT(*)::int AS total FROM job_categories');
    if (catCheck.rows[0].total === 0) {
      const catRes = await client.query(
        `INSERT INTO job_categories (name, description) VALUES
         ('Cleaning Area Gym', 'Pembersihan rutin ruang latihan, matras, kaca, dan kamar mandi'),
         ('Pengecekan Alat Fitness', 'Pemeriksaan kebersihan dan kelayakan fungsi alat kardio dan beban')
         RETURNING id`
      );
      const cat1Id = catRes.rows[0].id;
      const cat2Id = catRes.rows[1].id;

      const tplRes = await client.query(
        `INSERT INTO checklist_templates (category_id, title, estimated_duration_minutes) VALUES
         ($1, 'Cleaning Pagi Sebelum Gym Buka', 45),
         ($2, 'Sanitasi & Cek Alat Kardio Siang', 30)
         RETURNING id`,
        [cat1Id, cat2Id]
      );
      const tpl1Id = tplRes.rows[0].id;
      const tpl2Id = tplRes.rows[1].id;

      const items = [
        'Menyapu dan mengepel seluruh lantai area latihan utama',
        'Menyemprot disinfektan dan mengelap seluruh matras yoga/pilates',
        'Membersihkan kaca cermin dinding hingga bebas noda',
        'Mengecek ketersediaan tisu, sabun, dan kebersihan kamar mandi',
      ];
      for (let i = 0; i < items.length; i++) {
        await client.query(
          'INSERT INTO checklist_template_items (template_id, step_order, item_name) VALUES ($1, $2, $3)',
          [tpl1Id, i + 1, items[i]]
        );
      }

      const adminRes = await client.query("SELECT id FROM users WHERE email = 'admin@gymnasyum.id'");
      const budiRes = await client.query("SELECT id FROM users WHERE email = 'budi@gymnasyum.id'");
      const sitiRes = await client.query("SELECT id FROM users WHERE email = 'siti@gymnasyum.id'");

      const taskRes = await client.query(
        `INSERT INTO tasks (template_id, assigned_to, assigned_by, title, scheduled_start, due_at, status, risk_label)
         VALUES
         ($1, $2, $3, 'Cleaning Pagi Sebelum Gym Buka - Shift 1', CURRENT_DATE + TIME '06:30:00', CURRENT_DATE + TIME '07:15:00', 'pending', 'On Track'),
         ($4, $5, $3, 'Sanitasi & Cek Alat Kardio Siang', CURRENT_DATE + TIME '12:00:00', CURRENT_DATE + TIME '12:30:00', 'in_progress', 'Need Attention')
         RETURNING id`,
        [tpl1Id, budiRes.rows[0].id, adminRes.rows[0].id, tpl2Id, sitiRes.rows[0].id]
      );
      const task1Id = taskRes.rows[0].id;

      for (let i = 0; i < items.length; i++) {
        await client.query(
          'INSERT INTO task_checklist_items (task_id, step_order, item_name, is_checked) VALUES ($1, $2, $3, FALSE)',
          [task1Id, i + 1, items[i]]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Data awal berhasil diisi! Password semua akun: secret');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Gagal menjalankan seed:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();