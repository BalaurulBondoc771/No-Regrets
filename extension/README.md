# No Regrets — extensie de browser 🛒

Estimează **probabilistic** dacă vei regreta o achiziție, chiar în momentul în care
adaugi în coș sau mergi la checkout. Rulează **100% local** — nimic nu pleacă de pe
calculatorul tău. Motorul de scoring e portat 1:1 din MVP-ul Python (`../no_regrets/`).

## Ce face

- **Pop-up de estimare la „Adaugă în coș".** Citește prețul de pe pagină, tu confirmi
  categoria, iar extensia arată un scor de risc de regret 0–100, factorii principali și:
  - **câte ore de muncă** te costă produsul (din venitul/orele tale);
  - de câte ori depășește **bugetul lunar** al categoriei și ce procent din venit reprezintă.
- **Piramida importanței.** Un buton din extensie deschide o piramidă cu 10 trepte
  (0–10% … 90–100%, unde baza = lucruri necesare pentru a trăi). Apeși pe o treaptă și
  vezi exemple concrete din acea categorie.
- **Quiz de verificare la checkout.** Când dai „Finalizează comanda", apar 10 întrebări
  (un „last safeguard") care te ajută să-ți dai seama dacă chiar ai nevoie de produs.
  La final primești un verdict și un scor recalculat din răspunsurile tale.

- **Reanaliză AI (opțional).** Cu propria cheie API (GPT / Claude / Gemini), apeși
  „Reanalizează cu AI" în pop-up și un model îți dă un al doilea scor, explică **de ce** se
  modifică riscul și listează **avantaje și dezavantaje** concrete. Scorul determinist se
  îmbină 50/50 cu cel al modelului (stratul AI2 hibrid). E dezactivat implicit.

Toate cele trei UI-uri au un design plăcut, izolat (Shadow DOM), și se pot închide oricând.

## Instalare (mod dezvoltator)

1. Deschide Chrome / Edge / Brave și mergi la `chrome://extensions`.
2. Activează **Developer mode** (colț dreapta-sus).
3. Apasă **Load unpacked** și selectează **folderul `extension/`** (cel care conține `manifest.json`).
4. Gata. Iconița No Regrets apare în bara de unelte. Apasă pe ea pentru piramidă, estimare rapidă și setări.

> Funcționează pe orice site, prin detectarea generică a butoanelor de tip
> „Adaugă în coș" / „Finalizează comanda" (română + engleză).

## Configurare (setări)

Apasă iconița → **„Setări complete"** (sau click-dreapta pe iconiță → Opțiuni). Acolo setezi:

- venitul lunar net, cheltuielile fixe, orele lucrate/lună (pentru calculul orelor de muncă);
- opțional, salariul net pe oră (dacă îl pui, se folosește direct);
- bugetul lunar pentru fiecare categorie;
- comutatoarele pentru pop-up la coș / quiz la checkout.

Totul se salvează local în `chrome.storage.local`.

## Cum editezi conținutul (quiz + piramidă)

Un **singur fișier**: [`src/config/content.js`](src/config/content.js).

- **Cele 10 întrebări** din quiz → secțiunea `quiz.questions`. Fiecare opțiune are un
  `risk` ∈ [0,1] (1 = semnal puternic de regret). Opțional, `factor` leagă întrebarea de
  motorul de scoring (vezi comentariile din fișier). Schimbă textele cum vrei.
- **Cele 10 trepte ale piramidei** → secțiunea `pyramid.tiers`: `label`, `blurb`,
  `examples` și `color`. Editează liber exemplele.
- **Categoriile și bugetele implicite** → secțiunea `categories`.

După ce editezi, mergi în `chrome://extensions` și apasă **Reload** pe extensie.

## Structură

```
extension/
├── manifest.json                  ← MV3
├── assets/                        ← iconițe 16/48/128
└── src/
    ├── config/content.js          ← ★ CONFIG EDITABIL (quiz, piramidă, categorii)
    ├── core/
    │   ├── scoring.js             ← motorul de scoring portat din Python
    │   ├── model_loader.js        ← încarcă lazy modelul LightGBM
    │   └── storage.js             ← setări locale + valori implicite
    ├── model/
    │   └── lgbm_model.js          ← modelul LightGBM antrenat, transpilat în JS (m2cgen)
    ├── ui/
    │   ├── components.js          ← modal estimare, piramidă, quiz (Shadow DOM)
    │   └── overlay.css            ← stiluri izolate
    ├── content/detector.js        ← detectează butoanele + citește prețul
    ├── popup/                     ← pop-up-ul din bara de unelte
    └── options/                   ← pagina de setări
```

## Cum funcționează scorul

`final = 0.5·AI1 + 0.5·AI2`, unde:

- **AI1** = chiar modelul **LightGBM antrenat** (`regret_model.pkl`), transpilat automat în
  JavaScript pur (cu `m2cgen`) în `src/model/lgbm_model.js`. Predicțiile sunt identice cu
  `predict_proba` din Python (Δ ≈ 1e-16). Se încarcă **lazy**, doar când e nevoie de un scor,
  ca să nu îngreuneze paginile normale. Dacă încărcarea eșuează, AI1 cade pe funcția latentă
  logistică echivalentă (fallback), așa că extensia funcționează oricum.
- **AI2** = scor comportamental (euristici din psihologia consumatorului + opțional
  Decision Regret Scale și disonanța post-achiziție, completate prin quiz).
- **AI2 hibrid (opt-in)** = dacă activezi reanaliza AI în setări și pui o cheie, AI2 devine
  `0.5·AI2_determinist + 0.5·scor_LLM`, iar modelul oferă explicații + pro/contra. Apelul
  se face din service worker (`src/background.js`), cu cheia ta; datele pleacă spre provider
  doar la apăsarea butonului „Reanalizează cu AI". Modele implicite (editabile): `gpt-4o-mini`,
  `claude-3-5-sonnet-latest`, `gemini-1.5-flash`.

## Limitări cunoscute

- Detectarea butoanelor și citirea prețului sunt generice (euristice); pe magazine atipice
  poate rata un buton sau citi alt preț — de aceea prețul și categoria sunt **confirmabile**
  în pop-up.
- Quiz-ul la checkout interceptează click-ul și, dacă alegi „Continui", re-declanșează
  acțiunea. Pe fluxuri foarte particulare de checkout, re-declanșarea poate necesita un
  al doilea click.
```
