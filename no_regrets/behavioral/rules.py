"""
rules.py — [IMPLEMENTAT] AI 2 (offline): evaluator comportamental determinist.

Calculează un scor de risc 0–100 din instrumente validate psihologic, codate
matematic, plus reguli din literatura de comportament al consumatorului:

  • Decision Regret Scale (Brehaut et al., 2003) — formă anticipativă, 5 itemi → 0–100.
  • Disonanță post-achiziție (Sweeney, Hausknecht & Soutar, 2000) — emoțional,
    înțelepciunea achiziției, grija pentru afacere.
  • Reguli euristice: aversiunea la pierdere (Kahneman), decizii sub emoție
    (Ariely), presiune socială (Cialdini).

Returnează și componentele, pentru transparență (ca în proiectul de referință).
"""
from __future__ import annotations

from config import FACTOR_WEIGHTS


def _drs_score(answers: dict) -> float | None:
    """
    Decision Regret Scale → 0–100 (100 = regret maxim).
    Itemii sunt pe Likert 1..5. Conform scalei, itemii formulați pozitiv se inversează,
    apoi media se reskalează: (media - 1) * 25.
    Itemi pozitivi (acord = bine): right_choice, wise, same_again → inversați (6 - x).
    Itemi negativi (acord = rău): regret, harm → direct.
    """
    keys = ["drs_right_choice", "drs_regret", "drs_harm", "drs_wise", "drs_same_again"]
    if not all(k in answers and answers[k] not in (None, "") for k in keys):
        return None
    try:
        rc = float(answers["drs_right_choice"])
        rg = float(answers["drs_regret"])
        hm = float(answers["drs_harm"])
        wi = float(answers["drs_wise"])
        sa = float(answers["drs_same_again"])
    except (TypeError, ValueError):
        return None
    # Reorientăm toți itemii astfel încât valoarea mare = regret mare.
    items = [(6 - rc), rg, hm, (6 - wi), (6 - sa)]
    mean = sum(items) / len(items)          # 1..5
    return (mean - 1) * 25.0                 # 0..100


def _dissonance_score(answers: dict) -> float | None:
    """
    Disonanță post-achiziție (Sweeney et al.) — 3 dimensiuni în [0,1].
    Ponderi conform structurii scalei: emoțional domină (15/22 itemi),
    apoi înțelepciunea achiziției (4), apoi grija pentru afacere (3).
    """
    e = answers.get("diss_emotional")
    w = answers.get("diss_wisdom")
    d = answers.get("diss_deal")
    if e is None or w is None or d is None:
        return None
    e, w, d = float(e), float(w), float(d)
    weighted = (15 * e + 4 * w + 3 * d) / 22.0
    return weighted * 100.0


def _heuristic_score(features: dict) -> float:
    """
    Scor euristic ponderat din factorii de bază (aceleași ponderi ca generatorul),
    folosit ca bază comportamentală chiar și fără scalele complete.
    """
    w = FACTOR_WEIGHTS
    contrib = {
        "impulse": w["impulse"] * features.get("impulse", 0),
        "price_to_income": w["price_to_income"] * min(features.get("price_to_income", 0), 1.5),
        "budget_pressure": w["budget_pressure"] * min(features.get("budget_pressure", 0), 2.0),
        "social_pressure": w["social_pressure"] * features.get("social_pressure", 0),
        "unexplored_alternatives": w["unexplored_alternatives"] * features.get("unexplored_alternatives", 0),
        "low_usage_frequency": w["low_usage_frequency"] * (1 - features.get("usage_frequency", 1)),
        "low_need_clarity": w["low_need_clarity"] * (1 - features.get("need_clarity", 1)),
        "regret_history": w["regret_history"] * features.get("regret_history", 0),
        "emotional_state": w["emotional_state"] * features.get("emotional_state", 0),
        "low_utility": w["low_utility"] * (1 - features.get("utility_score", 1)),
        "saturation": w["saturation"] * min(features.get("saturation_ratio", 0), 1.5),
    }
    max_possible = sum(w.values()) * 1.0 + w["price_to_income"] * 0.5 + \
        w["budget_pressure"] * 1.0 + w["saturation"] * 0.5  # capete superioare
    score = sum(contrib.values()) / max_possible * 100.0
    return min(max(score, 0.0), 100.0), contrib


def ai2_score(features: dict, answers: dict | None = None) -> dict:
    """
    Combină scorul euristic cu scalele validate (dacă userul le-a completat).

    Returns:
        dict cu ai2_score (0–100) + componentele pentru transparență.
    """
    answers = answers or {}
    heuristic, contrib = _heuristic_score(features)
    drs = _drs_score(answers)
    diss = _dissonance_score(answers)

    parts = [("heuristic", heuristic, 0.5)]
    if drs is not None:
        parts.append(("decision_regret_scale", drs, 0.3))
    if diss is not None:
        parts.append(("post_purchase_dissonance", diss, 0.2))

    total_w = sum(w for _, _, w in parts)
    blended = sum(v * w for _, v, w in parts) / total_w

    top_factors = sorted(contrib.items(), key=lambda kv: kv[1], reverse=True)[:4]

    return {
        "ai2_score": round(blended, 1),
        "components": {name: round(v, 1) for name, v, _ in parts},
        "top_factors": [{"factor": k, "weight": round(v, 3)} for k, v in top_factors],
        "scales_used": [name for name, _, _ in parts if name != "heuristic"],
    }
