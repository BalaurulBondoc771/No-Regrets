/*
 * components.js — UI-ul extensiei, randat într-un Shadow DOM izolat (stilurile
 * paginii nu intră, ale noastre nu ies). Definește NoRegrets.ui:
 *   • showEstimateModal({price, category, owned})  — pop-up estimare la „Adaugă în coș"
 *   • showPyramid()                                 — piramida importanței
 *   • showQuiz({price, category})                   — quiz-ul de 10 întrebări la checkout
 *   • close()
 */
(function () {
  "use strict";
  var NoRegrets = (window.NoRegrets = window.NoRegrets || {});
  var S = function () { return NoRegrets.scoring; };
  var CFG = function () { return NoRegrets.config; };
  var STORE = function () { return NoRegrets.storage; };

  var RISK_COLOR = { low: "#2f9e6f", medium: "#e5a94d", high: "#e5484d" };
  var RISK_LABEL = { low: "RISC SCĂZUT", medium: "RISC MODERAT", high: "RISC RIDICAT" };

  // ── DOM helpers ───────────────────────────────────────────────────────────
  function el(tag, props, children) {
    var n = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      if (k === "class") n.className = props[k];
      else if (k === "html") n.innerHTML = props[k];
      else if (k === "text") n.textContent = props[k];
      else if (k === "style") n.setAttribute("style", props[k]);
      else if (k.slice(0, 2) === "on" && typeof props[k] === "function") n.addEventListener(k.slice(2), props[k]);
      else if (props[k] != null) n.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }
  function fmt(n) {
    if (n === Infinity || isNaN(n)) return "—";
    return Number(n).toLocaleString("ro-RO", { maximumFractionDigits: 1 });
  }
  function money(n, cur) { return fmt(n) + " " + (cur || "lei"); }

  // ── Shadow root partajat ──────────────────────────────────────────────────
  var _shadow = null, _container = null;
  function ensureRoot() {
    if (_shadow) return _shadow;
    var host = document.createElement("div");
    host.id = "noregrets-host";
    (document.body || document.documentElement).appendChild(host);
    _shadow = host.attachShadow({ mode: "open" });

    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL)
      ? chrome.runtime.getURL("src/ui/overlay.css") : "../ui/overlay.css";
    _shadow.appendChild(link);

    _container = el("div", { class: "nr-layer" });
    _shadow.appendChild(_container);
    return _shadow;
  }
  function mount(node) {
    ensureRoot();
    _container.innerHTML = "";
    var backdrop = el("div", { class: "nr-backdrop", onclick: function (e) { if (e.target === backdrop) close(); } }, [node]);
    _container.appendChild(backdrop);
    _container.classList.add("nr-open");
    document.addEventListener("keydown", onEsc, true);
    return backdrop;
  }
  function onEsc(e) { if (e.key === "Escape") close(); }
  function close() {
    if (_container) { _container.innerHTML = ""; _container.classList.remove("nr-open"); }
    document.removeEventListener("keydown", onEsc, true);
  }

  function header(titleText, withClose) {
    return el("div", { class: "nr-head" }, [
      el("div", { class: "nr-brand" }, [
        el("span", { class: "nr-logo", text: "NR" }),
        el("span", { class: "nr-title", text: titleText })
      ]),
      withClose === false ? null : el("button", { class: "nr-x", title: "Închide", onclick: close, html: "&times;" })
    ]);
  }

  // ════════════════════════════════════════════════════════════════════════
  //  1. POP-UP ESTIMARE (la „Adaugă în coș")
  // ════════════════════════════════════════════════════════════════════════
  function showEstimateModal(opts) {
    opts = opts || {};
    return STORE().get().then(function (settings) {
      var cats = CFG().categories;
      var state = {
        price: opts.price != null ? +opts.price : 0,
        category: opts.category || settings.lastCategory || "altele",
        owned: opts.owned != null ? +opts.owned : 0,
        usage: 0.5, need: 0.5, impulse: 0.5
      };
      var lastResult = null;

      // Controale -------------------------------------------------------------
      var priceInput = el("input", { class: "nr-input", type: "number", min: "0", step: "1", value: String(state.price || "") });
      var catSelect = el("select", { class: "nr-input" },
        Object.keys(cats).map(function (key) {
          return el("option", { value: key, text: cats[key].label });
        }));
      catSelect.value = state.category;

      var ownedInput = el("input", { class: "nr-num", type: "number", min: "0", step: "1", value: String(state.owned) });
      var usage = el("input", { class: "nr-slider", type: "range", min: "0", max: "14", step: "1", value: "7" });
      var need = el("input", { class: "nr-slider", type: "range", min: "0", max: "1", step: "0.05", value: "0.5" });
      var impulse = el("input", { class: "nr-slider", type: "range", min: "0", max: "1", step: "0.05", value: "0.5" });

      // Zone de afișare -------------------------------------------------------
      var gauge = el("div", { class: "nr-gauge" });
      var gaugeNum = el("div", { class: "nr-gauge-num" });
      var gaugeCls = el("div", { class: "nr-gauge-cls" });
      gauge.appendChild(gaugeNum); gauge.appendChild(gaugeCls);
      var explainBox = el("p", { class: "nr-explain" });
      var statHours = el("div", { class: "nr-stat" });
      var statBudget = el("div", { class: "nr-stat" });
      var statIncome = el("div", { class: "nr-stat" });
      var factorsBox = el("div", { class: "nr-factors" });

      function recompute() {
        state.price = +priceInput.value || 0;
        state.category = catSelect.value;
        state.owned = +ownedInput.value || 0;
        state.usage = Math.min((+usage.value) / 14, 1); state.need = +need.value; state.impulse = +impulse.value;

        var catBudget = STORE().categoryBudget(settings, state.category);
        var result = S().score({
          category: state.category,
          price: state.price,
          category_budget: catBudget,
          monthly_income: settings.monthlyIncome,
          fixed_expenses: settings.fixedExpenses,
          owned_similar: state.owned,
          usage_frequency: state.usage,
          need_clarity: state.need,
          impulse: state.impulse
        });
        lastResult = result;

        var col = RISK_COLOR[result.riskClass];
        var pct = Math.max(0, Math.min(100, result.finalScore));
        gauge.setAttribute("style", "background: conic-gradient(" + col + " " + (pct * 3.6) + "deg, rgba(255,255,255,.10) 0deg);");
        gaugeNum.textContent = result.finalScore;
        gaugeCls.textContent = RISK_LABEL[result.riskClass];
        gaugeCls.setAttribute("style", "color:" + col);
        explainBox.textContent = S().explain(result);

        var wh = S().workHours(state.price, settings);
        statHours.innerHTML = "";
        statHours.appendChild(el("span", { class: "nr-stat-ic", text: "⏱" }));
        statHours.appendChild(el("span", { html: "<b>≈ " + fmt(wh.hours) + " ore</b> de muncă (~" + fmt(wh.workDays) + " zile) pentru a-l plăti" }));

        var bud = result.budgetBreakdown;
        statBudget.innerHTML = "";
        statBudget.appendChild(el("span", { class: "nr-stat-ic", text: "📊" }));
        statBudget.appendChild(el("span", { html: "<b>" + fmt(bud.budget_pressure) + "×</b> din bugetul lunar al categoriei «" + cats[state.category].label + "»" }));

        statIncome.innerHTML = "";
        statIncome.appendChild(el("span", { class: "nr-stat-ic", text: "💸" }));
        var incHtml = "<b>" + fmt(bud.price_to_income * 100) + "%</b> din venitul lunar";
        if (bud.savings_hit > 0) incHtml += " · lovește economiile cu " + money(bud.savings_hit, settings.currency);
        statIncome.appendChild(el("span", { html: incHtml }));

        factorsBox.innerHTML = "";
        (result.topFactors || []).slice(0, 3).forEach(function (f) {
          factorsBox.appendChild(el("span", { class: "nr-chip", text: S().factorLabel(f.factor) }));
        });
      }

      [priceInput, catSelect, ownedInput, usage, need, impulse].forEach(function (c) {
        c.addEventListener("input", recompute);
        c.addEventListener("change", function () {
          if (c === catSelect) STORE().set({ lastCategory: catSelect.value });
        });
      });

      function getContextEstimate() {
        var wh = S().workHours(state.price, settings);
        var lr = lastResult || {};
        return {
          price: state.price, currency: settings.currency,
          categoryLabel: (cats[state.category] || {}).label || state.category,
          workHours: wh.hours,
          deterministic: { final: lr.finalScore, ai1: lr.ai1Score, ai2: lr.ai2Score, riskClass: lr.riskClass },
          factors: {
            budget_pressure: lr.budgetBreakdown && lr.budgetBreakdown.budget_pressure,
            price_to_income: lr.budgetBreakdown && lr.budgetBreakdown.price_to_income,
            owned_similar: state.owned, usage_frequency: state.usage,
            need_clarity: state.need, impulse: state.impulse,
            utility_score: lr.utilityBreakdown && lr.utilityBreakdown.utility_score
          }
        };
      }
      var aiSection = buildAiSection(getContextEstimate, settings);

      var card = el("div", { class: "nr-card nr-card-estimate" }, [
        header("Estimare risc de regret"),
        el("div", { class: "nr-body" }, [
          el("div", { class: "nr-row2" }, [
            el("label", { class: "nr-field" }, [el("span", { class: "nr-lbl", text: "Preț" }),
              el("div", { class: "nr-price-wrap" }, [priceInput, el("span", { class: "nr-cur", text: settings.currency })])]),
            el("label", { class: "nr-field" }, [el("span", { class: "nr-lbl", text: "Categorie" }), catSelect])
          ]),
          el("div", { class: "nr-gauge-wrap" }, [gauge, explainBox]),
          el("div", { class: "nr-stats" }, [statHours, statBudget, statIncome]),
          el("div", { class: "nr-factors-wrap" }, [el("span", { class: "nr-lbl", text: "Factori principali" }), factorsBox]),
          aiSection,
          el("details", { class: "nr-refine" }, [
            el("summary", { text: "Reglează fin (opțional, pentru un scor mai exact)" }),
            el("label", { class: "nr-field" }, [el("span", { class: "nr-lbl", text: "Câte obiecte similare deții deja?" }), ownedInput]),
            sliderRow("Cât de des îl vei folosi?", usage),
            sliderRow("Cât de clară e nevoia?", need),
            sliderRow("Cât de impulsivă e decizia?", impulse)
          ])
        ]),
        el("div", { class: "nr-foot" }, [
          el("button", { class: "nr-btn nr-btn-ghost", text: "Vezi piramida", onclick: showPyramid }),
          el("div", { class: "nr-foot-actions" }, [
            el("button", { class: "nr-btn nr-btn-primary", text: "Mai aștept", onclick: close }),
            el("button", {
              class: "nr-btn nr-btn-soft", text: opts.proceedLabel || "Continui",
              onclick: function () { if (typeof opts.onProceed === "function") opts.onProceed(); close(); }
            })
          ])
        ]),
        el("div", { class: "nr-privacy", text: "🔒 Totul e calculat local, pe calculatorul tău." })
      ]);

      mount(card);
      recompute();
      // Încarcă modelul LightGBM lazy; când e gata, recalculăm cu predicția reală.
      if (NoRegrets.model && NoRegrets.model.ensure) {
        NoRegrets.model.ensure().then(function () { recompute(); });
      }
    });
  }

  function sliderRow(labelText, input) {
    var val = el("span", { class: "nr-slider-val", text: input.value });
    input.addEventListener("input", function () { val.textContent = input.value; });
    return el("label", { class: "nr-field" }, [
      el("span", { class: "nr-lbl" }, [document.createTextNode(labelText), val]),
      input
    ]);
  }

  // ════════════════════════════════════════════════════════════════════════
  //  2. PIRAMIDA IMPORTANȚEI
  // ════════════════════════════════════════════════════════════════════════
  function showPyramid() {
    var pc = CFG().pyramid;
    var tiers = pc.tiers;
    var n = tiers.length;

    var rows = tiers.map(function (tier, i) {
      // lățime crescătoare de la vârf (i=0) spre bază (i=n-1)
      var w = 42 + (i / (n - 1)) * 58; // 42% .. 100%
      var bar = el("button", {
        class: "nr-tier", title: "Vezi exemple",
        style: "width:" + w + "%; background:" + tier.color + ";",
        onclick: function () { showExamples(tier); }
      }, [
        el("span", { class: "nr-tier-range", text: tier.range[0] + "–" + tier.range[1] + "%" }),
        el("span", { class: "nr-tier-label", text: tier.label })
      ]);
      return el("div", { class: "nr-tier-row" }, [bar]);
    });

    var card = el("div", { class: "nr-card nr-card-pyramid" }, [
      header(pc.title),
      el("div", { class: "nr-body" }, [
        el("p", { class: "nr-sub", text: pc.subtitle }),
        el("div", { class: "nr-pyramid" }, rows),
        el("div", { class: "nr-axis" }, [
          el("span", { text: "▲ mai puțin necesar" }),
          el("span", { text: "necesar pentru a trăi ▼" })
        ])
      ])
    ]);
    mount(card);
  }

  function showExamples(tier) {
    var panel = el("div", { class: "nr-card nr-card-examples", style: "border-top:4px solid " + tier.color }, [
      el("div", { class: "nr-head" }, [
        el("div", { class: "nr-brand" }, [
          el("span", { class: "nr-dot", style: "background:" + tier.color }),
          el("span", { class: "nr-title", text: tier.label + "  (" + tier.range[0] + "–" + tier.range[1] + "%)" })
        ]),
        el("button", { class: "nr-x", onclick: showPyramid, title: "Înapoi", html: "&larr;" })
      ]),
      el("div", { class: "nr-body" }, [
        el("p", { class: "nr-sub", text: tier.blurb }),
        el("ul", { class: "nr-examples" }, (tier.examples || []).map(function (ex) {
          return el("li", {}, [el("span", { class: "nr-bullet", style: "background:" + tier.color }), document.createTextNode(ex)]);
        }))
      ]),
      el("div", { class: "nr-foot" }, [
        el("button", { class: "nr-btn nr-btn-ghost", text: "← Înapoi la piramidă", onclick: showPyramid }),
        el("button", { class: "nr-btn nr-btn-soft", text: "Închide", onclick: close })
      ])
    ]);
    mount(panel);
  }

  // ════════════════════════════════════════════════════════════════════════
  //  2b. ÎNCADRAREA PE PIRAMIDĂ (primul pas la „Adaugă în coș")
  //  Calculează scorul final (AI1 + AI2) și evidențiază treapta de importanță
  //  în care se încadrează obiectul (importanță ≈ 100 − risc de regret).
  // ════════════════════════════════════════════════════════════════════════
  function showPyramidPlacement(opts) {
    opts = opts || {};
    return STORE().get().then(function (settings) {
      var ensure = (NoRegrets.model && NoRegrets.model.ensure) ? NoRegrets.model.ensure() : Promise.resolve();
      return ensure.then(function () {
        var cats = CFG().categories;
        var category = opts.category || settings.lastCategory || "altele";
        var price = opts.price != null ? +opts.price : 0;
        var catBudget = STORE().categoryBudget(settings, category);

        // Scor final folosind AMBELE AI-uri (AI1 = model real lazy + AI2 determinist),
        // cu factori comportamentali neutri (se rafinează în pasul următor).
        var result = S().score({
          category: category, price: price, category_budget: catBudget,
          monthly_income: settings.monthlyIncome, fixed_expenses: settings.fixedExpenses,
          owned_similar: opts.owned || 0, usage_frequency: 0.5, need_clarity: 0.5, impulse: 0.5
        });

        var pc = CFG().pyramid;
        var tiers = pc.tiers;
        var n = tiers.length;
        var importance = Math.max(0, Math.min(100, 100 - result.finalScore));
        var hi = Math.min(n - 1, Math.floor(importance / 10));
        var tier = tiers[hi];
        var col = RISK_COLOR[result.riskClass];

        var rows = tiers.map(function (t, i) {
          var w = 42 + (i / (n - 1)) * 58;
          var bar = el("div", {
            class: "nr-tier " + (i === hi ? "nr-tier-hl" : "nr-tier-dim"),
            style: "width:" + w + "%; background:" + t.color + ";"
          }, [
            el("span", { class: "nr-tier-range", text: t.range[0] + "–" + t.range[1] + "%" }),
            el("span", { class: "nr-tier-label", text: t.label })
          ]);
          var row = el("div", { class: "nr-tier-row" }, [bar]);
          if (i === hi) row.appendChild(el("span", { class: "nr-tier-marker", text: "📍 achiziția ta" }));
          return row;
        });

        var card = el("div", { class: "nr-card nr-card-pyramid" }, [
          header("Unde se află achiziția ta?"),
          el("div", { class: "nr-body" }, [
            el("p", { class: "nr-sub", html: "Produs de <b>" + fmt(price) + " " + settings.currency + "</b> · " + (cats[category] ? cats[category].label : category) + ". Cu cât riscul de regret e mai mare, cu atât obiectul stă mai sus (mai puțin necesar)." }),
            el("div", { class: "nr-place-banner", style: "border-color:" + col }, [
              el("span", { class: "nr-place-tier", style: "color:" + col, text: tier.label }),
              el("div", { class: "nr-place-sub", text: tier.range[0] + "–" + tier.range[1] + "% importanță · risc de regret " + result.finalScore + "/100" })
            ]),
            el("div", { class: "nr-pyramid" }, rows),
            el("p", { class: "nr-place-blurb", text: tier.blurb })
          ]),
          el("div", { class: "nr-foot" }, [
            el("span", {}),
            el("button", {
              class: "nr-btn nr-btn-primary", text: "Continuă la scoruri →",
              onclick: function () { if (typeof opts.onContinue === "function") opts.onContinue(); }
            })
          ])
        ]);
        mount(card);
      });
    });
  }

  // ════════════════════════════════════════════════════════════════════════
  //  3. QUIZ-UL DE CHECKOUT (10 întrebări — last safeguard)
  // ════════════════════════════════════════════════════════════════════════
  function showQuiz(opts) {
    opts = opts || {};
    return STORE().get().then(function (settings) {
      var quiz = CFG().quiz;
      var questions = quiz.questions;
      var answers = {};      // id -> option
      var idx = 0;

      var card = el("div", { class: "nr-card nr-card-quiz" });
      mount(card);
      renderQuestion();

      function renderQuestion() {
        var q = questions[idx];
        var chosen = answers[q.id];
        card.innerHTML = "";
        card.appendChild(header(quiz.title));

        var body = el("div", { class: "nr-body" }, [
          el("div", { class: "nr-progress" }, [
            el("div", { class: "nr-progress-bar", style: "width:" + ((idx) / questions.length * 100) + "%" })
          ]),
          el("div", { class: "nr-qcount", text: "Întrebarea " + (idx + 1) + " din " + questions.length }),
          idx === 0 ? el("p", { class: "nr-sub", text: quiz.intro }) : null,
          el("h3", { class: "nr-question", text: q.text }),
          el("div", { class: "nr-options" }, q.options.map(function (opt, oi) {
            var btn = el("button", {
              class: "nr-option" + (chosen === opt ? " nr-option-sel" : ""),
              text: opt.label,
              onclick: function () {
                answers[q.id] = opt;
                if (idx < questions.length - 1) { idx++; renderQuestion(); }
                else renderResult();
              }
            });
            return btn;
          }))
        ]);
        card.appendChild(body);

        card.appendChild(el("div", { class: "nr-foot" }, [
          idx > 0 ? el("button", { class: "nr-btn nr-btn-ghost", text: "← Înapoi", onclick: function () { idx--; renderQuestion(); } })
                  : el("span", {}),
          el("button", { class: "nr-btn nr-btn-soft", text: "Sari peste", onclick: function () {
            if (idx < questions.length - 1) { idx++; renderQuestion(); } else renderResult();
          } })
        ]));
      }

      function renderResult() {
        // Ne asigurăm că modelul LightGBM e încărcat înainte de scorul final.
        var ensure = (NoRegrets.model && NoRegrets.model.ensure) ? NoRegrets.model.ensure() : Promise.resolve();
        ensure.then(renderResultNow);
      }

      function renderResultNow() {
        // Construim inputs/answers pentru scoring din răspunsuri.
        var inputs = {
          category: opts.category || settings.lastCategory || "altele",
          price: opts.price != null ? +opts.price : 0,
          category_budget: STORE().categoryBudget(settings, opts.category || settings.lastCategory || "altele"),
          monthly_income: settings.monthlyIncome,
          fixed_expenses: settings.fixedExpenses
        };
        var risks = [], redFlags = 0;
        questions.forEach(function (q) {
          var opt = answers[q.id];
          if (!opt) return;
          risks.push(opt.risk);
          if (opt.risk >= 0.6) redFlags++;
          if (q.factor) {
            var v = (opt.value != null) ? opt.value : (q.invert ? (1 - opt.risk) : opt.risk);
            inputs[q.factor] = v;
          }
        });
        var avg = risks.length ? risks.reduce(function (a, b) { return a + b; }, 0) / risks.length : 0;
        var result = S().score(inputs);

        var wait = redFlags >= quiz.redFlagThreshold || result.riskClass === "high";
        var verdictCol = wait ? RISK_COLOR.high : (result.riskClass === "medium" ? RISK_COLOR.medium : RISK_COLOR.low);
        var verdictMsg = wait
          ? "Multe semnale indică un risc de regret. Recomandăm să amâni 24–48h."
          : (result.riskClass === "medium"
              ? "Semnale mixte. Mai gândește-te puțin înainte de plată."
              : "Pare o decizie bine fundamentată. Dacă tot o vrei — e ok.");

        card.innerHTML = "";
        card.appendChild(header("Rezultatul verificării"));
        var wh = S().workHours(inputs.price, settings);
        card.appendChild(el("div", { class: "nr-body" }, [
          el("div", { class: "nr-verdict", style: "border-color:" + verdictCol }, [
            el("div", { class: "nr-verdict-score", style: "color:" + verdictCol, text: result.finalScore + "/100" }),
            el("div", {}, [
              el("div", { class: "nr-verdict-cls", style: "color:" + verdictCol, text: RISK_LABEL[result.riskClass] }),
              el("div", { class: "nr-verdict-flags", text: redFlags + " din " + questions.length + " răspunsuri sunt semnale de risc" })
            ])
          ]),
          el("p", { class: "nr-verdict-msg", text: verdictMsg }),
          inputs.price > 0 ? el("div", { class: "nr-stat" }, [
            el("span", { class: "nr-stat-ic", text: "⏱" }),
            el("span", { html: "Costă <b>≈ " + fmt(wh.hours) + " ore</b> de muncă (~" + fmt(wh.workDays) + " zile)." })
          ]) : null,
          el("p", { class: "nr-explain", text: S().explain(result) })
        ]));
        var aiSectionQuiz = buildAiSection(function () {
          return {
            price: inputs.price, currency: settings.currency,
            categoryLabel: (CFG().categories[inputs.category] || {}).label || inputs.category,
            workHours: S().workHours(inputs.price, settings).hours,
            deterministic: { final: result.finalScore, ai1: result.ai1Score, ai2: result.ai2Score, riskClass: result.riskClass },
            factors: {
              budget_pressure: result.budgetBreakdown.budget_pressure,
              price_to_income: result.budgetBreakdown.price_to_income
            },
            quizAnswers: questions.map(function (q) { var o = answers[q.id]; return o ? { q: q.text, a: o.label } : null; }).filter(Boolean)
          };
        }, settings);
        card.appendChild(el("div", { class: "nr-body" }, [aiSectionQuiz]));

        card.appendChild(el("div", { class: "nr-foot" }, [
          el("button", { class: "nr-btn nr-btn-primary", text: "Mai aștept 48h", onclick: close }),
          el("div", { class: "nr-foot-actions" }, [
            el("button", { class: "nr-btn nr-btn-ghost", text: "Refă quiz-ul", onclick: function () { answers = {}; idx = 0; renderQuestion(); } }),
            el("button", {
              class: "nr-btn nr-btn-soft", text: opts.proceedLabel || "Continui spre plată",
              onclick: function () { if (typeof opts.onProceed === "function") opts.onProceed(); close(); }
            })
          ])
        ]));
      }
    });
  }

  // ════════════════════════════════════════════════════════════════════════
  //  Secțiunea AI (AI2 hibrid, opt-in) — reanaliză LLM cu explicații + pro/contra
  // ════════════════════════════════════════════════════════════════════════
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
    });
  }

  function buildAiSection(getContext, settings) {
    var wrap = el("div", { class: "nr-ai" });
    if (!(NoRegrets.llm && NoRegrets.llm.isConfigured(settings))) {
      wrap.appendChild(el("div", { class: "nr-ai-off" }, [
        el("span", { class: "nr-stat-ic", text: "✨" }),
        el("span", { html: "Vrei o reanaliză AI cu explicații, avantaje și dezavantaje? Activeaz-o din <b>Setări → Analiză AI</b> (cheia ta GPT / Claude / Gemini)." })
      ]));
      return wrap;
    }
    var provLabel = NoRegrets.llm.providerLabel(settings.llmProvider);
    var result = el("div", { class: "nr-ai-result" });
    var btn = el("button", { class: "nr-btn nr-btn-ai", html: "✨ Reanalizează cu AI (" + provLabel + ")" });
    btn.addEventListener("click", function () {
      btn.disabled = true;
      result.innerHTML = "";
      result.appendChild(el("div", { class: "nr-ai-loading" }, [
        el("span", { class: "nr-spinner" }), document.createTextNode("Se analizează cu " + provLabel + "…")
      ]));
      NoRegrets.llm.analyze(getContext()).then(function (r) {
        btn.disabled = false;
        renderAi(result, r, getContext());
      });
    });
    wrap.appendChild(btn);
    wrap.appendChild(result);
    return wrap;
  }

  function renderAi(container, r, ctx) {
    container.innerHTML = "";
    if (!r || !r.ok) {
      container.appendChild(el("div", { class: "nr-ai-err", text: "Analiza AI a eșuat: " + ((r && r.error) || "eroare necunoscută") }));
      return;
    }
    var d = ctx.deterministic || {};
    var blend = S().blendLlm ? S().blendLlm(d.ai1, d.ai2, r.score) : null;
    var newFinal = blend ? blend.final : r.score;
    var delta = newFinal - (d.final || 0);
    var arrow = delta > 0.05 ? "↑" : (delta < -0.05 ? "↓" : "→");
    var col = blend ? RISK_COLOR[blend.riskClass] : RISK_COLOR.medium;

    container.appendChild(el("div", { class: "nr-ai-score", style: "border-color:" + col }, [
      el("div", { class: "nr-ai-score-top" }, [
        el("span", { class: "nr-ai-score-num", style: "color:" + col, text: newFinal + "/100" }),
        el("span", { class: "nr-ai-delta", text: arrow + " (determinist: " + d.final + ")" })
      ]),
      el("div", { class: "nr-ai-llm", text: "Scor AI brut: " + r.score + "/100" + (r.recommendation ? " · " + r.recommendation : "") })
    ]));
    if (r.why) container.appendChild(el("p", { class: "nr-ai-why", html: "<b>De ce:</b> " + escapeHtml(r.why) }));
    container.appendChild(el("div", { class: "nr-ai-cols" }, [
      buildAiList("Avantaje", r.pros, "#2f9e6f"),
      buildAiList("Dezavantaje", r.cons, "#e5484d")
    ]));
    container.appendChild(el("div", { class: "nr-ai-note", text: "🔒 Trimis la " + NoRegrets.llm.providerLabel(r.provider) + (r.model ? " · " + r.model : "") }));
  }

  function buildAiList(title, items, color) {
    return el("div", { class: "nr-ai-col" }, [
      el("div", { class: "nr-ai-col-h", style: "color:" + color, text: title }),
      el("ul", { class: "nr-ai-list" }, (items && items.length ? items : ["—"]).map(function (it) {
        return el("li", {}, [el("span", { class: "nr-bullet", style: "background:" + color }), document.createTextNode(String(it))]);
      }))
    ]);
  }

  // ── Export ──────────────────────────────────────────────────────────────
  NoRegrets.ui = {
    showEstimateModal: showEstimateModal,
    showPyramid: showPyramid,
    showPyramidPlacement: showPyramidPlacement,
    showQuiz: showQuiz,
    close: close
  };
})();
