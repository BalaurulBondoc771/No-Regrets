"""
regret_scoring.py — [IMPLEMENTAT] Orchestratorul: construiește feature-urile și
fuzionează AI 1 (LightGBM) cu AI 2 (comportamental).

    final_score = w * ai1_score + (1 - w) * ai2_score

Returnează un obiect cu câmpuri de transparență, în spiritul proiectului de
referință (finalScore, ai1Score, ai2Score, scoringMethod, breakdown-uri).
"""
from __future__ import annotations

import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from config import AI1_WEIGHT, FEATURE_ORDER, classify
from core import budget as budget_mod
from core import utility_model
from behavioral import rules


def build_features(inputs: dict) -> dict:
    """
    Construiește vectorul de feature-uri din intrările brute ale UI-ului.

    `inputs` așteptat:
        impulse, social_pressure, unexplored_alternatives, usage_frequency,
        need_clarity, regret_history, emotional_state, owned_similar,
        category, price, category_budget, monthly_income, fixed_expenses
    """
    util = utility_model.evaluate(
        category=inputs["category"],
        owned_similar=inputs.get("owned_similar", 0),
        usage_frequency=inputs.get("usage_frequency", 0.5),
        need_clarity=inputs.get("need_clarity", 0.5),
    )
    bud = budget_mod.evaluate(
        price=inputs["price"],
        category_budget=inputs["category_budget"],
        monthly_income=inputs["monthly_income"],
        fixed_expenses=inputs.get("fixed_expenses", 0.0),
    )
    features = {
        "impulse": inputs.get("impulse", 0.5),
        "price_to_income": bud.price_to_income,
        "budget_pressure": bud.budget_pressure,
        "social_pressure": inputs.get("social_pressure", 0.0),
        "unexplored_alternatives": inputs.get("unexplored_alternatives", 0.0),
        "usage_frequency": inputs.get("usage_frequency", 0.5),
        "need_clarity": inputs.get("need_clarity", 0.5),
        "regret_history": inputs.get("regret_history", 0.0),
        "emotional_state": inputs.get("emotional_state", 0.0),
        "owned_similar": float(inputs.get("owned_similar", 0)),
        "utility_score": util.utility_score,
        "saturation_ratio": util.saturation_ratio,
    }
    return {"features": {k: features[k] for k in FEATURE_ORDER}, "utility": util, "budget": bud}


def score(inputs: dict, answers: dict | None = None, w: float = AI1_WEIGHT,
          use_llm: bool = False) -> dict:
    """Calculează scorul final de risc de regret cu toate componentele de transparență."""
    from model.predict import ai1_score

    built = build_features(inputs)
    features = built["features"]

    ai1 = ai1_score(features)
    ai2 = rules.ai2_score(features, answers)

    # Stratul LLM opțional (opt-in). Dacă e activat, înlocuiește/îmbină AI 2.
    llm_note = None
    if use_llm:
        try:
            from behavioral.llm_evaluator import llm_score
            llm = llm_score(inputs, features)
            ai2 = {**ai2, "ai2_score": round(0.5 * ai2["ai2_score"] + 0.5 * llm["llm_score"], 1),
                   "llm_score": llm["llm_score"]}
            llm_note = llm.get("note")
        except Exception as exc:  # fallback silențios la offline
            llm_note = f"LLM indisponibil, folosesc doar stratul offline ({exc})."

    final = round(w * ai1["ai1_score"] + (1 - w) * ai2["ai2_score"], 1)

    return {
        "finalScore": final,
        "riskClass": classify(final),
        "ai1Score": ai1["ai1_score"],
        "ai2Score": ai2["ai2_score"],
        "ai1Source": ai1["source"],
        "scoringMethod": f"hybrid_{int(w*100)}_ai1_{int((1-w)*100)}_ai2"
                         + ("_llm" if use_llm else ""),
        "utilityBreakdown": built["utility"].__dict__,
        "budgetBreakdown": built["budget"].__dict__,
        "topFactors": ai2["top_factors"],
        "scalesUsed": ai2["scales_used"],
        "features": features,
        "llmNote": llm_note,
    }
