# No Regrets — Arhitectura sistemului de predicție a regretului de achiziție

**Problema.** Oamenii regretă deseori cumpărăturile făcute impulsiv. Acest sistem estimează *înainte* de achiziție probabilitatea ca utilizatorul să o regrete, respectând confidențialitatea datelor.

**Inspirația arhitecturală.** Proiectul reia pattern-ul din *Evaluarea riscului de automatizare a ocupațiilor*: un model determinist antrenat (AI 1 — LightGBM), un al doilea evaluator hibrid cu limbaj probabilistic și câmpuri de transparență (AI 2), un strat de surse externe pentru calibrare (analog cu `advancement_collectors` + `advancement_ranker`), și o interfață Streamlit.

---

## 1. Principii de proiectare

1. **Întâi matematica, apoi comportamentul.** Scorul pornește dintr-un model cantitativ bazat pe teoria utilității și pe raportul cu bugetul. Stratul comportamental (psihologia consumatorului) îl ajustează.
2. **Transparență, nu cutie neagră.** Fiecare scor returnează componentele care l-au produs (utilitate, presiune pe buget, factori comportamentali), exact ca proiectul de referință (`deterministicScore`, `gptSuggestedScore`, `scoringMethod`).
3. **Limbaj probabilistic.** Nu spunem „vei regreta", ci „risc estimat ridicat/scăzut".
4. **Privacy by design.** Datele personale (preț, buget, venit, răspunsuri) rămân local. Din exterior se descarcă doar date *agregate și anonime* pentru calibrare; nimic despre utilizator nu pleacă de pe calculator (decât dacă userul activează explicit stratul LLM cu cheia lui).

---

## 2. Privire de ansamblu pe fluxul de date

```
            ┌─────────────────────────────────────────────────────────┐
            │                    UI Streamlit (app.py)                 │
            │  Chestionar: factori + utilitate/saturație + scale       │
            └───────────────┬─────────────────────────────────────────┘
                            │  răspunsuri (rămân LOCAL)
                            ▼
        ┌───────────────────────────────────────────────────────┐
        │  core/factors.py  →  vector de factori normalizați     │
        └───────────┬──────────────────────────────┬────────────┘
                    │                               │
                    ▼                               ▼
   ┌────────────────────────────┐   ┌─────────────────────────────────┐
   │ core/utility_model.py      │   │ core/budget.py                  │
   │ U totală, marginală,       │   │ presiune pe bugetul categoriei, │
   │ punct de saturație         │   │ raport preț/venit, economii     │
   └────────────┬───────────────┘   └───────────────┬─────────────────┘
                │  utility_score, saturation_ratio   │ budget_pressure
                └──────────────┬─────────────────────┘
                               ▼
        ┌──────────────────────────────────────────────────────┐
        │        VECTOR DE FEATURE-URI (12 dimensiuni)          │
        └───────┬───────────────────────────────┬──────────────┘
                ▼                                ▼
   ┌─────────────────────────┐       ┌────────────────────────────────┐
   │ AI 1 — model/predict.py │       │ AI 2 — behavioral/rules.py     │
   │ LightGBM (antrenat pe   │       │ scale validate + reguli din    │
   │ date sintetice/real)    │       │ psihologia consumatorului      │
   │ → ai1_score (0–100)     │       │ → ai2_score (0–100) + explicații│
   └───────────┬─────────────┘       └──────────────┬─────────────────┘
               │                                     │ (opțional: behavioral/llm_evaluator.py)
               └─────────────────┬───────────────────┘
                                 ▼
                ┌──────────────────────────────────────┐
                │ core/regret_scoring.py — fuziune      │
                │ final = w·AI1 + (1−w)·AI2             │
                │ + calibrare din sources/ranker.py     │
                └──────────────────┬───────────────────┘
                                   ▼
                ┌──────────────────────────────────────┐
                │ core/explain.py → scor 0–100, clasă,  │
                │ explicație probabilistică, recomandare│
                └──────────────────────────────────────┘
```

---

## 3. Modelul matematic (AI 1)

### 3.1 Teoria utilității

Pentru un bun, utilitatea totală în funcție de cantitatea deținută/folosită `q` se modelează cu o funcție concavă, saturantă:

```
U(q) = U_max · (1 − e^(−k·q))
```

