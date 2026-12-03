# Gymnasyum — Staff Task Monitoring & Checklist Application

Aplikasi web *full-stack* terintegrasi Kecerdasan Buatan (AI) dan Analisis Data untuk penjadwalan, pencatatan checklist harian, serta pemantauan risiko keterlambatan tugas operasional staf pada usaha gym **Gymnasyum** (Tim Capstone **A26-CS314** — Asah 2026).

## Fitur Utama & Ruang Lingkup Solusi
- **Manajemen Template & Penugasan Dinamis (Admin):** Mengelola kategori pekerjaan, menyusun langkah checklist dinamis (contoh: *Cleaning & Sanitasi Area Gym*), dan menjadwalkan tugas ke staf operasional.
- **Pembaruan Checklist, Bukti Kerja & Komunikasi Dua Arah (Staf & Admin):** Staf dapat memperbarui progres checklist melalui ponsel maupun desktop, mengunggah foto bukti penyelesaian tugas, mencatat *To-Do List* mandiri, serta mengirim laporan kendala yang dapat dibalas dan ditandai *Sudah Diatasi* oleh Admin.
- **Klasifikasi Risiko Tugas Berbasis AI:** Memprediksi kondisi setiap tugas ke dalam kelas `On Track`, `Need Attention`, atau `At Risk` pada tingkat tugas (*task-level*, bukan penilaian kinerja individu).
- **Ringkasan Operasional Generative AI & Analitik EDA:** Menghasilkan ringkasan harian terstruktur dalam 3 kartu (*Tugas Fokus Utama*, *Pesan Perlu Dibalas*, dan *Evaluasi & Rekomendasi*) menggunakan Google Gemini AI serta menyajikan grafik pola keterlambatan tugas di dasbor Admin.
- **Catatan Data:** Pemodelan dan analisis menggunakan dataset *synthetic/dummy* operasional gym karena data historis aktual mitra tidak disediakan.

## Tim Pengembang (A26-CS314)
| ID Peserta | Nama Lengkap | Peran |
| :--- | :--- | :--- |
| AE283B6Y1075 | Muhamad Wildan Ramdhani | Next-Gen AI Engineer |
| DS013B6Y0603 | Fauzil Ula Fachrudin | Data Science Specialist |
| DS299B6Y1033 | Mohammad Zaidan Aditama | Data Science Specialist |
| DS964B6X0915 | Linda Listiani | Data Science Specialist |
| FS284B6Y1583 | Risqon Abdy Pratama | AI Full-Stack Developer |
| FS747B6Y1425 | Pendri Mikola | AI Full-Stack Developer |

## Arsitektur & Teknologi
- **Front-End:** React (Vite), Tailwind CSS, Axios, Lucide Icons (`http://localhost:5173`)
- **Back-End API:** Node.js, Express.js, JWT Authentication, Zod Validation (`http://localhost:5000`)
- **Database:** PostgreSQL (`gymnasyum_db` — 7 tabel inti + tabel pendukung operasional)
- **AI & Data Science Service:** Python, FastAPI, Scikit-Learn, Pandas, Matplotlib, Google GenAI SDK (`http://127.0.0.1:8000`)

## Evaluasi Model Klasifikasi Risiko Tugas
Dataset operasional terdiri dari **449 sampel tugas bersih** (dari 450 data simulasi awal setelah tahap *data cleaning*) dengan tingkat keterlambatan rata-rata **34.7%**. Model mengklasifikasikan setiap tugas ke dalam kategori `On Track`, `Need Attention`, atau `At Risk`.

| Model | Accuracy | Precision (Weighted) | Recall (Weighted) | F1-Score (Weighted) |
| :--- | :---: | :---: | :---: | :---: |
| Logistic Regression | 0.8778 | 0.8863 | 0.8778 | 0.8810 |
| **Random Forest Classifier (Terpilih)** | **1.0000** | **1.0000** | **1.0000** | **1.0000** |

- **Artefak Model AI (`risk_model.joblib`):** Tersedia di folder `ai-ds/risk_model.joblib` dan [tautan cadangan Google Drive](https://drive.google.com/drive/folders/1-z95eN1EnzAppgaztBQsV4kUiuCXeJPh?usp=sharing).

## Cara Menjalankan Aplikasi Secara Lokal

### 1. Database PostgreSQL
Buat database `gymnasyum_db`, lalu jalankan skrip `database/schema.sql` dan `database/seed.sql`.

### 2. Back-End (Express.js)
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### 3. AI & Data Science Service (FastAPI)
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