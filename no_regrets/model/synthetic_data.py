"""
synthetic_data.py — [IMPLEMENTAT] Generator de dataset etichetat pentru AI 1.

Generăm achiziții sintetice cu factori plauzibili, calculăm utilitatea și presiunea
pe buget cu aceleași module ca în producție (core/), apoi etichetăm `regret`
printr-o funcție latentă logistică ponderată conform FACTOR_WEIGHTS + zgomot.

Astfel LightGBM are ceva real de învățat, fără date personale și fără riscuri de
privacy. Structura e pregătită ca, ulterior, etichetele să vină din date reale
agregate (sources/).
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import pandas as pd

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from config import CATEGORIES, FACTOR_WEIGHTS, FEATURE_ORDER, category_k
from core import budget as budget_mod
from core import utility_model


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


def _latent_regret_prob(f: dict) -> float:
    """Funcția 'adevărată' din care derivăm eticheta (ponderi din config)."""
    w = FACTOR_WEIGHTS
    z = (
        w["impulse"] * f["impulse"]
        + w["price_to_income"] * min(f["price_to_income"], 1.5)
        + w["budget_pressure"] * min(f["budget_pressure"], 2.0)
        + w["social_pressure"] * f["social_pressure"]
        + w["unexplored_alternatives"] * f["unexplored_alternatives"]
        + w["low_usage_frequency"] * (1 - f["usage_frequency"])
        + w["low_need_clarity"] * (1 - f["need_clarity"])
        + w["regret_history"] * f["regret_history"]
        + w["emotional_state"] * f["emotional_state"]
        + w["low_utility"] * (1 - f["utility_score"])
        + w["saturation"] * min(f["saturation_ratio"], 1.5)
    )
    # Centrare ca să avem clase echilibrate (constanta empirică ~ suma ponderilor / 2).
    z -= 4.3
    return _sigmoid(z)


def generate(n: int = 8000, seed: int = 42) -> pd.DataFrame:
    """Generează un DataFrame cu feature-urile FEATURE_ORDER + coloana `regret`."""
    rng = random.Random(seed)
    categories = list(CATEGORIES.keys())
    rows: list[dict] = []

    for _ in range(n):
        category = rng.choice(categories)
        k = category_k(category)

        impulse = rng.betavariate(2, 2)
        social_pressure = rng.betavariate(2, 3)
        unexplored = rng.betavariate(2, 2)
        usage_frequency = rng.betavariate(2, 2)
        need_clarity = rng.betavariate(2, 2)
        regret_history = rng.betavariate(2, 3)
        emotional_state = rng.betavariate(2, 3)
        owned_similar = rng.choices(range(0, 8), weights=[25, 22, 18, 12, 9, 6, 4, 4])[0]

        monthly_income = rng.uniform(2500, 12000)
        fixed_expenses = monthly_income * rng.uniform(0.4, 0.8)
        category_budget = max((monthly_income - fixed_expenses) * rng.uniform(0.1, 0.5), 50)
        price = max(rng.lognormvariate(mu=5.5, sigma=1.0), 20)  # ~ zeci–mii lei

        util = utility_model.evaluate(
            category, owned_similar, usage_frequency, need_clarity, k=k
        )
        bud = budget_mod.evaluate(price, category_budget, monthly_income, fixed_expenses)

        feat = {
            "impulse": impulse,
            "price_to_income": bud.price_to_income,
            "budget_pressure": bud.budget_pressure,
            "social_pressure": social_pressure,
            "unexplored_alternatives": unexplored,
            "usage_frequency": usage_frequency,
            "need_clarity": need_clarity,
            "regret_history": regret_history,
            "emotional_state": emotional_state,
            "owned_similar": float(owned_similar),
            "utility_score": util.utility_score,
            "saturation_ratio": util.saturation_ratio,
        }
        p = _latent_regret_prob(feat)
        feat["regret"] = int(rng.random() < p)
        feat["_category"] = category
        rows.append(feat)

    df = pd.DataFrame(rows)
    # Garantăm ordinea coloanelor de feature-uri.
    return df[FEATURE_ORDER + ["regret", "_category"]]


if __name__ == "__main__":
    out = _HERE / "synthetic_dataset.csv"
    df = generate()
    df.to_csv(out, index=False, encoding="utf-8")
    print(f"Generat: {len(df)} rânduri → {out}")
    print(f"Rata de regret în dataset: {df['regret'].mean():.1%}")
