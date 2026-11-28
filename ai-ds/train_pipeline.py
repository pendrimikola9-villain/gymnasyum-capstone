# %% [markdown]
# # Data Wrangling, EDA Pola Keterlambatan, & Pelatihan Model Klasifikasi Risiko Tugas Gymnasyum
# Catatan: Seluruh analisis dan pemodelan dilakukan pada tingkat tugas (task-level), bukan penilaian kinerja individu.

# %%
import json
import numpy as np
import pandas as pd
import joblib
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score

np.random.seed(42)

# 1. GENERATE DATASET DUMMY MENTAH (450 Tugas Operasional Gym)
n_samples = 450
categories = [
    ("Cleaning Area Gym", "Cleaning Pagi Sebelum Gym Buka", 45, "Pagi (06:00-09:00)"),
    ("Cleaning Area Gym", "Pembersihan Kamar Mandi & Locker", 30, "Siang (11:00-14:00)"),
    ("Cleaning Area Gym", "Cleaning Penutupan Malam", 40, "Malam (19:00-21:00)"),
    ("Pengecekan Alat Fitness", "Sanitasi & Cek Alat Kardio", 30, "Siang (11:00-14:00)"),
    ("Pengecekan Alat Fitness", "Pengecekan Rak Dumbbell & Matras", 25, "Sore (15:00-18:00)"),
]

rows = []
for i in range(n_samples):
    cat, title, est_dur, shift = categories[np.random.randint(0, len(categories))]
    status = np.random.choice(["pending", "in_progress", "completed"], p=[0.20, 0.35, 0.45])

    if status == "pending":
        elapsed = np.random.uniform(0, est_dur * 0.9)
        progress = 0.0
    elif status == "in_progress":
        elapsed = np.random.uniform(est_dur * 0.2, est_dur * 1.25)
        progress = np.clip(np.random.normal(loc=0.55, scale=0.25), 0.0, 0.95)
    else:
        elapsed = np.random.uniform(est_dur * 0.6, est_dur * 1.45)
        progress = 1.0

    # Pelabelan risiko berbasis kondisi operasional tugas
    time_ratio = elapsed / est_dur
    if status == "completed":
        risk = "On Track" if elapsed <= est_dur else "At Risk"
    elif elapsed > est_dur:
        risk = "At Risk"
    elif time_ratio > 0.70 and progress < 0.50:
        risk = "Need Attention"
    else:
        risk = "On Track"

    is_delayed = 1 if elapsed > est_dur else 0

    rows.append({
        "task_id": f"TSK-{1001 + i}",
        "category": cat,
        "task_title": title,
        "shift": shift,
        "estimated_duration": est_dur,
        "elapsed_minutes": round(elapsed, 1),
        "progress_ratio": round(progress, 2),
        "status": status,
        "is_delayed": is_delayed,
        "risk_label": risk,
    })

df_raw = pd.DataFrame(rows)
# Simulasikan data kotor (missing value & anomali durasi) untuk tahap data cleaning
df_raw.loc[5, "elapsed_minutes"] = np.nan
df_raw.loc[12, "estimated_duration"] = -10
df_raw.to_csv("gymnasyum_tasks_raw.csv", index=False)

# %%
# 2. DATA ASSESSING & CLEANING
df_clean = df_raw.copy()
df_clean = df_clean[df_clean["estimated_duration"] > 0]
df_clean["elapsed_minutes"] = df_clean["elapsed_minutes"].fillna(df_clean["elapsed_minutes"].median())
df_clean = df_clean.drop_duplicates(subset=["task_id"]).reset_index(drop=True)
df_clean.to_csv("gymnasyum_tasks_clean.csv", index=False)
print(f"Dataset bersih tersimpan: {len(df_clean)} baris valid.")

# %%
# 3. ANALISIS DATA EKSPLORATIF (EDA) UNTUK DASBOR FRONT-END
by_category = (
    df_clean.groupby("category")
    .agg(
        total_tasks=("task_id", "count"),
        delayed_tasks=("is_delayed", "sum"),
        avg_duration=("elapsed_minutes", "mean"),
    )
    .reset_index()
)
by_category["delay_rate_pct"] = round((by_category["delayed_tasks"] / by_category["total_tasks"]) * 100, 1)

by_task_title = (
    df_clean.groupby("task_title")
    .agg(total=("task_id", "count"), delayed=("is_delayed", "sum"))
    .reset_index()
)
by_task_title["delay_rate_pct"] = round((by_task_title["delayed"] / by_task_title["total"]) * 100, 1)
by_task_title = by_task_title.sort_values(by="delay_rate_pct", ascending=False)

by_shift = (
    df_clean.groupby("shift")
    .agg(total=("task_id", "count"), delayed=("is_delayed", "sum"))
    .reset_index()
)
by_shift["delay_rate_pct"] = round((by_shift["delayed"] / by_shift["total"]) * 100, 1)

ds_insights = {
    "dataset_size": int(len(df_clean)),
    "overall_delay_rate_pct": round(float(df_clean["is_delayed"].mean() * 100), 1),
    "by_category": by_category.to_dict(orient="records"),
    "by_task_title": by_task_title.to_dict(orient="records"),
    "by_shift": by_shift.to_dict(orient="records"),
}

with open("ds_insights.json", "w", encoding="utf-8") as f:
    json.dump(ds_insights, f, indent=2)
print("Ringkasan analitik EDA tersimpan ke ds_insights.json")

# %%
# 4. PELATIHAN & PERBANDINGAN 2 MODEL KLASIFIKASI RISIKO
status_map = {"pending": 0, "in_progress": 1, "completed": 2}
df_clean["status_code"] = df_clean["status"].map(status_map)
df_clean["time_ratio"] = df_clean["elapsed_minutes"] / df_clean["estimated_duration"]

feature_cols = ["estimated_duration", "elapsed_minutes", "progress_ratio", "status_code", "time_ratio"]
X = df_clean[feature_cols]
y = df_clean["risk_label"]

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

models = {
    "Logistic Regression": LogisticRegression(max_iter=1000, random_state=42),
    "Random Forest Classifier": RandomForestClassifier(n_estimators=100, random_state=42),
}

print("\n=== TABEL PERBANDINGAN MODEL (Salin ke README.md) ===")
print("| Model | Accuracy | Precision (Weighted) | Recall (Weighted) | F1-Score (Weighted) |")
print("| :--- | :---: | :---: | :---: | :---: |")

best_model = None
best_f1 = -1.0
best_name = ""

for name, clf in models.items():
    clf.fit(X_train, y_train)
    preds = clf.predict(X_test)
    acc = accuracy_score(y_test, preds)
    prec = precision_score(y_test, preds, average="weighted", zero_division=0)
    rec = recall_score(y_test, preds, average="weighted", zero_division=0)
    f1 = f1_score(y_test, preds, average="weighted", zero_division=0)
    print(f"| {name} | {acc:.4f} | {prec:.4f} | {rec:.4f} | {f1:.4f} |")

    if f1 > best_f1:
        best_f1 = f1
        best_model = clf
        best_name = name

joblib.dump({"model": best_model, "features": feature_cols, "status_map": status_map}, "risk_model.joblib")
print(f"\nModel terbaik ({best_name}) berhasil disimpan ke risk_model.joblib")