- **Utilitate marginală** (câștigul ultimei unități): `MU(q) = dU/dq = U_max · k · e^(−k·q)`. Este descrescătoare → *utilitate marginală descrescătoare*.
- **Punct de saturație**: cantitatea la care utilitatea atinge ~95% din maxim: `q_sat = −ln(0.05)/k ≈ 3/k`. Peste acest punct, fiecare unitate nouă aduce câștig neglijabil.
- **Rata de saturație `k`** depinde de categorie (hainele de iarnă saturează repede, cărțile lent) — vezi `config.py`.

### 3.2 Scorul de utilitate al *acestei* achiziții

Cumpărarea mută utilizatorul de la `owned` la `owned + 1` unități. Câștigul real se filtrează prin cât de des va fi folosit obiectul și cât de clară e nevoia:

```
utility_score = e^(−k · owned) · usage_frequency · need_clarity      ∈ [0, 1]
saturation_ratio = owned / q_sat                                      (≥1 ⇒ saturat)
marginal_utility = U_max · k · e^(−k · owned)
```

`utility_score` mare ⇒ risc de regret mic. Aproape de saturație sau cu folosință rară ⇒ `utility_score` mic ⇒ risc mare.

### 3.3 Modelul de buget (pe categorii)

Bugetul lunar discreționar se împarte pe categorii (electronice, haine, hobby...), fiecare cu alocarea `B_c` și punctul ei de saturație. Pentru un preț `P`:

```
budget_pressure   = P / B_c             (>1 ⇒ depășește alocarea lunară a categoriei)
price_to_income   = P / venit_lunar
savings_hit       = max(0, P − (venit − cheltuieli_fixe))   (lovește economiile/obiectivele)
```

### 3.4 Vectorul de feature-uri (intrarea LightGBM)

| Factor | Sursă | Pondere așteptată |
|---|---|---|
| `impulse` | chestionar | Mare |
| `price_to_income` | buget | Mare |
| `budget_pressure` | buget | Mare |
| `social_pressure` | chestionar | Medie |
| `unexplored_alternatives` | chestionar | Mare |
| `usage_frequency` | chestionar | Mare |
| `need_clarity` | chestionar | Mare |
| `regret_history` | chestionar | Mare |
| `emotional_state` | chestionar | Medie |
| `owned_similar` | chestionar | Mare |
| `utility_score` | derivat (3.2) | Mare |
| `saturation_ratio` | derivat (3.2) | Mare |

### 3.5 Antrenarea

LightGBM (clasificare binară `regret`/`no_regret`, ieșire = probabilitate → scor 0–100). Date de antrenare:

- **MVP (acum):** `model/synthetic_data.py` generează un dataset etichetat dintr-o funcție latentă logistică ponderată conform tabelului de mai sus + zgomot. Modelul învață să recupereze tiparul — demonstrează pipeline-ul complet fără date reale și fără riscuri de privacy.
- **Ulterior (pregătit):** structura `sources/` (analog `advancement_collectors`) poate aduce relatări reale (ex. r/personalfinance) ca să re-eticheteze/calibreze. Doar agregat, niciodată date personale ale utilizatorului.

---

## 4. Stratul comportamental (AI 2)

