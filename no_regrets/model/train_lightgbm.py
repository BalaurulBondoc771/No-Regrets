"""
train_lightgbm.py — [IMPLEMENTAT] Antrenarea modelului AI 1.

Antrenează un clasificator LightGBM pe datasetul (sintetic acum, real ulterior),
evaluează (AUC, accuracy) și salvează modelul + importanța feature-urilor.
"""
from __future__ import annotations

import sys
from pathlib import Path

import joblib
import pandas as pd

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from config import FEATURE_ORDER
from model import synthetic_data

MODEL_PATH = _HERE / "regret_model.pkl"
IMPORTANCE_PATH = _HERE / "feature_importance.csv"


def train(df: pd.DataFrame | None = None, save: bool = True) -> dict:
    import lightgbm as lgb
    from sklearn.metrics import accuracy_score, roc_auc_score
    from sklearn.model_selection import train_test_split

    if df is None:
        df = synthetic_data.generate()

    X = df[FEATURE_ORDER]
    y = df["regret"]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    model = lgb.LGBMClassifier(
        n_estimators=300,
        learning_rate=0.05,
        num_leaves=31,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        verbose=-1,
    )
    model.fit(X_train, y_train)

    proba = model.predict_proba(X_test)[:, 1]
    preds = (proba >= 0.5).astype(int)
    metrics = {
        "auc": round(float(roc_auc_score(y_test, proba)), 4),
        "accuracy": round(float(accuracy_score(y_test, preds)), 4),
        "n_train": len(X_train),
        "n_test": len(X_test),
        "regret_rate": round(float(y.mean()), 4),
    }

    importance = (
        pd.DataFrame({"feature": FEATURE_ORDER, "importance": model.feature_importances_})
        .sort_values("importance", ascending=False)
        .reset_index(drop=True)
    )

    if save:
        joblib.dump(model, MODEL_PATH)
        importance.to_csv(IMPORTANCE_PATH, index=False, encoding="utf-8")

    return {"metrics": metrics, "importance": importance, "model": model}


if __name__ == "__main__":
    result = train()
    print("Metrici:", result["metrics"])
    print("\nImportanța feature-urilor:")
    print(result["importance"].to_string(index=False))
    print(f"\nModel salvat în: {MODEL_PATH}")
