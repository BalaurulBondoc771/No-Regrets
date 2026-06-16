/*
 * background.js — service worker (MV3).
 *
 * Stratul AI2 hibrid, OPT-IN: reanalizează achiziția cu un LLM ales de utilizator
 * (OpenAI / Anthropic / Gemini), folosind CHEIA LUI. Apelul se face de aici (nu din
 * content script) ca să ocolească CORS. Datele pleacă spre provider DOAR când
 * utilizatorul a activat opțiunea și are cheie — și doar la cerere explicită.
 *
 * Returnează JSON: { score (0-100), why, pros[], cons[], recommendation }.
 */
"use strict";

var DEFAULT_MODELS = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-sonnet-latest",
  gemini: "gemini-1.5-flash"
};

function getSettings() {
  return new Promise(function (resolve) {
    chrome.storage.local.get(
      { llmEnabled: false, llmProvider: "openai", llmApiKey: "", llmModel: "" },
      resolve
    );
  });
}

function systemPrompt() {
  return (
    "Ești un consilier financiar comportamental, calm și obiectiv. Evaluezi riscul ca o " +
    "persoană să REGRETE o achiziție, pe baza utilității reale, a bugetului și a psihologiei " +
    "consumatorului. Răspunzi DOAR cu un obiect JSON valid, fără markdown, fără text în plus. " +
    'Schema exactă: {"score": <întreg 0-100, risc de regret>, "why": "<de ce acest scor, ' +
    'și de ce diferă de scorul determinist dacă diferă>", "pros": ["<avantaj>"], ' +
    '"cons": ["<dezavantaj>"], "recommendation": "<cumpără|așteaptă|evită>"}. ' +
    "Scrie why/pros/cons în limba română, concis și concret."
  );
}

function userPrompt(ctx) {
  var d = ctx.deterministic || {};
  var f = ctx.factors || {};
  var lines = [];
  lines.push("Context achiziție:");
  lines.push("- Preț: " + ctx.price + " " + (ctx.currency || "lei"));
  lines.push("- Categorie: " + (ctx.categoryLabel || "-"));
  if (ctx.workHours != null) lines.push("- Cost în timp: ~" + ctx.workHours + " ore de muncă");
  lines.push("- Scor determinist de risc: " + d.final + "/100 (AI1=" + d.ai1 + ", AI2=" + d.ai2 + ", clasă=" + d.riskClass + ")");
  lines.push("Factori relevanți:");
  Object.keys(f).forEach(function (k) { lines.push("  • " + k + ": " + f[k]); });
  if (ctx.quizAnswers && ctx.quizAnswers.length) {
    lines.push("Răspunsuri la quiz-ul de verificare:");
    ctx.quizAnswers.forEach(function (qa) { lines.push("  • " + qa.q + " → " + qa.a); });
  }
  lines.push("");
  lines.push(
    "Reanalizează riscul de regret. Oferă scorul tău (0-100), explică de ce (și de ce diferă " +
    "de scorul determinist, dacă diferă), apoi listează avantaje (pros) și dezavantaje (cons) " +
    "concrete ale acestei achiziții. Răspunde DOAR cu JSON conform schemei."
  );
  return lines.join("\n");
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise(function (_, reject) { setTimeout(function () { reject(new Error("timeout (" + ms + "ms)")); }, ms); })
  ]);
}

async function callOpenAI(key, model, sys, usr) {
  var r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model || DEFAULT_MODELS.openai,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: sys }, { role: "user", content: usr }]
    })
  });
  var data = await r.json().catch(function () { return null; });
  if (!r.ok) throw new Error("OpenAI " + r.status + ": " + ((data && data.error && data.error.message) || r.statusText));
  return data.choices[0].message.content;
}

async function callAnthropic(key, model, sys, usr) {
  var r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: model || DEFAULT_MODELS.anthropic,
      max_tokens: 800,
      system: sys,
      messages: [{ role: "user", content: usr }]
    })
  });
  var data = await r.json().catch(function () { return null; });
  if (!r.ok) throw new Error("Anthropic " + r.status + ": " + ((data && data.error && data.error.message) || r.statusText));
  return (data.content || []).map(function (b) { return b.text || ""; }).join("");
}

async function callGemini(key, model, sys, usr) {
  var m = model || DEFAULT_MODELS.gemini;
  var url = "https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent?key=" + encodeURIComponent(key);
  var r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sys }] },
      contents: [{ role: "user", parts: [{ text: usr }] }],
      generationConfig: { temperature: 0.4, responseMimeType: "application/json" }
    })
  });
  var data = await r.json().catch(function () { return null; });
  if (!r.ok) throw new Error("Gemini " + r.status + ": " + ((data && data.error && data.error.message) || r.statusText));
  return (data.candidates[0].content.parts || []).map(function (p) { return p.text || ""; }).join("");
}

function callProvider(provider, key, model, sys, usr) {
  if (provider === "anthropic") return callAnthropic(key, model, sys, usr);
  if (provider === "gemini") return callGemini(key, model, sys, usr);
  return callOpenAI(key, model, sys, usr);
}

function parseJsonLoose(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch (e) { /* fallthrough */ }
  var m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e2) { /* fallthrough */ } }
  return null;
}

async function analyze(ctx) {
  var s = await getSettings();
  if (!s.llmEnabled) return { ok: false, error: "Analiza AI nu e activată în setări." };
  if (!s.llmApiKey) return { ok: false, error: "Lipsește cheia API. Adaug-o în setări." };

  var raw;
  try {
    raw = await withTimeout(callProvider(s.llmProvider, s.llmApiKey, s.llmModel, systemPrompt(), userPrompt(ctx)), 30000);
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
  var parsed = parseJsonLoose(raw);
  if (!parsed || typeof parsed.score === "undefined") {
    return { ok: false, error: "Răspuns AI neinterpretabil." };
  }
  var score = Math.max(0, Math.min(100, Number(parsed.score)));
  return {
    ok: true,
    score: Math.round(score),
    why: String(parsed.why || ""),
    pros: Array.isArray(parsed.pros) ? parsed.pros.map(String) : [],
    cons: Array.isArray(parsed.cons) ? parsed.cons.map(String) : [],
    recommendation: String(parsed.recommendation || ""),
    provider: s.llmProvider,
    model: s.llmModel || DEFAULT_MODELS[s.llmProvider]
  };
}

async function testKey() {
  var s = await getSettings();
  if (!s.llmApiKey) return { ok: false, error: "Lipsește cheia API." };
  var sys = "Răspunde DOAR cu JSON.";
  var usr = 'Returnează exact: {"score":50,"why":"test","pros":[],"cons":[],"recommendation":"așteaptă"}';
  try {
    var raw = await withTimeout(callProvider(s.llmProvider, s.llmApiKey, s.llmModel, sys, usr), 20000);
    var parsed = parseJsonLoose(raw);
    if (!parsed) return { ok: false, error: "Cheie ok, dar răspuns neinterpretabil." };
    return { ok: true, provider: s.llmProvider, model: s.llmModel || DEFAULT_MODELS[s.llmProvider] };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || !msg.type) return;
  if (msg.type === "nr-llm-analyze") { analyze(msg.context || {}).then(sendResponse); return true; }
  if (msg.type === "nr-llm-test") { testKey().then(sendResponse); return true; }
  if (msg.type === "nr-open-options") {
    if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
    sendResponse({ ok: true }); return true;
  }
});
