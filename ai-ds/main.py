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
        return {"status": "success", "data": json.load(f)}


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

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if api_key:
        try:
            from google import genai
            client = genai.Client(api_key=api_key)
            task_lines = "\n".join(
                [f"- {t.title} (Staf: {t.staff_name}, Status: {t.status}, Risiko: {t.risk_label})" for t in tasks]
            )
            prompt = (
                "Anda adalah asisten operasional untuk Admin Gymnasyum. "
                "Berdasarkan daftar tugas hari ini berikut:\n"
                f"{task_lines}\n\n"
                "Buat ringkasan operasional singkat (maksimal 3 kalimat dalam Bahasa Indonesia) "
                "yang menyoroti tugas berisiko (At Risk / Need Attention) untuk segera ditindaklanjuti Admin. "
                "Fokus hanya pada status penyelesaian tugas tanpa menilai kinerja individu staf."
            )
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            if response.text:
                return {"status": "success", "summary_text": response.text.strip()}
        except Exception:
            pass

    attention_tasks = [t for t in tasks if t.risk_label in ("At Risk", "Need Attention")]
    completed_count = sum(1 for t in tasks if t.status == "completed")

    if attention_tasks:
        names = ", ".join([f"{t.title} ({t.risk_label})" for t in attention_tasks])
        summary = (
            f"Dari {len(tasks)} tugas operasional, {completed_count} telah selesai. "
            f"Terdapat {len(attention_tasks)} tugas yang memerlukan perhatian segera: {names}. "
            "Disarankan Admin melakukan pengecekan progres lapangan pada tugas tersebut."
        )
    else:
        summary = (
            f"Seluruh {len(tasks)} tugas operasional berada dalam status On Track "
            f"({completed_count} selesai) dan berjalan sesuai jadwal."
        )

    return {"status": "success", "summary_text": summary}