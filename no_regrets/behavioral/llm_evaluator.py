"""
llm_evaluator.py — [SCHELET] Strat LLM opțional (AI 2 hibrid), opt-in.

Identic ca idee cu skill_evaluator.py din proiectul de referință: o sugestie de la
un LLM (Claude/GPT), combinată 50/50 cu partea deterministă, cu limbaj probabilistic
și JSON strict.

⚠ PRIVACY: dezactivat implicit. Se activează DOAR dacă utilizatorul introduce
propria cheie API. În acel caz, textul achiziției pleacă spre serviciul ales —
UI-ul afișează un avertisment explicit înainte.

De implementat:
  • citirea cheii din variabilă de mediu / input UI (niciodată hardcodată);
  • construirea promptului cu cadrul din psihologia consumatorului;
  • parsarea JSON-ului returnat (llm_score 0–100, reasoning);
  • fallback silențios la stratul offline dacă apelul eșuează.
"""
from __future__ import annotations

_SYSTEM_PROMPT = (
    "Ești un analist al comportamentului consumatorului. Estimezi probabilistic "
    "riscul ca o persoană să REGRETE o achiziție, pe baza teoriei utilității și a "
    "psihologiei consumatorului (disonanță cognitivă, aversiune la pierdere, "
    "presiune socială). Returnezi EXCLUSIV JSON valid: "
    '{"llm_score": <0-100>, "reasoning": "<text în română, probabilistic>"}. '
    "Nu faci predicții absolute."
)


def llm_score(inputs: dict, features: dict, api_key: str | None = None,
              provider: str = "anthropic") -> dict:
    """
    Returnează {"llm_score": 0..100, "reasoning": str, "note": str}.

    Schelet: până la conectarea unui provider real, ridică NotImplementedError
    ca apelantul (regret_scoring) să cadă elegant pe stratul offline.
    """
    raise NotImplementedError(
        "Stratul LLM nu este conectat. Adaugă un client (Anthropic/OpenAI) și o cheie API "
        "pentru a-l activa. Implicit, sistemul folosește AI 2 offline (behavioral/rules.py)."
    )
