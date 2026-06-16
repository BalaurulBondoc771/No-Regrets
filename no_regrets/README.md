# No Regrets 🛒

Sistem care estimează **probabilistic** dacă vei regreta o achiziție, *înainte* să o faci — pornind de la **teoria utilității** (utilitate totală/marginală, punct de saturație) și de la **bugetul lunar pe categorii**, ajustat cu **psihologia consumatorului** (scale validate + reguli). Respectă confidențialitatea: datele rămân local.

Arhitectura completă: vezi [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Structură

- `core/` — matematica utilității, bugetul, fuziunea AI1/AI2, explicațiile *(implementate)*
- `model/` — date sintetice, antrenare LightGBM, predicție = **AI 1** *(implementate)*
- `behavioral/` — **AI 2** determinist din scale validate *(implementat)* + strat LLM opțional *(schelet)*
- `sources/` — colectori de date externe agregate pentru calibrare *(schelet)*
- `app.py` — interfața Streamlit *(schelet funcțional)*

## Rulare

```bash
pip install -r requirements.txt

# 1. Generează datasetul sintetic și antrenează modelul (AI 1)
python -m model.synthetic_data
python -m model.train_lightgbm

# 2. Pornește interfața
streamlit run app.py
```

## Cele două AI-uri

- **AI 1 (LightGBM)** — model determinist antrenat pe feature-uri derivate din utilitate + buget. Returnează un scor 0–100.
- **AI 2 (comportamental)** — scor 0–100 din *Decision Regret Scale* (Brehaut 2003), *disonanța post-achiziție* (Sweeney et al. 2000) și reguli din literatura de comportament al consumatorului. Implicit offline; LLM opțional, opt-in.

Scor final: `0.5·AI1 + 0.5·AI2`, cu toate componentele expuse pentru transparență.

## Privacy

Local + surse agregate: datele personale nu pleacă de pe calculator. Stratul LLM este opt-in și avertizează explicit înainte de orice transmitere externă.

## Stadiu

MVP pe date sintetice, cu structura pregătită pentru date reale (vezi `sources/`). Modulele marcate *(schelet)* au interfața definită și pași `TODO` clari.
