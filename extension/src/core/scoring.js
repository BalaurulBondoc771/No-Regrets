/*
 * scoring.js — Motorul de scoring portat 1:1 din MVP-ul Python (no_regrets/).
 *
 * Rulează 100% local, în browser. Nu trimite nimic în afară.
 *
 * Reproduce fidel:
 *   - core/utility_model.py   → teoria utilității (concavă, saturantă)
 *   - core/budget.py          → presiunea pe buget / venit / economii
 *   - model AI1 (heuristic)    → funcția latentă logistică (_latent_regret_prob)
 *   - behavioral/rules.py      → AI2 (euristic + Decision Regret Scale + disonanță)
 *   - core/regret_scoring.py   → fuziunea  final = w*AI1 + (1-w)*AI2
 *   - core/explain.py          → explicația probabilistică
 *
 * Notă despre AI1: extensia folosește funcția latentă logistică (aceeași pe care
 * modelul LightGBM era antrenat să o recupereze). Modelul .pkl nu poate rula în
 * browser; funcția latentă este echivalentul ei fidel, fără dependențe externe.
 */
(function () {
  "use strict";
  var NoRegrets = (window.NoRegrets = window.NoRegrets || {});
  var CFG = function () { return NoRegrets.config; };

  // ── Utilitare ───────────────────────────────────────────────────────────
  function clamp01(x) { x = +x; return x < 0 ? 0 : x > 1 ? 1 : x; }
  function round(x, n) { var p = Math.pow(10, n || 0); return Math.round((+x + Number.EPSILON) * p) / p; }
  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

  function model() { return CFG().model; }
  function categoryK(category) {
    var cats = CFG().categories;
    if (cats[category] && typeof cats[category].k === "number") return cats[category].k;
    return model().DEFAULT_K;
  }

  // ── 1. Teoria utilității (port din utility_model.py) ──────────────────────
  function satConst() {
    return -Math.log(1 - model().SATURATION_FRACTION); // ≈ 2.9957
  }
  function totalUtility(q, k, uMax) {
    return uMax * (1 - Math.exp(-k * Math.max(q, 0)));
  }
  function marginalUtility(q, k, uMax) {
    return uMax * k * Math.exp(-k * Math.max(q, 0));
  }
  function saturationPoint(k) {
    return k > 0 ? satConst() / k : Infinity;
  }
  function evaluateUtility(category, ownedSimilar, usageFrequency, needClarity, k) {
    var uMax = model().U_MAX;
    k = (k == null) ? categoryK(category) : k;
    var owned = Math.max(+ownedSimilar || 0, 0);
    var usage = clamp01(usageFrequency);
    var need = clamp01(needClarity);

    var muRaw = Math.exp(-k * owned);          // ∈ (0,1]
    var utilityScore = muRaw * usage * need;   // filtrat de folosință și nevoie
    var qSat = saturationPoint(k);

    return {
      utility_score: round(utilityScore, 4),
      marginal_utility: round(marginalUtility(owned, k, uMax), 4),
      saturation_point: qSat === Infinity ? Infinity : round(qSat, 2),
      saturation_ratio: qSat === Infinity ? 0 : round(owned / qSat, 4),
      total_utility_now: round(totalUtility(owned, k, uMax), 4),
      total_utility_after: round(totalUtility(owned + 1, k, uMax), 4)
    };
  }

  // ── 2. Modelul de buget (port din budget.py) ──────────────────────────────
  function evaluateBudget(price, categoryBudget, monthlyIncome, fixedExpenses) {
    price = Math.max(+price || 0, 0);
    var catBudget = Math.max(+categoryBudget || 0, 1e-9);
    var income = Math.max(+monthlyIncome || 0, 1e-9);
    fixedExpenses = Math.max(+fixedExpenses || 0, 0);

    var disposableCash = Math.max(income - fixedExpenses, 0);
    var savingsHit = Math.max(price - disposableCash, 0);

    return {
      budget_pressure: round(price / catBudget, 4),
      price_to_income: round(price / income, 4),
      savings_hit: round(savingsHit, 2),
      savings_hit_ratio: price > 0 ? round(savingsHit / price, 4) : 0,
      over_category_budget: price > catBudget
    };
  }

  // ── 3. AI 1 — funcția latentă logistică (port din synthetic_data.py) ──────
  function latentRegretProb(f) {
    var w = model().FACTOR_WEIGHTS;
    var z =
      w.impulse * f.impulse +
      w.price_to_income * Math.min(f.price_to_income, 1.5) +
      w.budget_pressure * Math.min(f.budget_pressure, 2.0) +
      w.social_pressure * f.social_pressure +
      w.unexplored_alternatives * f.unexplored_alternatives +
      w.low_usage_frequency * (1 - f.usage_frequency) +
      w.low_need_clarity * (1 - f.need_clarity) +
      w.regret_history * f.regret_history +
      w.emotional_state * f.emotional_state +
      w.low_utility * (1 - f.utility_score) +
      w.saturation * Math.min(f.saturation_ratio, 1.5);
    z -= model().LATENT_BIAS; // centrare pentru clase echilibrate
    return sigmoid(z);
  }
  // Dacă modelul LightGBM transpilat e încărcat (via model_loader.js), îl folosim ca
  // AI1 — predicții identice cu predict_proba din MVP. Altfel, funcția latentă (fallback).
  var _lgbm = null;
  function setLgbm(fn) { _lgbm = (typeof fn === "function") ? fn : null; }
  function hasLgbm() { return !!_lgbm; }
  function ai1Score(features) {
    if (_lgbm) {
      var order = model().FEATURE_ORDER;
      var arr = order.map(function (k) { var v = +features[k]; return isNaN(v) ? 0 : v; });
      var out = _lgbm(arr);
      var prob = Array.isArray(out) ? out[out.length - 1] : out;
      prob = Math.max(0, Math.min(1, prob));
      return { ai1_score: round(prob * 100, 1), probability: round(prob, 4), source: "lightgbm" };
    }
    var p = latentRegretProb(features);
    return { ai1_score: round(p * 100, 1), probability: round(p, 4), source: "latent-logistic" };
  }

  // ── 4. AI 2 — comportamental (port din behavioral/rules.py) ───────────────
  function drsScore(answers) {
    var keys = ["drs_right_choice", "drs_regret", "drs_harm", "drs_wise", "drs_same_again"];
    for (var i = 0; i < keys.length; i++) {
      var v = answers[keys[i]];
      if (v === undefined || v === null || v === "") return null;
    }
    var rc = +answers.drs_right_choice, rg = +answers.drs_regret, hm = +answers.drs_harm,
        wi = +answers.drs_wise, sa = +answers.drs_same_again;
    if ([rc, rg, hm, wi, sa].some(isNaN)) return null;
    // Reorientăm: valoare mare = regret mare. Itemii pozitivi se inversează (6 - x).
    var items = [(6 - rc), rg, hm, (6 - wi), (6 - sa)];
    var mean = items.reduce(function (a, b) { return a + b; }, 0) / items.length; // 1..5
    return (mean - 1) * 25.0; // 0..100
  }
  function dissonanceScore(answers) {
    var e = answers.diss_emotional, w = answers.diss_wisdom, d = answers.diss_deal;
    if (e == null || w == null || d == null) return null;
    e = +e; w = +w; d = +d;
    if ([e, w, d].some(isNaN)) return null;
    var weighted = (15 * e + 4 * w + 3 * d) / 22.0;
    return weighted * 100.0;
  }
  function heuristicScore(features) {
    var w = model().FACTOR_WEIGHTS;
    var g = function (k, dflt) { return features[k] === undefined ? dflt : features[k]; };
    var contrib = {
      impulse: w.impulse * g("impulse", 0),
      price_to_income: w.price_to_income * Math.min(g("price_to_income", 0), 1.5),
      budget_pressure: w.budget_pressure * Math.min(g("budget_pressure", 0), 2.0),
      social_pressure: w.social_pressure * g("social_pressure", 0),
      unexplored_alternatives: w.unexplored_alternatives * g("unexplored_alternatives", 0),
      low_usage_frequency: w.low_usage_frequency * (1 - g("usage_frequency", 1)),
      low_need_clarity: w.low_need_clarity * (1 - g("need_clarity", 1)),
      regret_history: w.regret_history * g("regret_history", 0),
      emotional_state: w.emotional_state * g("emotional_state", 0),
      low_utility: w.low_utility * (1 - g("utility_score", 1)),
      saturation: w.saturation * Math.min(g("saturation_ratio", 0), 1.5)
    };
    var sumW = Object.keys(w).reduce(function (a, k) { return a + w[k]; }, 0);
    var maxPossible = sumW * 1.0 + w.price_to_income * 0.5 + w.budget_pressure * 1.0 + w.saturation * 0.5;
    var sum = Object.keys(contrib).reduce(function (a, k) { return a + contrib[k]; }, 0);
    var score = sum / maxPossible * 100.0;
    return { score: Math.min(Math.max(score, 0), 100), contrib: contrib };
  }
  function ai2Score(features, answers) {
    answers = answers || {};
    var h = heuristicScore(features);
    var drs = drsScore(answers);
    var diss = dissonanceScore(answers);

    var parts = [["heuristic", h.score, 0.5]];
    if (drs !== null) parts.push(["decision_regret_scale", drs, 0.3]);
    if (diss !== null) parts.push(["post_purchase_dissonance", diss, 0.2]);

    var totalW = parts.reduce(function (a, p) { return a + p[2]; }, 0);
    var blended = parts.reduce(function (a, p) { return a + p[1] * p[2]; }, 0) / totalW;

    var topFactors = Object.keys(h.contrib)
      .map(function (k) { return { factor: k, weight: round(h.contrib[k], 3) }; })
      .sort(function (a, b) { return b.weight - a.weight; })
      .slice(0, 4);

    var components = {};
    parts.forEach(function (p) { components[p[0]] = round(p[1], 1); });

    return {
      ai2_score: round(blended, 1),
      components: components,
      top_factors: topFactors,
      scales_used: parts.filter(function (p) { return p[0] !== "heuristic"; }).map(function (p) { return p[0]; })
    };
  }

  // ── 5. Construcția feature-urilor + fuziune (port din regret_scoring.py) ──
  function buildFeatures(inputs) {
    var util = evaluateUtility(
      inputs.category,
      inputs.owned_similar || 0,
      inputs.usage_frequency != null ? inputs.usage_frequency : 0.5,
      inputs.need_clarity != null ? inputs.need_clarity : 0.5
    );
    var bud = evaluateBudget(
      inputs.price,
      inputs.category_budget,
      inputs.monthly_income,
      inputs.fixed_expenses || 0
    );
    var features = {
      impulse: inputs.impulse != null ? inputs.impulse : 0.5,
      price_to_income: bud.price_to_income,
      budget_pressure: bud.budget_pressure,
      social_pressure: inputs.social_pressure || 0,
      unexplored_alternatives: inputs.unexplored_alternatives || 0,
      usage_frequency: inputs.usage_frequency != null ? inputs.usage_frequency : 0.5,
      need_clarity: inputs.need_clarity != null ? inputs.need_clarity : 0.5,
      regret_history: inputs.regret_history || 0,
      emotional_state: inputs.emotional_state || 0,
      owned_similar: +(inputs.owned_similar || 0),
      utility_score: util.utility_score,
      saturation_ratio: util.saturation_ratio
    };
    return { features: features, utility: util, budget: bud };
  }

  function classify(score) {
    var m = model();
    if (score < m.THRESHOLD_LOW) return "low";
    if (score < m.THRESHOLD_HIGH) return "medium";
    return "high";
  }

  function score(inputs, answers, w) {
    if (w == null) w = model().AI1_WEIGHT;
    var built = buildFeatures(inputs);
    var features = built.features;

    var ai1 = ai1Score(features);
    var ai2 = ai2Score(features, answers);

    var final = round(w * ai1.ai1_score + (1 - w) * ai2.ai2_score, 1);

    return {
      finalScore: final,
      riskClass: classify(final),
      ai1Score: ai1.ai1_score,
      ai2Score: ai2.ai2_score,
      ai1Source: ai1.source,
      scoringMethod: "hybrid_" + Math.round(w * 100) + "_ai1_" + Math.round((1 - w) * 100) + "_ai2",
      utilityBreakdown: built.utility,
      budgetBreakdown: built.budget,
      topFactors: ai2.top_factors,
      ai2Components: ai2.components,
      scalesUsed: ai2.scales_used,
      features: features
    };
  }

  // ── 6. Explicația probabilistică (port din explain.py) ───────────────────
  var FACTOR_LABELS = {
    impulse: "decizia pare impulsivă",
    price_to_income: "prețul e mare raportat la venit",
    budget_pressure: "achiziția depășește bugetul lunar al categoriei",
    social_pressure: "există presiune socială",
    unexplored_alternatives: "există alternative neanalizate",
    low_usage_frequency: "obiectul va fi folosit rar",
    low_need_clarity: "nevoia nu e clară",
    regret_history: "ai un istoric de regrete similare",
    emotional_state: "ești sub o emoție puternică",
    low_utility: "utilitatea reală e scăzută",
    saturation: "ești aproape de punctul de saturație"
  };
  var CLASS_MESSAGE = {
    low: "Estimarea sugerează un risc SCĂZUT de regret. Pare o achiziție bine fundamentată.",
    medium: "Estimarea sugerează un risc MODERAT de regret. Merită o pauză scurtă de gândire.",
    high: "Estimarea sugerează un risc RIDICAT de regret. Recomandăm amânarea deciziei 24–48h."
  };
  function explain(result) {
    var lines = [];
    lines.push("Scor de risc: " + result.finalScore + "/100 — " + CLASS_MESSAGE[result.riskClass]);
    var top = (result.topFactors || []).slice(0, 3);
    if (top.length) {
      lines.push("Factori principali: " + top.map(function (f) {
        return FACTOR_LABELS[f.factor] || f.factor;
      }).join(", ") + ".");
    }
    return lines.join("\n");
  }
  function factorLabel(key) { return FACTOR_LABELS[key] || key; }

  // ── 7. Calculul „ore de muncă" pentru a plăti obiectul ────────────────────
  function workHours(price, settings) {
    price = Math.max(+price || 0, 0);
    var hoursPerDay = (settings && +settings.hoursPerDay) || 8;
    var hourly;
    if (settings && +settings.netHourlyWage > 0) {
      hourly = +settings.netHourlyWage;
    } else {
      var income = (settings && +settings.monthlyIncome) || 0;
      var monthlyHours = (settings && +settings.monthlyWorkHours) || 160;
      hourly = monthlyHours > 0 ? income / monthlyHours : 0;
    }
    var hours = hourly > 0 ? price / hourly : Infinity;
    return {
      hourlyWage: round(hourly, 2),
      hours: hours === Infinity ? Infinity : round(hours, 1),
      workDays: hours === Infinity ? Infinity : round(hours / hoursPerDay, 1),
      hoursPerDay: hoursPerDay
    };
  }

  // ── Stratul AI2 hibrid: îmbină AI2 determinist cu scorul LLM (ca în MVP) ──
  // ai2_blended = 0.5*ai2_det + 0.5*llm ; final = w*ai1 + (1-w)*ai2_blended
  function blendLlm(ai1, ai2det, llmScore, w) {
    if (w == null) w = model().AI1_WEIGHT;
    var ai2Blended = 0.5 * ai2det + 0.5 * llmScore;
    var final = round(w * ai1 + (1 - w) * ai2Blended, 1);
    return { ai2Blended: round(ai2Blended, 1), final: final, riskClass: classify(final) };
  }

  // ── Export ────────────────────────────────────────────────────────────────
  NoRegrets.scoring = {
    clamp01: clamp01,
    round: round,
    categoryK: categoryK,
    evaluateUtility: evaluateUtility,
    evaluateBudget: evaluateBudget,
    ai1Score: ai1Score,
    setLgbm: setLgbm,
    hasLgbm: hasLgbm,
    ai2Score: ai2Score,
    buildFeatures: buildFeatures,
    classify: classify,
    score: score,
    explain: explain,
    factorLabel: factorLabel,
    workHours: workHours,
    blendLlm: blendLlm
  };
})();
