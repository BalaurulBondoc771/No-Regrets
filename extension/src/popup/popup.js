/* popup.js — logica pop-up-ului din bara de unelte. */
(function () {
  "use strict";
  var NR = window.NoRegrets;

  function fmt(n) { return Number(n || 0).toLocaleString("ro-RO", { maximumFractionDigits: 1 }); }

  document.addEventListener("DOMContentLoaded", function () {
    var tCart = document.getElementById("t-cart");
    var tQuiz = document.getElementById("t-quiz");
    var tEnabled = document.getElementById("t-enabled");
    var summary = document.getElementById("summary");

    NR.storage.get().then(function (s) {
      tCart.checked = !!s.showEstimateOnAddToCart;
      tQuiz.checked = !!s.showQuizOnCheckout;
      tEnabled.checked = !!s.enabled;

      var wh = NR.scoring.workHours(0, s);
      var hourly = wh.hourlyWage;
      summary.innerHTML =
        "Venit lunar: <b>" + fmt(s.monthlyIncome) + " " + s.currency + "</b><br>" +
        "1 oră de muncă ≈ <b>" + fmt(hourly) + " " + s.currency + "</b><br>" +
        "Modifică totul din Setări.";
    });

    tCart.addEventListener("change", function () { NR.storage.set({ showEstimateOnAddToCart: tCart.checked }); });
    tQuiz.addEventListener("change", function () { NR.storage.set({ showQuizOnCheckout: tQuiz.checked }); });
    tEnabled.addEventListener("change", function () { NR.storage.set({ enabled: tEnabled.checked }); });

    document.getElementById("btn-pyramid").addEventListener("click", function () {
      NR.ui.showPyramid();
    });
    document.getElementById("btn-estimate").addEventListener("click", function () {
      NR.storage.get().then(function (s) {
        NR.ui.showEstimateModal({ price: 0, category: s.lastCategory || "altele" });
      });
    });
    document.getElementById("btn-settings").addEventListener("click", function () {
      if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
      else window.open(chrome.runtime.getURL("src/options/options.html"));
    });
  });
})();
