"""
predict.py — [IMPLEMENTAT] AI 1: scorul de risc dat de modelul LightGBM.

Încarcă modelul antrenat și returnează un scor 0–100. Dacă modelul nu există încă,
cade elegant pe un scor euristic bazat pe funcția latentă (ca să nu blocheze UI-ul).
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

MODEL_PATH = _HERE / "regret_model.pkl"
_model = None


def _load():
    global _model
    if _model is None and MODEL_PATH.exists():
        _model = joblib.load(MODEL_PATH)
    return _model


def ai1_score(features: dict) -> dict:
    """
    Args:
        features: dict cu cheile din FEATURE_ORDER.

    Returns:
        {"ai1_score": 0..100, "probability": 0..1, "source": "lightgbm"|"heuristic"}
    """
    model = _load()
    row = pd.DataFrame([[features[k] for k in FEATURE_ORDER]], columns=FEATURE_ORDER)

    if model is not None:
        prob = float(model.predict_proba(row)[:, 1][0])
        source = "lightgbm"
    else:
        from model.synthetic_data import _latent_regret_prob
        prob = _latent_regret_prob(features)
        source = "heuristic"

    return {"ai1_score": round(prob * 100, 1), "probability": round(prob, 4), "source": source}
