/* options.js — pagina de setări. Persistă tot în chrome.storage.local. */
(function () {
  "use strict";
  var NR = window.NoRegrets;
  var FIELDS = ["currency", "monthlyIncome", "fixedExpenses", "monthlyWorkHours", "netHourlyWage", "hoursPerDay",
    "llmProvider", "llmApiKey", "llmModel"];
  var TOGGLES = ["enabled", "showEstimateOnAddToCart", "showQuizOnCheckout", "llmEnabled"];
  var MODEL_PLACEHOLDER = { openai: "gpt-4o-mini", anthropic: "claude-3-5-sonnet-latest", gemini: "gemini-1.5-flash" };

  function fmt(n) { return Number(n || 0).toLocaleString("ro-RO", { maximumFractionDigits: 2 }); }

  function buildBudgetInputs(settings) {
    var wrap = document.getElementById("budgets");
    wrap.innerHTML = "";
    var cats = NR.config.categories;
    Object.keys(cats).forEach(function (key) {
      var val = NR.storage.categoryBudget(settings, key);
      var label = document.createElement("label");
      label.className = "field";
      var span = document.createElement("span");
      span.textContent = cats[key].label;
      var input = document.createElement("input");
      input.type = "number"; input.min = "0"; input.step = "25";
      input.id = "budget__" + key; input.value = val;
      input.addEventListener("input", updatePreview);
      label.appendChild(span); label.appendChild(input);
      wrap.appendChild(label);
    });
  }

  function readForm(base) {
    var out = Object.assign({}, base);
    TOGGLES.forEach(function (id) { out[id] = document.getElementById(id).checked; });
    out.currency = document.getElementById("currency").value || "lei";
    out.monthlyIncome = +document.getElementById("monthlyIncome").value || 0;
    out.fixedExpenses = +document.getElementById("fixedExpenses").value || 0;
    out.monthlyWorkHours = +document.getElementById("monthlyWorkHours").value || 160;
    out.netHourlyWage = +document.getElementById("netHourlyWage").value || 0;
    out.hoursPerDay = +document.getElementById("hoursPerDay").value || 8;
    out.llmProvider = document.getElementById("llmProvider").value || "openai";
    out.llmApiKey = document.getElementById("llmApiKey").value || "";
    out.llmModel = document.getElementById("llmModel").value.trim();
    out.categoryBudgets = Object.assign({}, base.categoryBudgets);
    Object.keys(NR.config.categories).forEach(function (key) {
      out.categoryBudgets[key] = +document.getElementById("budget__" + key).value || 0;
    });
    return out;
  }

  function updatePreview() {
    var s = readForm(NR.storage.defaults());
    var wh = NR.scoring.workHours(0, s);
    var ex = NR.scoring.workHours(1000, s);
    document.getElementById("preview").innerHTML =
      "1 oră de muncă ≈ <b>" + fmt(wh.hourlyWage) + " " + s.currency + "</b>. " +
      "Un produs de <b>1000 " + s.currency + "</b> ≈ <b>" + fmt(ex.hours) + " ore</b> (~" + fmt(ex.workDays) + " zile) de muncă.";
  }

  function fill(s) {
    TOGGLES.forEach(function (id) { document.getElementById(id).checked = !!s[id]; });
    FIELDS.forEach(function (id) { document.getElementById(id).value = s[id]; });
    buildBudgetInputs(s);
    updateModelPlaceholder();
    updatePreview();
  }

  function updateModelPlaceholder() {
    var p = document.getElementById("llmProvider").value;
    document.getElementById("llmModel").placeholder = MODEL_PLACEHOLDER[p] || "";
  }

  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    setTimeout(function () { t.classList.remove("show"); }, 1800);
  }

  document.addEventListener("DOMContentLoaded", function () {
    NR.storage.get().then(fill);

    FIELDS.forEach(function (id) { document.getElementById(id).addEventListener("input", updatePreview); });
    document.getElementById("llmProvider").addEventListener("change", updateModelPlaceholder);

    document.getElementById("test-key").addEventListener("click", function () {
      var btn = this, status = document.getElementById("llm-status");
      status.textContent = "Se salvează și se testează…"; status.style.color = "#64748b"; status.classList.add("show");
      btn.disabled = true;
      NR.storage.get().then(function (base) { return NR.storage.set(readForm(base)); }).then(function () {
        return NR.llm.test();
      }).then(function (r) {
        btn.disabled = false;
        if (r && r.ok) {
          status.textContent = "✓ Cheie validă (" + NR.llm.providerLabel(r.provider) + (r.model ? " · " + r.model : "") + ")";
          status.style.color = "#15803d";
        } else {
          status.textContent = "✗ " + ((r && r.error) || "eroare necunoscută");
          status.style.color = "#b91c1c";
        }
        status.classList.add("show");
      });
    });

    document.getElementById("save").addEventListener("click", function () {
      NR.storage.get().then(function (base) {
        var patch = readForm(base);
        NR.storage.set(patch).then(function () { toast("✓ Salvat"); });
      });
    });

    document.getElementById("reset").addEventListener("click", function () {
      var d = NR.storage.defaults();
      NR.storage.set(d).then(function () { fill(d); toast("Resetat la implicit"); });
    });
  });
})();
