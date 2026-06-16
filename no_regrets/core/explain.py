"""
explain.py — [IMPLEMENTAT] Generator de explicații probabilistice.

Transformă rezultatul numeric într-un mesaj clar, în limbaj probabilistic
(„estimarea sugerează…"), cu motivele principale și o recomandare.
"""
from __future__ import annotations

_FACTOR_LABELS = {
    "impulse": "decizia pare impulsivă",
    "price_to_income": "prețul e mare raportat la venit",
    "budget_pressure": "achiziția depășește bugetul lunar al categoriei",
    "social_pressure": "există presiune socială",
    "unexplored_alternatives": "există alternative neanalizate",
    "low_usage_frequency": "obiectul va fi folosit rar",
    "low_need_clarity": "nevoia nu e clară",
    "regret_history": "ai un istoric de regrete similare",
    "emotional_state": "ești sub o emoție puternică",
    "low_utility": "utilitatea reală e scăzută",
    "saturation": "ești aproape de punctul de saturație",
}

_CLASS_MESSAGE = {
    "low": "Estimarea sugerează un risc SCĂZUT de regret. Pare o achiziție bine fundamentată.",
    "medium": "Estimarea sugerează un risc MODERAT de regret. Merită o pauză scurtă de gândire.",
    "high": "Estimarea sugerează un risc RIDICAT de regret. Recomandăm amânarea deciziei 24–48h.",
}


def explain(result: dict) -> str:
    cls = result["riskClass"]
    score = result["finalScore"]
    lines = [f"Scor de risc: {score}/100 — {_CLASS_MESSAGE[cls]}"]

    top = result.get("topFactors", [])[:3]
    if top:
        reasons = [_FACTOR_LABELS.get(f["factor"], f["factor"]) for f in top]
        lines.append("Factori principali: " + ", ".join(reasons) + ".")

    util = result.get("utilityBreakdown", {})
    if util:
        lines.append(
            f"Utilitate estimată: {util.get('utility_score', '?')} "
            f"(saturație la ~{util.get('saturation_point', '?')} unități, "
            f"deții echivalentul a {util.get('saturation_ratio', '?')} din ele)."
        )
    bud = result.get("budgetBreakdown", {})
    if bud:
        lines.append(
            f"Buget: achiziția consumă {bud.get('budget_pressure', '?')}x din alocarea "
            f"lunară a categoriei; raport preț/venit {bud.get('price_to_income', '?')}."
        )
    lines.append(f"Metodă: {result.get('scoringMethod')} "
                 f"(AI1={result.get('ai1Score')}, AI2={result.get('ai2Score')}).")
    return "\n".join(lines)
