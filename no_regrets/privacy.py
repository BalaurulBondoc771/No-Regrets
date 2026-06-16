"""
privacy.py — Reguli și ajutoare de confidențialitate.

Model: LOCAL + surse agregate.
  • Datele personale (preț, buget, venit, răspunsuri) se procesează doar în memorie,
    pe mașina utilizatorului. Nu se trimit nicăieri.
  • Sursele externe (sources/) aduc DOAR date agregate și anonime; cererile lor
    nu conțin informații despre utilizator.
  • Stratul LLM (behavioral/llm_evaluator.py) este OPT-IN; abia atunci textul
    achiziției pleacă spre serviciul ales, după un avertisment explicit în UI.
"""
from __future__ import annotations

PRIVACY_NOTICE = (
    "🔒 Datele tale (preț, buget, venit, răspunsuri) rămân pe acest calculator și "
    "sunt folosite doar pentru calculul de față. Nu sunt trimise nicăieri. "
    "Sursele externe folosite pentru calibrare conțin doar date agregate, anonime."
)

LLM_WARNING = (
    "⚠ Ai activat stratul LLM. În acest mod, o descriere a achiziției va fi trimisă "
    "către serviciul AI extern pe care l-ai configurat. Dezactivează-l dacă vrei "
    "ca totul să rămână 100% local."
)


def assert_local_only(payload: dict) -> None:
    """Verificare defensivă: nu permite câmpuri marcate ca 'remote' în fluxul local."""
    if payload.get("_transport") == "remote":
        raise PermissionError("Date personale marcate pentru transmitere externă în mod local-only.")
