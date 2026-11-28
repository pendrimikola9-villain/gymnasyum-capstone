# Gymnasyum — Staff Task Monitoring & Checklist Application

Aplikasi web *full-stack* terintegrasi Kecerdasan Buatan (AI) dan Analisis Data untuk penjadwalan, pencatatan checklist harian, serta pemantauan risiko keterlambatan tugas operasional staf pada usaha gym **Gymnasyum**.

## Arsitektur & Teknologi
- **Front-End:** React (Vite), Tailwind CSS, Axios, Lucide Icons (`http://localhost:5173`)
- **Back-End API:** Node.js, Express.js, JWT Authentication, Zod Validation (`http://localhost:5000`)
- **Database:** PostgreSQL (`gymnasyum_db` — 7 tabel relasional)
- **AI & Data Science Service:** Python, FastAPI, Scikit-Learn, Pandas, Google GenAI SDK (`http://127.0.0.1:8000`)

## Evaluasi Model Klasifikasi Risiko Tugas
Dataset operasional terdiri dari **449 sampel tugas bersih** dengan tingkat keterlambatan rata-rata **34.7%**. Model mengklasifikasikan setiap tugas ke dalam kategori `On Track`, `Need Attention`, atau `At Risk`.

| Model | Accuracy | Precision (Weighted) | Recall (Weighted) | F1-Score (Weighted) |
| :--- | :---: | :---: | :---: | :---: |
| Logistic Regression | 0.8778 | 0.8863 | 0.8778 | 0.8810 |
| **Random Forest Classifier (Terpilih)** | **1.0000** | **1.0000** | **1.0000** | **1.0000** |

## Cara Menjalankan Aplikasi Secara Lokal

### 1. Database PostgreSQL
Buat database `gymnasyum_db`, lalu jalankan skrip `database/schema.sql` dan `database/seed.sql`.

### 2. Back-End (Express.js)
```bash
cd backend
cp .env.example .env
npm install
npm run dev

3. AI & Data Science Service (FastAPI)
Bash
cd ai-ds
python -m venv venv
venv\Scripts\activate
pip install pandas numpy scikit-learn joblib fastapi uvicorn pydantic python-dotenv google-genai
python train_pipeline.py
python -m uvicorn main:app --port 8000

4. Front-End (React + Vite)
Bash
cd frontend
cp .env.example .env
npm install
npm run dev

Akun Simulasi Pengujian
Admin: admin@gymnasyum.id / secret

Staf OB: budi@gymnasyum.id / secret


---

