-- Password hash bcrypt di bawah ini bernilai plaintext: secret
INSERT INTO users (name, email, password_hash, role) VALUES
('Admin Gymnasyum', 'admin@gymnasyum.id', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'admin'),
('Budi Santoso (OB)', 'budi@gymnasyum.id', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'staff'),
('Siti Rahma (Staf)', 'siti@gymnasyum.id', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'staff');

-- Kategori Pekerjaan
INSERT INTO job_categories (name, description) VALUES
('Cleaning Area Gym', 'Pembersihan rutin ruang latihan, matras, kaca, dan kamar mandi'),
('Pengecekan Alat Fitness', 'Pemeriksaan kebersihan dan kelayakan fungsi alat kardio dan beban');

-- Template Checklist
INSERT INTO checklist_templates (category_id, title, estimated_duration_minutes) VALUES
(1, 'Cleaning Pagi Sebelum Gym Buka', 45),
(2, 'Sanitasi & Cek Alat Kardio Siang', 30);

-- Butir Langkah Template 1
INSERT INTO checklist_template_items (template_id, step_order, item_name) VALUES
(1, 1, 'Menyapu dan mengepel seluruh lantai area latihan utama'),
(1, 2, 'Menyemprot disinfektan dan mengelap seluruh matras yoga/pilates'),
(1, 3, 'Membersihkan kaca cermin dinding hingga bebas noda'),
(1, 4, 'Mengecek ketersediaan tisu, sabun, dan kebersihan kamar mandi');

-- Penugasan Contoh untuk Hari Ini (Menggunakan CURRENT_DATE agar selalu relevan saat diuji)
INSERT INTO tasks (template_id, assigned_to, assigned_by, title, scheduled_start, due_at, status, risk_label) VALUES
(1, 2, 1, 'Cleaning Pagi Sebelum Gym Buka - Shift 1', CURRENT_DATE + TIME '06:30:00', CURRENT_DATE + TIME '07:15:00', 'pending', 'On Track'),
(2, 3, 1, 'Sanitasi & Cek Alat Kardio Siang', CURRENT_DATE + TIME '12:00:00', CURRENT_DATE + TIME '12:30:00', 'in_progress', 'Need Attention');

-- Salinan Butir Checklist untuk Tugas ID 1
INSERT INTO task_checklist_items (task_id, step_order, item_name, is_checked) VALUES
(1, 1, 'Menyapu dan mengepel seluruh lantai area latihan utama', FALSE),
(1, 2, 'Menyemprot disinfektan dan mengelap seluruh matras yoga/pilates', FALSE),
(1, 3, 'Membersihkan kaca cermin dinding hingga bebas noda', FALSE),
(1, 4, 'Mengecek ketersediaan tisu, sabun, dan kebersihan kamar mandi', FALSE);