import os
import json
from pathlib import Path
from typing import List, Optional
import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent

app = FastAPI(title="Gymnasyum AI & Data Science Inference API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

artifact = joblib.load(BASE_DIR / "risk_model.joblib")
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


class FeedbackItem(BaseModel):
    id: Optional[int] = None
    sender_name: Optional[str] = "Staf OB"
    message: str
    status: Optional[str] = "pending"


class SummaryRequest(BaseModel):
    tasks: List[TaskItem]
    feedbacks: Optional[List[FeedbackItem]] = []


@app.get("/")
def root():
    return {"status": "ok", "service": "Gymnasyum AI & DS Service"}


@app.get("/ds-insights")
def get_ds_insights():
    with open(BASE_DIR / "ds_insights.json", "r", encoding="utf-8") as f:
        insights = json.load(f)

    duration_comparison = []
    csv_path = BASE_DIR / "gymnasyum_tasks_clean.csv"
    try:
        if csv_path.exists():
            df = pd.read_csv(csv_path)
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
    feedbacks = payload.feedbacks or []

    completed_count = sum(1 for t in tasks if t.status == "completed")
    attention_tasks = [
        t for t in tasks
        if t.status != "completed" and t.risk_label in ("At Risk", "Need Attention")
    ]
    pending_feedbacks = [fb for fb in feedbacks if (fb.status or "pending") != "resolved"]

    focus_list = [
        {
            "title": t.title,
            "risk_label": t.risk_label,
            "status": t.status,
            "action": "Segera lakukan pengecekan progres lapangan dan selesaikan butir checklist tersisa."
            if t.risk_label == "At Risk"
            else "Pantau penyelesaian checklist agar selesai sebelum batas tenggat.",
        }
        for t in attention_tasks
    ]

    message_list = [
        {
            "id": fb.id,
            "sender_name": fb.sender_name or "Staf OB",
            "message": fb.message,
        }
        for fb in pending_feedbacks
    ]

    # Default evaluasi & rekomendasi berbasis aturan (task-level)
    if attention_tasks:
        evaluation_points = [
            f"Dari {len(tasks)} tugas terdaftar, {completed_count} selesai dan {len(attention_tasks)} tugas memerlukan prioritas penanganan ({', '.join([t.title for t in attention_tasks])}).",
            "Evaluasi durasi: tinjau ulang estimasi menit atau majukan waktu mulai 15–30 menit pada kategori pekerjaan dengan tingkat keterlambatan tinggi.",
            "Koordinasi logistik: pastikan perlengkapan dan stok cairan sanitasi disiapkan sebelum shift dimulai agar waktu pengerjaan tidak terhambat.",
        ]
    else:
        evaluation_points = [
            f"Seluruh {len(tasks)} tugas operasional berada pada jalur On Track ({completed_count} selesai).",
            "Pertahankan pembagian durasi template checklist dan urutan jadwal shift yang berjalan saat ini.",
        ]

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    ai_source = "Fallback Lokal"

    if api_key and tasks:
        try:
            from google import genai
            client = genai.Client(api_key=api_key)
            task_lines = "\n".join(
                [f"- {t.title} (Status: {t.status}, Risiko: {t.risk_label})" for t in tasks]
            )
            fb_lines = (
                "\n".join([f"- Dari {fb.sender_name or 'Staf OB'}: {fb.message}" for fb in pending_feedbacks])
                if pending_feedbacks
                else "- Tidak ada pesan baru yang menunggu balasan."
            )
            prompt = (
                "Anda adalah asisten operasional untuk Admin Gymnasyum. "
                f"Total tugas: {len(tasks)}, selesai: {completed_count}.\n"
                f"Daftar tugas:\n{task_lines}\n\n"
                f"Pesan masukan staf yang belum dibalas:\n{fb_lines}\n\n"
                "Berikan 3 poin singkat evaluasi & rekomendasi peningkatan efisiensi alur kerja pada tingkat tugas "
                "(dilarang menilai kinerja individu staf). Pisahkan tiap poin dengan baris baru tanpa tanda bintang."
            )
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
            if response.text:
                lines = [ln.strip("-•0123456789. ").strip() for ln in response.text.strip().splitlines() if ln.strip()]
                if lines:
                    evaluation_points = lines[:3]
                    ai_source = "Google Gemini AI (gemini-3.5-flash-lite)"
                    print(">>> [AI] SUKSES: Ringkasan dijawab oleh Google Gemini (gemini-3.5-flash-lite)")
        except Exception as e:
            print(f">>> [AI] FALLBACK: Gagal memanggil Gemini -> {e}")

    summary_text = " ".join(evaluation_points)
    return {
        "status": "success",
        "ai_source": ai_source,
        "summary_text": summary_text,
        "cards": {
            "focus_tasks": focus_list,
            "pending_messages": message_list,
            "evaluation": evaluation_points,
        },
    }