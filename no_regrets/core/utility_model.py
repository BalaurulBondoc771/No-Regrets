"""
utility_model.py — [IMPLEMENTAT] Teoria utilității aplicată achiziției.

Model concav, saturant:
    U(q)   = U_max * (1 - e^(-k*q))        utilitate totală
    MU(q)  = U_max * k * e^(-k*q)          utilitate marginală (descrescătoare)
    q_sat  = -ln(0.05) / k  ≈ 3/k          punct de saturație (~95% din U_max)

Ideea: cumpărând încă o unitate, treci de la `owned` la `owned+1`. Câștigul real
se filtrează prin frecvența de utilizare și claritatea nevoii.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

from config import U_MAX, category_k

# Pragul folosit pentru definirea punctului de saturație (95% din U_max).
_SATURATION_FRACTION = 0.95
_SAT_CONST = -math.log(1 - _SATURATION_FRACTION)  # ≈ 2.9957


@dataclass
class UtilityResult:
    utility_score: float      # [0,1] — utilitatea reală a ACESTEI achiziții
    marginal_utility: float   # [0,1] — câștigul marginal brut (fără filtre)
    saturation_point: float   # q_sat — câte unități până la saturație
    saturation_ratio: float   # owned / q_sat (>=1 ⇒ saturat)
    total_utility_now: float  # U(owned)
    total_utility_after: float  # U(owned+1)


def total_utility(q: float, k: float, u_max: float = U_MAX) -> float:
    """Utilitatea totală U(q) = U_max * (1 - e^(-k*q))."""
    return u_max * (1.0 - math.exp(-k * max(q, 0.0)))


def marginal_utility(q: float, k: float, u_max: float = U_MAX) -> float:
    """Utilitatea marginală MU(q) = U_max * k * e^(-k*q)."""
    return u_max * k * math.exp(-k * max(q, 0.0))


def saturation_point(k: float) -> float:
    """Punctul de saturație q_sat ≈ 3/k (unde U atinge ~95% din maxim)."""
    return _SAT_CONST / k if k > 0 else float("inf")


def evaluate(
    category: str,
    owned_similar: float,
    usage_frequency: float,
    need_clarity: float,
    k: float | None = None,
    u_max: float = U_MAX,
) -> UtilityResult:
    """
    Calculează utilitatea reală a achiziției.

    Args:
        category:        categoria obiectului (determină rata de saturație k).
        owned_similar:   câte obiecte similare deții deja (n).
        usage_frequency: cât de des îl vei folosi, [0,1].
        need_clarity:    cât de clară e nevoia, [0,1].
        k:               rată de saturație; dacă None, se ia din config pe categorie.

    Returns:
        UtilityResult cu utility_score normalizat în [0,1] (mare = utilitate mare).
    """
    k = category_k(category) if k is None else k
    owned = max(float(owned_similar), 0.0)
    usage = min(max(float(usage_frequency), 0.0), 1.0)
    need = min(max(float(need_clarity), 0.0), 1.0)

    mu_raw = math.exp(-k * owned)              # ∈ (0,1], scade cu nr. deținut
    utility_score = mu_raw * usage * need      # filtrat de folosință și nevoie
    q_sat = saturation_point(k)

    return UtilityResult(
        utility_score=round(utility_score, 4),
        marginal_utility=round(marginal_utility(owned, k, u_max), 4),
        saturation_point=round(q_sat, 2),
        saturation_ratio=round(owned / q_sat, 4) if q_sat != float("inf") else 0.0,
        total_utility_now=round(total_utility(owned, k, u_max), 4),
        total_utility_after=round(total_utility(owned + 1, k, u_max), 4),
    )


if __name__ == "__main__":
    # Exemplu: al 4-lea hanorac (haine, k=0.8), folosit rar, nevoie neclară.
    r = evaluate("haine", owned_similar=3, usage_frequency=0.3, need_clarity=0.4)
    print(r)
    # Exemplu opus: prima pereche de bocanci de iarnă, folosiți des, nevoie clară.
    print(evaluate("haine", owned_similar=0, usage_frequency=0.9, need_clarity=0.95))