Implementează *cunoștințele despre comportamentul consumatorului* cerute, în două forme comutabile (alegerea ta: „ambele, comutabil"):

### 4.1 Determinist, offline (implicit) — `behavioral/rules.py`

Calculează un scor 0–100 din instrumente validate psihologic, codate matematic:

- **Decision Regret Scale (Brehaut et al., 2003)** — 5 itemi, scor 0–100, formă *anticipativă* (regret prevăzut înainte de achiziție).
- **Disonanța cognitivă post-achiziție (Sweeney, Hausknecht & Soutar, 2000)** — 3 dimensiuni: emoțională, înțelepciunea achiziției, grija pentru afacere.
- **Reguli din literatura clasică**: *Predictably Irrational* (Ariely), *Thinking, Fast and Slow* (Kahneman — aversiunea la pierdere, anchoring), *Influence* (Cialdini — presiunea socială). Acestea modulează ponderile factorilor.

### 4.2 Hibrid cu LLM (opțional) — `behavioral/llm_evaluator.py`

Exact ca proiectul de referință: o formulă deterministă + o sugestie de la un LLM (Claude/GPT), scor final 50/50, cu câmpuri de transparență. **Dezactivat implicit**; se activează doar dacă userul introduce propria cheie API (atunci textul achiziției pleacă spre serviciul ales — avertisment explicit de privacy în UI).

---

## 5. Stratul de surse externe (calibrare) — `sources/`

Analog cu `advancement_collectors/` + `advancement_ranker` + `advancement_store`:

- `collector_base.py` — interfața comună a colectorilor.
- `reddit_collector.py` (schelet) — relatări agregate despre cumpărături regretate.
- `store.py` — cache local (declanșat manual, NU la fiecare analiză).
- `ranker.py` — rankează/ponderează semnalele după relevanță, recență, credibilitatea sursei; produce factori de calibrare pentru praguri.

Rol: ajustează pragurile și ponderile la tipare reale, fără să trimită vreodată datele utilizatorului în afară.

---

## 6. Fuziunea și clasificarea — `core/regret_scoring.py`

```
final_score = w · ai1_score + (1 − w) · ai2_score        (implicit w = 0.5)
```

Clasificare (praguri inițiale, calibrabile din `sources/ranker.py`):

| Scor | Clasă | Mesaj |
|---|---|---|
| 0–39 | risc scăzut | „estimarea sugerează un risc scăzut de regret" |
| 40–64 | risc moderat | „prezintă un risc moderat — merită o pauză de gândire" |
| 65–100 | risc ridicat | „risc ridicat de regret — recomandăm amânarea deciziei" |

Câmpuri de transparență returnate (ca în referință): `finalScore`, `ai1Score`, `ai2Score`, `scoringMethod`, `utilityBreakdown`, `budgetBreakdown`, `topFactors`, `explanation`.

---

## 7. Privacy — `privacy.py`

- Datele personale (preț, buget, venit, răspunsuri) se procesează **doar în memorie/local**; nu se scriu în cloud.
- Sursele externe se descarcă **agregat și anonim**; cererile nu conțin date despre user.
- Stratul LLM este **opt-in** și avertizează clar înainte de a trimite text în afară.
- Persistența locală (istoric de regrete) este opțională și stocată doar pe mașina utilizatorului.

---

## 8. Structura de fișiere

```
no_regrets/
├── ARCHITECTURE.md          ← acest document
├── README.md
├── requirements.txt
├── config.py                ← categorii, rate de saturație k, ponderi, praguri
├── app.py                   ← UI Streamlit (schelet)
├── privacy.py               ← reguli de confidențialitate (schelet)
├── core/
│   ├── factors.py           ← definiția factorilor + scale validate (DRS, Sweeney)
│   ├── utility_model.py     ← [IMPLEMENTAT] utilitate totală/marginală, saturație
│   ├── budget.py            ← [IMPLEMENTAT] presiune buget pe categorii, preț/venit
│   ├── regret_scoring.py    ← [IMPLEMENTAT] construcția feature-urilor + fuziune AI1/AI2
│   └── explain.py           ← generator de explicații probabilistice
├── model/
│   ├── synthetic_data.py    ← [IMPLEMENTAT] generator dataset etichetat
│   ├── train_lightgbm.py    ← [IMPLEMENTAT] antrenare + salvare model
│   └── predict.py           ← [IMPLEMENTAT] încărcare model + scor AI1
├── behavioral/
│   ├── rules.py             ← [IMPLEMENTAT] AI2 determinist (scale + reguli)
│   └── llm_evaluator.py     ← strat LLM opțional (schelet)
└── sources/
    ├── collector_base.py    ← interfața colectorilor (schelet)
    ├── reddit_collector.py  ← colector relatări reale (schelet)
    ├── store.py             ← cache local (schelet)
    └── ranker.py            ← calibrare din surse externe (schelet)
```

---

## 9. Surse academice integrate

- Brehaut, J. C. et al. (2003). *Validation of a Decision Regret Scale*. Medical Decision Making, 23(4), 281–292.
- Sweeney, J. C., Hausknecht, D., & Soutar, G. N. (2000). *Cognitive Dissonance after Purchase: A Multidimensional Scale*. Psychology & Marketing, 17(5), 369–385.
- Festinger, L. (1957). *A Theory of Cognitive Dissonance*.
- Kahneman, D. (2011). *Thinking, Fast and Slow* (aversiunea la pierdere, anchoring).
- Ariely, D. (2008). *Predictably Irrational* (decizii sub influența emoției/contextului).
- Cialdini, R. (1984). *Influence: The Psychology of Persuasion* (presiunea socială).
- Teoria microeconomică a utilității marginale descrescătoare (Gossen / Marshall).
