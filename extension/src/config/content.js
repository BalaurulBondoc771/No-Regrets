/* ============================================================================
 * content.js — CONFIGURAȚIA EDITABILĂ a extensiei No Regrets.
 *
 * ACESTA E SINGURUL FIȘIER pe care trebuie să-l editezi ca să schimbi:
 *   • categoriile și bugetele implicite        → secțiunea CATEGORII
 *   • cele 10 întrebări din quiz-ul de checkout → secțiunea QUIZ
 *   • cele 10 trepte ale piramidei + exemple    → secțiunea PIRAMIDĂ
 *
 * Parametrii modelului (ponderi, praguri) sunt în secțiunea MODEL — de obicei
 * NU e nevoie să-i atingi; sunt portați 1:1 din MVP-ul Python.
 * ==========================================================================*/
(function () {
  "use strict";
  var NoRegrets = (window.NoRegrets = window.NoRegrets || {});

  NoRegrets.config = {
    currencyDefault: "lei",

    /* ── CATEGORII ─────────────────────────────────────────────────────────
     * k = rata de saturație (k mare = saturezi repede). defaultBudget = bugetul
     * lunar implicit al categoriei (lei), editabil din pagina de setări. */
    categories: {
      electronice: { k: 1.20, label: "Electronice & gadgeturi", defaultBudget: 600 },
      haine:       { k: 0.80, label: "Haine & încălțăminte",   defaultBudget: 400 },
      hobby:       { k: 0.45, label: "Hobby & timp liber",      defaultBudget: 300 },
      casa:        { k: 0.90, label: "Casă & mobilier",         defaultBudget: 400 },
      carti_media: { k: 0.30, label: "Cărți & media",           defaultBudget: 150 },
      mancare_lux: { k: 1.50, label: "Mâncare & răsfăț",        defaultBudget: 300 },
      altele:      { k: 0.70, label: "Altele",                  defaultBudget: 300 }
    },

    /* ── MODEL (avansat — de obicei nu modifica) ──────────────────────────── */
    model: {
      U_MAX: 1.0,
      AI1_WEIGHT: 0.5,            // final = AI1_WEIGHT*ai1 + (1-AI1_WEIGHT)*ai2
      THRESHOLD_LOW: 40,         // < 40 risc scăzut ; >= 65 risc ridicat
      THRESHOLD_HIGH: 65,
      LATENT_BIAS: 4.3,          // centrarea funcției latente logistice
      SATURATION_FRACTION: 0.95, // q_sat = punctul la 95% din utilitatea maximă
      DEFAULT_K: 0.70,
      FACTOR_WEIGHTS: {
        impulse: 1.0,
        price_to_income: 0.9,
        budget_pressure: 0.9,
        social_pressure: 0.5,
        unexplored_alternatives: 0.8,
        low_usage_frequency: 0.9,
        low_need_clarity: 0.9,
        regret_history: 0.8,
        emotional_state: 0.5,
        low_utility: 1.0,
        saturation: 0.8
      },
      // Ordinea feature-urilor așteptată de modelul LightGBM (NU schimba ordinea).
      FEATURE_ORDER: [
        "impulse", "price_to_income", "budget_pressure", "social_pressure",
        "unexplored_alternatives", "usage_frequency", "need_clarity", "regret_history",
        "emotional_state", "owned_similar", "utility_score", "saturation_ratio"
      ]
    },

    /* ── QUIZ (10 întrebări — „last safeguard" la checkout) ─────────────────
     * EDITEAZĂ liber textele și opțiunile. Reguli:
     *   • fiecare opțiune are `risk` ∈ [0,1] (1 = semnal puternic de regret).
     *   • `factor` (opțional) leagă întrebarea de motorul de scoring:
     *       impulse, need_clarity, usage_frequency, unexplored_alternatives,
     *       social_pressure, emotional_state, regret_history, owned_similar
     *   • `invert: true` pentru factori unde valoarea MARE = risc MIC
     *       (need_clarity, usage_frequency).
     *   • `value` pe o opțiune suprascrie maparea (folosit la owned_similar).
     *   • factor null/absent ⇒ întrebarea contează doar la verdictul quiz-ului. */
    quiz: {
      title: "Ultima verificare înainte de checkout",
      intro: "10 întrebări scurte. Răspunde sincer — e plasa ta de siguranță împotriva regretului.",
      // recomandăm amânarea dacă sunt cel puțin atâtea „semnale roșii":
      redFlagThreshold: 4,
      questions: [
        {
          id: "q1", factor: "impulse",
          text: "De cât timp te gândești la acest produs?",
          options: [
            { label: "L-am văzut chiar acum", risk: 0.95 },
            { label: "De câteva ore", risk: 0.70 },
            { label: "De câteva zile", risk: 0.40 },
            { label: "De săptămâni / luni", risk: 0.10 }
          ]
        },
        {
          id: "q2", factor: "need_clarity", invert: true,
          text: "Cât de clar știi de ce ai nevoie de el?",
          options: [
            { label: "Nu prea — mi-ar plăcea, atât", risk: 0.90 },
            { label: "Vag, am o idee", risk: 0.60 },
            { label: "Destul de clar", risk: 0.30 },
            { label: "Foarte clar, am un motiv concret", risk: 0.05 }
          ]
        },
        {
          id: "q3", factor: "usage_frequency", invert: true,
          text: "Realist, cât de des îl vei folosi?",
          options: [
            { label: "Rar — o dată, de două ori", risk: 0.90 },
            { label: "Ocazional (lunar)", risk: 0.60 },
            { label: "Săptămânal", risk: 0.30 },
            { label: "Zilnic", risk: 0.05 }
          ]
        },
        {
          id: "q4", factor: "owned_similar",
          text: "Ai deja ceva care face același lucru?",
          options: [
            { label: "Da, chiar mai multe", risk: 0.90, value: 3 },
            { label: "Da, unul", risk: 0.65, value: 2 },
            { label: "Ceva asemănător", risk: 0.40, value: 1 },
            { label: "Nu, nimic", risk: 0.05, value: 0 }
          ]
        },
        {
          id: "q5", factor: "unexplored_alternatives",
          text: "Ai comparat cu alte opțiuni sau prețuri?",
          options: [
            { label: "Deloc", risk: 0.90 },
            { label: "Superficial", risk: 0.60 },
            { label: "Câteva alternative", risk: 0.30 },
            { label: "Da, în detaliu", risk: 0.10 }
          ]
        },
        {
          id: "q6", factor: "emotional_state",
          text: "Cum te simți în acest moment?",
          options: [
            { label: "Emoție puternică (stres, tristețe, euforie)", risk: 0.90 },
            { label: "Ușor agitat", risk: 0.60 },
            { label: "Neutru", risk: 0.30 },
            { label: "Calm și lucid", risk: 0.05 }
          ]
        },
        {
          id: "q7", factor: "social_pressure",
          text: "Cumperi pentru tine sau ca să impresionezi / ții pasul?",
          options: [
            { label: "Mai mult pentru imagine / alții", risk: 0.90 },
            { label: "Puțin din ambele", risk: 0.60 },
            { label: "Mai mult pentru mine", risk: 0.30 },
            { label: "Strict pentru nevoia mea", risk: 0.10 }
          ]
        },
        {
          id: "q8", factor: "regret_history",
          text: "Ai regretat achiziții similare în trecut?",
          options: [
            { label: "Da, des", risk: 0.90 },
            { label: "Câteodată", risk: 0.60 },
            { label: "Rar", risk: 0.30 },
            { label: "Niciodată", risk: 0.10 }
          ]
        },
        {
          id: "q9",
          text: "Dacă ar trebui să plătești cash, pe loc, din buzunar — ai face-o?",
          options: [
            { label: "Nu, m-aș răzgândi", risk: 0.90 },
            { label: "Aș ezita mult", risk: 0.65 },
            { label: "Probabil da", risk: 0.35 },
            { label: "Da, fără ezitare", risk: 0.10 }
          ]
        },
        {
          id: "q10",
          text: "Dacă aștepți 48h și tot îl vrei la fel — îl cumperi atunci. Acum ce simți?",
          options: [
            { label: "Îl vreau ACUM, nu pot aștepta", risk: 0.90 },
            { label: "Prefer acum", risk: 0.60 },
            { label: "Pot aștepta", risk: 0.30 },
            { label: "Sigur, pot aștepta liniștit", risk: 0.10 }
          ]
        }
      ]
    },

    /* ── PIRAMIDĂ (10 trepte după importanță) ───────────────────────────────
     * Baza (90-100%) = obiecte necesare pentru a trăi. Vârful (0-10%) = impuls/status.
     * EDITEAZĂ liber label / blurb / examples. Ordinea: de la vârf spre bază. */
    pyramid: {
      title: "Piramida importanței",
      subtitle: "Cât de necesar e, cu adevărat, ceea ce cumperi? Apasă pe o treaptă pentru exemple.",
      tiers: [
        {
          range: [0, 10], color: "#e5484d", label: "Impuls & status",
          blurb: "Cumpărate pe val, pentru imagine sau «că era reducere».",
          examples: ["Cumpărături impulsive la casă", "Ediții limitate / hype", "Al N-lea produs similar", "Lucruri pentru status / a impresiona", "Gadget cumpărat doar pentru că era la ofertă"]
        },
        {
          range: [10, 20], color: "#e5684d", label: "Răsfăț & social",
          blurb: "Plăceri sociale frecvente și «nice-to-have»-uri la modă.",
          examples: ["Restaurant / livrări dese", "Ieșiri și evenimente repetate", "Accesorii la modă", "Gadget «nice-to-have»", "Băuturi & snacks premium zilnic"]
        },
        {
          range: [20, 30], color: "#e58a4d", label: "Hobby & pasiuni",
          blurb: "Lucruri care îți aduc bucurie, dar nu sunt esențiale.",
          examples: ["Echipament de hobby", "Instrumente muzicale", "Jocuri video", "Abonamente de streaming/divertisment", "Colecții"]
        },
        {
          range: [30, 40], color: "#e5a94d", label: "Confort & calitatea vieții",
          blurb: "Îmbunătățiri de confort peste strictul necesar.",
          examples: ["Haine noi peste necesar", "Decor pentru casă", "Upgrade minor de gadget", "Electrocasnice de confort (espressor)", "Mobilier suplimentar"]
        },
        {
          range: [40, 50], color: "#e5c74d", label: "Sănătate proactivă & sport",
          blurb: "Investiții în formă fizică și prevenție.",
          examples: ["Abonament sală", "Echipament sportiv", "Vitamine / suplimente", "Alimente sănătoase premium", "Consult preventiv"]
        },
        {
          range: [50, 60], color: "#c7d44a", label: "Educație & dezvoltare",
          blurb: "Ce te ajută să crești profesional și personal.",
          examples: ["Cursuri & traininguri", "Cărți de studiu / profesie", "Software profesional", "Certificări", "Abonamente educaționale"]
        },
        {
          range: [60, 70], color: "#9fc94a", label: "Întreținere & locuință",
          blurb: "Ce ține gospodăria funcțională.",
          examples: ["Frigider, mașină de spălat", "Pat, masă, scaun", "Reparații casnice", "Aragaz / plită", "Întreținere auto de bază"]
        },
        {
          range: [70, 80], color: "#6fbf57", label: "Funcționare zilnică & muncă",
          blurb: "Unelte fără de care nu-ți poți face treaba/ziua.",
          examples: ["Laptop pentru muncă", "Telefon funcțional", "Abonament internet/mobil", "Unelte de bază pentru job", "Haine de lucru"]
        },
        {
          range: [80, 90], color: "#46b06a", label: "Sănătate & siguranță",
          blurb: "Ce îți protejează corpul și siguranța.",
          examples: ["Tratamente medicale", "Ochelari / lentile", "Asigurare de sănătate", "Încălțăminte de sezon", "Transport spre muncă"]
        },
        {
          range: [90, 100], color: "#2f9e6f", label: "Supraviețuire",
          blurb: "Strictul necesar pentru a trăi.",
          examples: ["Apă & mâncare de bază", "Chirie / locuință", "Medicamente vitale", "Încălzire & utilități", "Igienă de bază"]
        }
      ]
    }
  };
})();
