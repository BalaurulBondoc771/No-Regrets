"""
app.py — [SCHELET FUNCȚIONAL] Interfața Streamlit.

Rulează:  streamlit run app.py
(Înainte, antrenează modelul:  python -m model.train_lightgbm)

UI-ul: introduci detaliile achiziției și bugetul pe categorii, completezi chestionarul
(factori + saturație + scale validate), iar sistemul afișează scorul de risc 0–100,
componentele AI1/AI2 și explicația probabilistică.
"""
from __future__ import annotations

import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

import streamlit as st

from config import CATEGORIES
from core import regret_scoring
from core.explain import explain
from privacy import PRIVACY_NOTICE, LLM_WARNING


def main() -> None:
    st.set_page_config(page_title="No Regrets — risc de regret la achiziție", page_icon="🛒")
    st.title("🛒 No Regrets")
    st.caption("Estimează probabilistic dacă vei regreta o achiziție — înainte să o faci.")
    st.info(PRIVACY_NOTICE)

    with st.sidebar:
        st.header("Buget lunar pe categorii")
        monthly_income = st.number_input("Venit lunar net (lei)", min_value=0.0, value=6000.0, step=100.0)
        fixed_expenses = st.number_input("Cheltuieli fixe lunare (lei)", min_value=0.0, value=4000.0, step=100.0)
        category = st.selectbox("Categoria achiziției",
                                options=list(CATEGORIES.keys()),
                                format_func=lambda c: CATEGORIES[c]["label"])
        category_budget = st.number_input(f"Buget lunar pentru «{CATEGORIES[category]['label']}» (lei)",
                                          min_value=1.0, value=800.0, step=50.0)
        use_llm = st.toggle("Activează stratul LLM (opt-in, trimite date extern)", value=False)
        if use_llm:
            st.warning(LLM_WARNING)

    st.subheader("Detaliile achiziției")
    price = st.number_input("Prețul obiectului (lei)", min_value=0.0, value=1200.0, step=50.0)
    owned_similar = st.number_input("Câte obiecte similare deții deja?", min_value=0, value=1, step=1)

    st.subheader("Chestionar comportamental")
    c1, c2 = st.columns(2)
    with c1:
        impulse = st.slider("Cât de impulsivă e decizia?", 0.0, 1.0, 0.5)
        social_pressure = st.slider("Presiune socială / rețele", 0.0, 1.0, 0.2)
        unexplored = st.slider("Alternative neanalizate", 0.0, 1.0, 0.4)
        emotional = st.slider("Stare emoțională puternică", 0.0, 1.0, 0.2)
    with c2:
        usage = st.slider("Frecvența de utilizare", 0.0, 1.0, 0.6)
        need = st.slider("Claritatea nevoii", 0.0, 1.0, 0.6)
        regret_hist = st.slider("Istoric de regrete similare", 0.0, 1.0, 0.3)

    with st.expander("Scale validate (opțional, pentru rigoare academică)"):
        st.markdown("**Decision Regret Scale (anticipativ)** — 1 = acord total … 5 = dezacord total")
        drs = {
            "drs_right_choice": st.select_slider("Va fi alegerea potrivită", [1, 2, 3, 4, 5], 2),
            "drs_regret": st.select_slider("Probabil voi regreta (1=dezacord…5=acord)", [1, 2, 3, 4, 5], 2),
            "drs_harm": st.select_slider("Mai mult rău decât bine (1=dezacord…5=acord)", [1, 2, 3, 4, 5], 2),
            "drs_wise": st.select_slider("Va fi o decizie înțeleaptă", [1, 2, 3, 4, 5], 2),
            "drs_same_again": st.select_slider("Aș face aceeași alegere din nou", [1, 2, 3, 4, 5], 2),
        }
        st.markdown("**Disonanță post-achiziție (Sweeney et al.)**")
        diss = {
            "diss_emotional": st.slider("Neliniște / nemulțumire emoțională", 0.0, 1.0, 0.3),
            "diss_wisdom": st.slider("Te întrebi dacă aveai nevoie de el", 0.0, 1.0, 0.3),
            "diss_deal": st.slider("Te întrebi dacă te-au păcălit la preț", 0.0, 1.0, 0.3),
        }

    if st.button("Evaluează riscul de regret", type="primary"):
        inputs = {
            "category": category, "price": price, "category_budget": category_budget,
            "monthly_income": monthly_income, "fixed_expenses": fixed_expenses,
            "owned_similar": owned_similar, "impulse": impulse,
            "social_pressure": social_pressure, "unexplored_alternatives": unexplored,
            "usage_frequency": usage, "need_clarity": need,
            "regret_history": regret_hist, "emotional_state": emotional,
        }
        answers = {**{k: v for k, v in drs.items()}, **diss}
        result = regret_scoring.score(inputs, answers=answers, use_llm=use_llm)

        st.metric("Scor de risc de regret", f"{result['finalScore']}/100",
                  help=f"Clasă: {result['riskClass']}")
        st.progress(min(result["finalScore"] / 100, 1.0))
        st.text(explain(result))
        with st.expander("Detalii de transparență (AI1 / AI2 / breakdown)"):
            st.json(result)


if __name__ == "__main__":
    main()
