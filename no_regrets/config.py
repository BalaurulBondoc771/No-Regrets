"""
config.py — Parametri globali: categorii, rate de saturație, ponderi, praguri.

Toți parametrii sunt expuși aici ca să poată fi calibrați manual sau,
ulterior, automat din sources/ranker.py pe baza datelor reale agregate.
"""
from __future__ import annotations

# ── Categorii de cheltuieli ───────────────────────────────────────────────────
# Fiecare categorie are o rată de saturație `k`. k mare = saturezi repede
# (puține unități îți ajung); k mic = saturezi lent (mai multe unități aduc utilitate).
# Punctul de saturație q_sat ≈ 3 / k (cantitatea la care atingi ~95% din utilitatea maximă).
CATEGORIES: dict[str, dict] = {
    "electronice":      {"k": 1.20, "label": "Electronice & gadgeturi"},
    "haine":            {"k": 0.80, "label": "Haine & încălțăminte"},
    "hobby":            {"k": 0.45, "label": "Hobby & timp liber"},
    "casa":             {"k": 0.90, "label": "Casă & mobilier"},
    "carti_media":      {"k": 0.30, "label": "Cărți & media"},
    "mancare_lux":      {"k": 1.50, "label": "Mâncare & răsfăț"},
    "altele":           {"k": 0.70, "label": "Altele"},
}

DEFAULT_K = 0.70          # rată de saturație implicită dacă lipsește categoria
U_MAX = 1.0               # utilitatea maximă normalizată

# ── Ponderile factorilor (reflectă tabelul din specificație) ──────────────────
# Folosite atât de generatorul de date sintetice, cât și de AI2 (reguli).
# Valori mai mari = factorul împinge mai puternic spre regret.
FACTOR_WEIGHTS: dict[str, float] = {
    "impulse":                 1.0,   # Mare
    "price_to_income":         0.9,   # Mare
    "budget_pressure":         0.9,   # Mare
    "social_pressure":         0.5,   # Medie
    "unexplored_alternatives": 0.8,   # Mare
    "low_usage_frequency":     0.9,   # Mare (folosință RARĂ ⇒ regret)
    "low_need_clarity":        0.9,   # Mare (nevoie NECLARĂ ⇒ regret)
    "regret_history":          0.8,   # Mare
    "emotional_state":         0.5,   # Medie
    "low_utility":             1.0,   # Mare (utilitate mică ⇒ regret)
    "saturation":              0.8,   # Mare (aproape de saturație ⇒ regret)
}

# ── Praguri de clasificare (0–100) ────────────────────────────────────────────
THRESHOLD_LOW = 40        # < 40  ⇒ risc scăzut
THRESHOLD_HIGH = 65       # >= 65 ⇒ risc ridicat ; între ⇒ moderat

# ── Fuziunea AI1 (LightGBM) / AI2 (comportamental) ───────────────────────────
AI1_WEIGHT = 0.5          # final = AI1_WEIGHT*ai1 + (1-AI1_WEIGHT)*ai2

# ── Ordinea feature-urilor pentru model (trebuie să rămână fixă) ──────────────
FEATURE_ORDER: list[str] = [
    "impulse",
    "price_to_income",
    "budget_pressure",
    "social_pressure",
    "unexplored_alternatives",
    "usage_frequency",
    "need_clarity",
    "regret_history",
    "emotional_state",
    "owned_similar",
    "utility_score",
    "saturation_ratio",
]


def category_k(category: str) -> float:
    """Returnează rata de saturație k pentru o categorie."""
    return CATEGORIES.get(category, {}).get("k", DEFAULT_K)


def classify(score: float) -> str:
    """Clasifică un scor 0–100 în low / medium / high."""
    if score < THRESHOLD_LOW:
        return "low"
    if score < THRESHOLD_HIGH:
        return "medium"
    return "high"
