"""
factors.py — Definiția factorilor chestionarului + scalele validate psihologic.

Trei seturi de întrebări (conform alegerii utilizatorului):
  A. Factorii din tabelul de specificație.
  B. Întrebări pentru utilitate marginală / punct de saturație.
  C. Scale validate: Decision Regret Scale (Brehaut 2003, formă anticipativă)
     și disonanța post-achiziție (Sweeney, Hausknecht & Soutar 2000).

Fiecare factor are: cheie, întrebare, tip (slider/număr/opțiune) și direcția
(„higher_is_risk" sau „higher_is_safe") pentru normalizare corectă.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Factor:
    key: str
    question: str
    kind: str = "slider"          # slider | number | select
    direction: str = "higher_is_risk"  # sau "higher_is_safe"
    minimum: float = 0.0
    maximum: float = 1.0
    options: list[str] = field(default_factory=list)
    group: str = "A"


# ── A. Factorii din tabelul de specificație ───────────────────────────────────
TABLE_FACTORS: list[Factor] = [
    Factor("impulse", "Cât de impulsivă e decizia? (0 = planificată demult, 1 = chiar acum, pe loc)"),
    Factor("social_pressure", "Cât de mult te influențează alții / rețelele sociale? (0–1)", direction="higher_is_risk"),
    Factor("unexplored_alternatives", "Câte alternative NU le-ai analizat? (0 = le-am comparat pe toate, 1 = niciuna)"),
    Factor("usage_frequency", "Cât de des îl vei folosi? (0 = rar, 1 = zilnic)", direction="higher_is_safe"),
    Factor("need_clarity", "Cât de clară e nevoia reală? (0 = neclară, 1 = foarte clară)", direction="higher_is_safe"),
    Factor("regret_history", "Cât de des ai regretat achiziții similare în trecut? (0–1)"),
    Factor("emotional_state", "Ești sub o emoție puternică acum (stres, tristețe, euforie)? (0–1)"),
]

# ── B. Utilitate marginală / saturație ────────────────────────────────────────
SATURATION_FACTORS: list[Factor] = [
    Factor("owned_similar", "Câte obiecte SIMILARE deții deja?", kind="number",
           minimum=0, maximum=50, group="B"),
]

# ── C. Scale validate psihologic ──────────────────────────────────────────────
# Decision Regret Scale (anticipativă) — 5 itemi, 1..5 Likert, scor final 0–100.
DECISION_REGRET_SCALE: list[Factor] = [
    Factor("drs_right_choice", "„Cred că aceasta va fi alegerea potrivită." (1=acord total … 5=dezacord total)",
           kind="select", options=["1", "2", "3", "4", "5"], group="C"),
    Factor("drs_regret", "„Probabil voi regreta această alegere." (1=dezacord … 5=acord total)",
           kind="select", options=["1", "2", "3", "4", "5"], group="C"),
    Factor("drs_harm", "„Această alegere îmi va face mai mult rău decât bine." (1=dezacord … 5=acord)",
           kind="select", options=["1", "2", "3", "4", "5"], group="C"),
    Factor("drs_wise", "„Va fi o decizie înțeleaptă." (1=acord total … 5=dezacord total)",
           kind="select", options=["1", "2", "3", "4", "5"], group="C"),
    Factor("drs_same_again", "„Aș face aceeași alegere din nou." (1=acord total … 5=dezacord total)",
           kind="select", options=["1", "2", "3", "4", "5"], group="C"),
]

# Disonanță post-achiziție (Sweeney et al. 2000) — 3 dimensiuni, prescurtat.
DISSONANCE_FACTORS: list[Factor] = [
    Factor("diss_emotional", "Dimensiunea EMOȚIONALĂ: cât de neliniștit/nemulțumit te-ai simți după cumpărare? (0–1)", group="C"),
    Factor("diss_wisdom", "ÎNȚELEPCIUNEA achiziției: cât de tare te întrebi dacă aveai nevoie de el? (0–1)", group="C"),
    Factor("diss_deal", "GRIJA pentru afacere: cât de tare te întrebi dacă te-au păcălit la preț? (0–1)", group="C"),
]

ALL_FACTORS = TABLE_FACTORS + SATURATION_FACTORS + DECISION_REGRET_SCALE + DISSONANCE_FACTORS


def normalize(factor: Factor, raw_value: float) -> float:
    """Normalizează o valoare brută în [0,1] în direcția 'risc' (1 = mai mult risc)."""
    span = (factor.maximum - factor.minimum) or 1.0
    v = (float(raw_value) - factor.minimum) / span
    v = min(max(v, 0.0), 1.0)
    return 1.0 - v if factor.direction == "higher_is_safe" else v
