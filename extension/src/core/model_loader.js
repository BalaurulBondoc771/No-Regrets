/*
 * model_loader.js — încarcă LAZY modelul LightGBM (src/model/lgbm_model.js, ~700KB)
 * doar atunci când chiar e nevoie de un scor (la coș / checkout / estimare), nu pe
 * fiecare pagină. După încărcare, îl conectează la motorul de scoring ca AI1.
 * Dacă încărcarea eșuează, scoring-ul rămâne pe funcția latentă (fallback).
 */
(function () {
  "use strict";
  var NoRegrets = (window.NoRegrets = window.NoRegrets || {});
  var _promise = null;

  function ensure() {
    if (_promise) return _promise;
    var sc = NoRegrets.scoring;
    if (sc && sc.hasLgbm && sc.hasLgbm()) { _promise = Promise.resolve(true); return _promise; }
    var url = (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL)
      ? chrome.runtime.getURL("src/model/lgbm_model.js") : null;
    if (!url || typeof sc === "undefined") { _promise = Promise.resolve(false); return _promise; }

    _promise = import(url).then(function (mod) {
      var fn = mod && (mod.lgbmScore || mod.default);
      if (fn && sc.setLgbm) { sc.setLgbm(fn); return true; }
      return false;
    }).catch(function (e) {
      console.warn("No Regrets: nu am putut încărca modelul LightGBM, folosesc funcția latentă.", e);
      return false;
    });
    return _promise;
  }

  NoRegrets.model = { ensure: ensure };
})();
