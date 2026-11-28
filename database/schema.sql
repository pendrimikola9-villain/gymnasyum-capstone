-- 1. Tabel Pengguna (Admin & Staf Operasional)
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'staff')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabel Kategori Pekerjaan (Contoh: Cleaning Area Gym)
CREATE TABLE job_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabel Template Checklist Dinamis
CREATE TABLE checklist_templates (
    id SERIAL PRIMARY KEY,
    category_id INT REFERENCES job_categories(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    estimated_duration_minutes INT NOT NULL DEFAULT 30,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabel Butir Langkah di dalam Template
CREATE TABLE checklist_template_items (
    id SERIAL PRIMARY KEY,
    template_id INT REFERENCES checklist_templates(id) ON DELETE CASCADE,
    step_order INT NOT NULL,
    item_name VARCHAR(200) NOT NULL
);

-- 5. Tabel Penugasan Harian ke Staf (Inti Monitoring & Klasifikasi Risiko AI)
CREATE TABLE tasks (
    id SERIAL PRIMARY KEY,
    template_id INT REFERENCES checklist_templates(id) ON DELETE SET NULL,
    assigned_to INT REFERENCES users(id) ON DELETE CASCADE,
    assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    scheduled_start TIMESTAMP NOT NULL,
    due_at TIMESTAMP NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    risk_label VARCHAR(30) DEFAULT 'On Track' CHECK (risk_label IN ('On Track', 'Need Attention', 'At Risk')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Tabel Realisasi Checklist per Tugas
CREATE TABLE task_checklist_items (
    id SERIAL PRIMARY KEY,
    task_id INT REFERENCES tasks(id) ON DELETE CASCADE,
    step_order INT NOT NULL,
    item_name VARCHAR(200) NOT NULL,
    is_checked BOOLEAN DEFAULT FALSE,
    checked_at TIMESTAMP
);

-- 7. Tabel Riwayat Ringkasan Operasional Generative AI (Auditabilitas)
CREATE TABLE ai_summaries (
    id SERIAL PRIMARY KEY,
    summary_date DATE NOT NULL,
    summary_text TEXT NOT NULL,
    priority_tasks_json JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);