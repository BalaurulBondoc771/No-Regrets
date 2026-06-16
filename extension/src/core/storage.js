/*
 * storage.js — Setările utilizatorului, persistate LOCAL în chrome.storage.local.
 * Nimic nu pleacă de pe calculator. Toate valorile au valori implicite rezonabile.
 */
(function () {
  "use strict";
  var NoRegrets = (window.NoRegrets = window.NoRegrets || {});

  function defaultCategoryBudgets() {
    var out = {};
    var cats = (NoRegrets.config && NoRegrets.config.categories) || {};
    Object.keys(cats).forEach(function (key) {
      out[key] = cats[key].defaultBudget != null ? cats[key].defaultBudget : 500;
    });
    return out;
  }

  function defaults() {
    return {
      enabled: true,                  // comutator general
      showEstimateOnAddToCart: true,  // pop-up estimare la „Adaugă în coș"
      showQuizOnCheckout: true,       // quiz de 10 întrebări la checkout
      currency: (NoRegrets.config && NoRegrets.config.currencyDefault) || "lei",
      monthlyIncome: 6000,            // venit lunar net
      fixedExpenses: 4000,            // cheltuieli fixe lunare
      monthlyWorkHours: 160,          // ore lucrate / lună (pt. calculul orelor de muncă)
      netHourlyWage: 0,               // dacă > 0, se folosește direct (altfel = venit/ore)
      hoursPerDay: 8,                 // ore/zi pt. conversia în zile de muncă
      categoryBudgets: defaultCategoryBudgets(),
      lastCategory: "altele",

      // ── Analiză AI (AI2 hibrid, opt-in) ──────────────────────────────────
      llmEnabled: false,              // dacă e activată reanaliza cu LLM
      llmProvider: "openai",          // "openai" | "anthropic" | "gemini"
      llmApiKey: "",                  // cheia TA (rămâne local, în chrome.storage)
      llmModel: ""                    // gol = model implicit pe provider
    };
  }

  var hasChrome = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

  function get() {
    return new Promise(function (resolve) {
      var d = defaults();
      if (!hasChrome) { resolve(d); return; }
      chrome.storage.local.get(d, function (stored) {
        // Asigură că noile categorii primesc buget implicit chiar dacă lipseau din storage.
        var merged = Object.assign({}, d, stored);
        merged.categoryBudgets = Object.assign({}, d.categoryBudgets, stored.categoryBudgets || {});
        resolve(merged);
      });
    });
  }

  function set(patch) {
    return new Promise(function (resolve) {
      if (!hasChrome) { resolve(patch); return; }
      chrome.storage.local.set(patch, function () { resolve(patch); });
    });
  }

  function categoryBudget(settings, category) {
    if (settings.categoryBudgets && settings.categoryBudgets[category] != null) {
      return settings.categoryBudgets[category];
    }
    var cats = (NoRegrets.config && NoRegrets.config.categories) || {};
    return (cats[category] && cats[category].defaultBudget) || 500;
  }

  NoRegrets.storage = {
    defaults: defaults,
    get: get,
    set: set,
    categoryBudget: categoryBudget
  };
})();
