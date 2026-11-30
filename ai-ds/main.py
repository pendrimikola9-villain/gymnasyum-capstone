import os
import json
from typing import List, Optional
import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Gymnasyum AI & Data Science Inference API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

artifact = joblib.load("risk_model.joblib")
model = artifact["model"]
feature_cols = artifact["features"]
status_map = artifact["status_map"]


class PredictRiskRequest(BaseModel):
    estimated_duration: float
    elapsed_minutes: float
    progress_ratio: float
    status: str


class TaskItem(BaseModel):
    id: int
    title: str
    status: str
    risk_label: str
    due_at: Optional[str] = None
    staff_name: Optional[str] = None


class SummaryRequest(BaseModel):
    tasks: List[TaskItem]


@app.get("/")
def root():
    return {"status": "ok", "service": "Gymnasyum AI & DS Service"}


@app.get("/ds-insights")
def get_ds_insights():
    with open("ds_insights.json", "r", encoding="utf-8") as f:
        insights = json.load(f)

    # Hitung perbandingan rata-rata Durasi Aktual vs Estimasi Waktu dari dataset bersih
    duration_comparison = []
    try:
        if os.path.exists("gymnasyum_tasks_clean.csv"):
            df = pd.read_csv("gymnasyum_tasks_clean.csv")
            title_col = "task_title" if "task_title" in df.columns else ("title" if "title" in df.columns else None)
            actual_col = (
                "actual_duration"
                if "actual_duration" in df.columns
                else ("elapsed_minutes" if "elapsed_minutes" in df.columns else None)
            )

            if title_col and actual_col and "estimated_duration" in df.columns:
                completed_df = df[df["status"] == "completed"] if "status" in df.columns else df
                if not completed_df.empty:
                    grouped = (
                        completed_df.groupby(title_col)[["estimated_duration", actual_col]]
                        .mean()
                        .reset_index()
                    )
                    for _, row in grouped.iterrows():
                        est_val = round(float(row["estimated_duration"]), 1)
                        act_val = round(float(row[actual_col]), 1)
                        duration_comparison.append({
                            "task_title": str(row[title_col]),
                            "avg_estimated_min": est_val,
                            "avg_actual_min": act_val,
                            "diff_min": round(act_val - est_val, 1),
                        })
    except Exception:
        duration_comparison = []

    insights["duration_comparison"] = duration_comparison
    return {"status": "success", "data": insights}


@app.post("/predict-risk")
def predict_risk(payload: PredictRiskRequest):
    est_dur = max(payload.estimated_duration, 1.0)
    status_code = status_map.get(payload.status, 0)
    time_ratio = payload.elapsed_minutes / est_dur

    X_input = pd.DataFrame([{
        "estimated_duration": est_dur,
        "elapsed_minutes": payload.elapsed_minutes,
        "progress_ratio": payload.progress_ratio,
        "status_code": status_code,
        "time_ratio": time_ratio,
    }])[feature_cols]

    prediction = model.predict(X_input)[0]
    return {"status": "success", "risk_label": str(prediction)}


@app.post("/generate-summary")
def generate_summary(payload: SummaryRequest):
    tasks = payload.tasks
    if not tasks:
        return {
            "status": "success",
            "summary_text": "Belum ada tugas operasional yang dijadwalkan hari ini.",
        }

    completed_count = sum(1 for t in tasks if t.status == "completed")
    attention_tasks = [t for t in tasks if t.risk_label in ("At Risk", "Need Attention")]

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if api_key:
        try:
            from google import genai
            client = genai.Client(api_key=api_key)
            task_lines = "\n".join(
                [f"- {t.title} (Status: {t.status}, Risiko: {t.risk_label})" for t in tasks]
            )
            prompt = (
                "Anda adalah asisten operasional untuk Admin Gymnasyum. "
                f"Data saat ini: total {len(tasks)} tugas terdaftar, {completed_count} tugas berstatus selesai.\n"
                f"Rincian tugas:\n{task_lines}\n\n"
                "Buat ringkasan operasional dalam Bahasa Indonesia (3–4 kalimat) yang mencakup:\n"
                "1. Jumlah total tugas, jumlah yang sudah selesai, serta daftar tugas berstatus At Risk / Need Attention.\n"
                "2. Satu saran tindakan praktis atau penyesuaian jadwal bagi Admin untuk mencegah keterlambatan berikutnya.\n"
                "Aturan wajib: angka total dan selesai harus persis sesuai data di atas, dan dilarang menilai atau membandingkan kinerja individu staf."
            )
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            if response.text:
                return {"status": "success", "summary_text": response.text.strip()}
        except Exception:
            pass

    if attention_tasks:
        names = ", ".join([f"{t.title} ({t.risk_label})" for t in attention_tasks])
        summary = (
            f"Dari {len(tasks)} tugas operasional terdaftar, {completed_count} telah selesai. "
            f"Terdapat {len(attention_tasks)} tugas berstatus Need Attention/At Risk yang perlu segera dipantau: {names}. "
            "Saran tindakan: lakukan pengecekan progres lapangan pada tugas tersebut dan pertimbangkan memajukan jadwal mulai 15–30 menit pada kategori pekerjaan yang padat."
        )
    else:
        summary = (
            f"Seluruh {len(tasks)} tugas operasional berada dalam status On Track "
            f"({completed_count} selesai) dan berjalan sesuai jadwal. "
            "Saran tindakan: pertahankan alokasi durasi template dan pembagian jadwal shift yang berjalan saat ini."
        )

    return {"status": "success", "summary_text": summary}