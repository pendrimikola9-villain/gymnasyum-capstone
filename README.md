# Gymnasyum — Aplikasi Monitoring Tugas & Checklist Operasional Staf

Aplikasi web *full-stack* terintegrasi Kecerdasan Buatan (AI) dan Analisis Data untuk penjadwalan, pencatatan *checklist* harian, verifikasi bukti kerja, serta pemantauan risiko keterlambatan tugas operasional staf pada usaha gym **Gymnasyum** (Proyek Capstone **A26-CS314** — Program Asah 2026).

## Fitur Utama & Ruang Lingkup Solusi

- **Manajemen Template & Penugasan Dinamis (Admin):** Mengelola kategori pekerjaan, menyusun langkah *checklist* dinamis (contoh: *Cleaning & Sanitasi Area Gym*), dan menjadwalkan tugas ke staf operasional.
- **Pembaruan Checklist, Bukti Kerja & Komunikasi Dua Arah (Staf & Admin):** Staf dapat memperbarui progres *checklist* melalui ponsel maupun desktop, mengunggah foto bukti penyelesaian tugas, mencatat daftar tugas mandiri (*To-Do List*), serta mengirim laporan kendala yang dapat dibalas dan ditandai *Sudah Diatasi* oleh Admin.
- **Klasifikasi Risiko Tugas Berbasis AI:** Memprediksi kondisi setiap tugas ke dalam tiga status risiko—**Aman (*On Track*)**, **Perlu Perhatian (*Need Attention*)**, atau **Berisiko Terlambat (*At Risk*)**—pada tingkat tugas (*task-level*, bukan penilaian kinerja individu).
- **Ringkasan Operasional Generative AI & Analitik EDA:** Menghasilkan ringkasan harian terstruktur dalam 3 kartu (*Tugas Fokus Utama*, *Pesan Perlu Dibalas*, dan *Evaluasi & Rekomendasi*) menggunakan Google Gemini AI serta menyajikan grafik pola keterlambatan tugas di dasbor Admin.
- **Catatan Data:** Pemodelan dan analisis menggunakan dataset simulasi (*synthetic/dummy*) operasional gym karena data historis aktual mitra tidak disediakan.

## Pengembang

| ID Peserta | Nama Lengkap | Peran |
| :--- | :--- | :--- |
| FS747B6Y1425 | Pendri Mikola | *AI Full-Stack Developer & Data Science* |

## Arsitektur & Teknologi

- **Front-End (`/frontend`):** React (Vite), Tailwind CSS, Axios, Lucide Icons (`http://localhost:5173`)
- **Back-End API (`/backend`):** Node.js, Express.js, Autentikasi JWT, Validasi Zod (`http://localhost:5000`)
- **Basis Data (Database):** PostgreSQL (`gymnasyum_db` — 7 tabel inti + tabel pendukung operasional)
- **Layanan AI & Data Science (`/ai-ds`):** Python, FastAPI, Scikit-Learn, Pandas, Matplotlib, Google GenAI SDK (`http://127.0.0.1:8000`)

## Struktur Repositori

```text
gymnasyum-capstone/
├── ai-ds/       # Layanan Python FastAPI untuk prediksi risiko AI, pelatihan model & ringkasan harian
├── backend/     # REST API Express.js, autentikasi JWT & koneksi basis data PostgreSQL
├── database/    # Skema tabel (schema.sql) dan data awal simulasi (seed.sql)
└── frontend/    # Antarmuka pengguna responsif berbasis React + Vite
```

## Evaluasi Model Klasifikasi Risiko Tugas

Dataset operasional terdiri dari **449 sampel tugas bersih** (dari 450 data simulasi awal setelah tahap pembersihan data) dengan tingkat keterlambatan rata-rata **34.7%**. Model mengklasifikasikan setiap tugas ke dalam kategori `On Track`, `Need Attention`, atau `At Risk`.

| Model | Akurasi (*Accuracy*) | Presisi (*Weighted*) | *Recall* (*Weighted*) | *F1-Score* (*Weighted*) |
| :--- | :---: | :---: | :---: | :---: |
| Logistic Regression | 0.8778 | 0.8863 | 0.8778 | 0.8810 |
| **Random Forest Classifier (Terpilih)** | **1.0000** | **1.0000** | **1.0000** | **1.0000** |

- **Artefak Model AI (`risk_model.joblib`):** Tersedia di folder `ai-ds/risk_model.joblib` dan [tautan cadangan Google Drive](https://drive.google.com/drive/folders/1-z95eN1EnzAppgaztBQsV4kUiuCXeJPh?usp=sharing).

## Cara Menjalankan Aplikasi Secara Lokal

### 1. Basis Data PostgreSQL
Buat database `gymnasyum_db`, lalu jalankan skrip `database/schema.sql` dan `database/seed.sql`.

### 2. Back-End (Express.js)
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### 3. Layanan AI & Data Science (FastAPI)
```bash
cd ai-ds
python -m venv venv
venv\Scripts\activate
pip install pandas numpy scikit-learn joblib matplotlib fastapi uvicorn pydantic python-dotenv google-genai
python train_pipeline.py
python -m uvicorn main:app --reload --port 8000
```

### 4. Front-End (React + Vite)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Akun Simulasi Pengujian

- **Admin Pengelola:** `admin@gymnasyum.id` / `secret`
- **Staf Operasional (OB):** `budi@gymnasyum.id` / `secret`