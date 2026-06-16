/*
 * llm.js — client subțire către service worker pentru stratul AI2 hibrid.
 * Nu face apeluri de rețea direct (CORS); trimite mesaje către background.js.
 */
(function () {
  "use strict";
  var NoRegrets = (window.NoRegrets = window.NoRegrets || {});

  var PROVIDER_LABELS = {
    openai: "OpenAI (GPT)",
    anthropic: "Anthropic (Claude)",
    gemini: "Google (Gemini)"
  };

  function send(type, payload) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(Object.assign({ type: type }, payload || {}), function (resp) {
          if (chrome.runtime.lastError) { resolve({ ok: false, error: chrome.runtime.lastError.message }); return; }
          resolve(resp || { ok: false, error: "fără răspuns de la service worker" });
        });
      } catch (e) {
        resolve({ ok: false, error: String((e && e.message) || e) });
      }
    });
  }

  NoRegrets.llm = {
    isConfigured: function (s) { return !!(s && s.llmEnabled && s.llmApiKey); },
    providerLabel: function (p) { return PROVIDER_LABELS[p] || p; },
    analyze: function (context) { return send("nr-llm-analyze", { context: context }); },
    test: function () { return send("nr-llm-test"); },
    openOptions: function () { return send("nr-open-options"); }
  };
})();
