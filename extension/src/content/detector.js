/*
 * detector.js — detectează generic, pe orice site, butoanele de tip
 * „Adaugă în coș" și „Finalizează comanda / Proceed to checkout", citește prețul
 * de pe pagină și declanșează pop-up-ul de estimare, respectiv quiz-ul.
 *
 * Comportament „speed bump": interceptează click-ul, arată UI-ul, iar dacă
 * utilizatorul alege să continue, re-declanșează acțiunea originală.
 */
(function () {
  "use strict";
  var NoRegrets = window.NoRegrets || {};
  if (!NoRegrets.ui || !NoRegrets.scoring) return; // dependențele nu s-au încărcat

  var settings = NoRegrets.storage.defaults();
  NoRegrets.storage.get().then(function (s) { settings = s; });
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function () {
      NoRegrets.storage.get().then(function (s) { settings = s; });
    });
  }

  // ── Tipare de detecție (RO + EN) ──────────────────────────────────────────
  var CHECKOUT_RE = /(finaliz[ae]z[ăa]?\s*comand|continu[ăa]?\s*(spre\s*)?(plat|cump|checkout)|mergi\s*la\s*plat|spre\s*plat|proceed\s*to\s*(checkout|pay|buy)|place\s*order|plaseaz[ăa]\s*comand|trimite\s*comand|cump[ăa]r[ăa]\s*acum|buy\s*now|comand[ăa]\s*acum|go\s*to\s*checkout)/i;
  var CART_RE = /(adaug[ăa]?\s*(in|în)?\s*co[șs]|(in|în)\s*co[șs]|pune\s*(in|în)?\s*co[șs]|add\s*to\s*(cart|bag|basket|trolley)|add[\s_-]?to[\s_-]?cart|addtocart|in[\s_-]?the[\s_-]?bag)/i;
  var CHECKOUT_ATTR = /(checkout|place[\s_-]?order|proceed|finalizeaz|comanda)/i;
  var CART_ATTR = /(add[\s_-]?to[\s_-]?cart|addtocart|add[\s_-]?to[\s_-]?bag|btn[\s_-]?cart|js[\s_-]?add[\s_-]?cart|adauga[\s_-]?cos)/i;

  var CATEGORY_KEYWORDS = {
    electronice: /telefon|smartphone|laptop|notebook|\btv\b|televizor|c[ăa][șs]ti|gadget|monitor|tablet|consol|camer[ăa]|smart|electronic|boxe|headphone|earbud|ssd|gpu|placa/i,
    haine: /hain[ae]|tricou|rochie|pantof|[îi]nc[ăa]l[țt]|geac[ăa]|bluz[ăa]|jachet|fashion|[îi]mbr[ăa]c|sneaker|adida[șs]i|pulover|blug|c[ăa]ma[șs]/i,
    hobby: /hobby|\bjoc\b|jocuri|\bgame\b|gaming|chitar|sport|bicicl|camping|pescuit|puzzle|lego|drone|schi/i,
    casa: /mobil[ăa]|canapea|\bmas[ăa]\b|scaun|\bpat\b|decor|buc[ăa]t[ăa]r|mobilier|covor|saltea|dulap|lamp[ăa]/i,
    carti_media: /\bcarte\b|c[ăa]r[țt]i|\bbook\b|revist|\bfilm\b|muzic|vinyl|\bcd\b|\bdvd\b|abonament/i,
    mancare_lux: /m[âa]ncare|\bfood\b|restaurant|ciocolat|\bvin\b|cafea|snack|desert|prajitur|delicat/i
  };

  // ── Utilitare ─────────────────────────────────────────────────────────────
  function elementText(node) {
    if (!node) return "";
    var bits = [
      node.innerText || node.textContent || "",
      node.getAttribute && (node.getAttribute("aria-label") || ""),
      node.getAttribute && (node.getAttribute("title") || ""),
      node.value || "",
      node.name || "", node.id || "",
      (node.className && node.className.baseVal) || (typeof node.className === "string" ? node.className : ""),
      node.getAttribute && (node.getAttribute("data-action") || "")
    ];
    return bits.join(" ").toLowerCase().replace(/\s+/g, " ").slice(0, 200);
  }
  function isClickable(node) {
    if (!node || !node.tagName) return false;
    var tag = node.tagName.toLowerCase();
    if (tag === "button" || tag === "a") return true;
    if (tag === "input" && /^(submit|button)$/i.test(node.type || "")) return true;
    var role = node.getAttribute && node.getAttribute("role");
    if (role === "button" || role === "link") return true;
    return false;
  }
  // Urcă în arbore până găsește un element acționabil care se potrivește unui tipar.
  function findActionable(target) {
    var node = target, depth = 0;
    while (node && node !== document && depth < 6) {
      if (isClickable(node)) {
        var kind = classifyButton(node);
        if (kind) return { node: node, kind: kind };
      }
      node = node.parentElement; depth++;
    }
    return null;
  }
  function classifyButton(node) {
    var t = elementText(node);
    if (CHECKOUT_RE.test(t) || CHECKOUT_ATTR.test(t)) {
      // exclude link-uri generice „checkout" din meniu fără context — acceptăm oricum;
      // false-pozitivii sunt rari și utilizatorul poate închide.
      return "checkout";
    }
    if (CART_RE.test(t) || CART_ATTR.test(t)) return "cart";
    return null;
  }

  // ── Parsarea prețului ───────────────────────────────────────────────────
  function parseAmount(text) {
    if (!text) return null;
    var clean = String(text).replace(/ /g, " ");
    var m = clean.match(/\d[\d .,]*\d|\d/);
    if (!m) return null;
    var s = m[0].replace(/\s/g, "");
    var hasComma = s.indexOf(",") >= 0, hasDot = s.indexOf(".") >= 0;
    if (hasComma && hasDot) {
      if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (hasComma) {
      var pc = s.split(",");
      s = (pc.length === 2 && pc[1].length <= 2) ? pc[0] + "." + pc[1] : s.replace(/,/g, "");
    } else if (hasDot) {
      var pd = s.split(".");
      if (!(pd.length === 2 && pd[1].length <= 2)) s = s.replace(/\./g, "");
    }
    var v = parseFloat(s);
    return (isNaN(v) || v <= 0) ? null : v;
  }
  function isVisible(node) {
    if (!node || !node.getBoundingClientRect) return false;
    var r = node.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    var st = window.getComputedStyle(node);
    return st && st.display !== "none" && st.visibility !== "hidden";
  }
  var PRICE_SEL = '[itemprop="price"],meta[itemprop="price"],[data-price],[data-product-price],' +
    '[class*="price" i],[class*="pret" i],[class*="amount" i],[id*="price" i]';
  function findPriceIn(scope) {
    if (!scope || !scope.querySelectorAll) return null;
    // 1. date structurate
    var meta = scope.querySelector('meta[itemprop="price"], [itemprop="price"][content]');
    if (meta) { var v = parseAmount(meta.getAttribute("content")); if (v) return v; }
    // 2. elemente cu „price/pret" în clasă/atribute, vizibile
    var nodes = scope.querySelectorAll(PRICE_SEL);
    for (var i = 0; i < nodes.length && i < 60; i++) {
      var n = nodes[i];
      if (!isVisible(n)) continue;
      var cand = n.getAttribute("content") || n.getAttribute("data-price") || n.innerText || n.textContent;
      var p = parseAmount(cand);
      if (p) return p;
    }
    return null;
  }
  function scrapePrice(fromNode) {
    var container = fromNode;
    for (var i = 0; i < 5 && container; i++) {
      container = container.parentElement;
      if (container) { var p = findPriceIn(container); if (p) return p; }
    }
    return findPriceIn(document) || 0;
  }
  function scrapeTotal() {
    // La checkout: caută un element cu „total" + preț.
    var labels = document.querySelectorAll('[class*="total" i],[id*="total" i],[class*="grand" i]');
    for (var i = 0; i < labels.length && i < 60; i++) {
      var n = labels[i];
      if (!isVisible(n)) continue;
      var p = parseAmount(n.innerText || n.textContent);
      if (p) return p;
    }
    return findPriceIn(document) || 0;
  }

  // ── Ghicirea categoriei ───────────────────────────────────────────────────
  function guessCategory() {
    var hay = (document.title + " " + location.href + " " + breadcrumbText()).toLowerCase();
    var keys = Object.keys(CATEGORY_KEYWORDS);
    for (var i = 0; i < keys.length; i++) {
      if (CATEGORY_KEYWORDS[keys[i]].test(hay)) return keys[i];
    }
    return settings.lastCategory || "altele";
  }
  function breadcrumbText() {
    var bc = document.querySelector('[class*="breadcrumb" i],[aria-label*="breadcrumb" i],nav[class*="crumb" i]');
    return bc ? (bc.innerText || bc.textContent || "").slice(0, 200) : "";
  }

  // ── Anti-dublură ──────────────────────────────────────────────────────────
  var bypass = new WeakSet();
  var last = { node: null, time: 0 };
  function overlayOpen() {
    var host = document.getElementById("noregrets-host");
    return host && host.shadowRoot && host.shadowRoot.querySelector(".nr-layer.nr-open");
  }

  function proceed(node) {
    bypass.add(node);
    setTimeout(function () {
      try {
        node.click();
        var href = node.getAttribute && node.getAttribute("href");
        if (href && href !== "#" && node.tagName.toLowerCase() === "a") {
          // dacă click-ul nu a navigat (SPA), forțăm navigarea
        }
      } catch (e) { /* noop */ }
    }, 0);
  }

  // ── Handler principal ──────────────────────────────────────────────────────
  function onClick(e) {
    if (!settings.enabled) return;
    var hit = findActionable(e.target);
    if (!hit) return;
    var node = hit.node, kind = hit.kind;

    if (bypass.has(node)) { bypass.delete(node); return; } // lasă acțiunea să treacă

    if (kind === "checkout" && !settings.showQuizOnCheckout) return;
    if (kind === "cart" && !settings.showEstimateOnAddToCart) return;

    if (overlayOpen()) return;
    var now = Date.now();
    if (last.node === node && now - last.time < 1200) return;
    last = { node: node, time: now };

    // Interceptăm: oprim acțiunea, arătăm UI-ul, apoi (opțional) continuăm.
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();

    var category = guessCategory();
    if (kind === "checkout") {
      NoRegrets.ui.showQuiz({
        price: scrapeTotal(),
        category: category,
        proceedLabel: "Continui spre plată",
        onProceed: function () { proceed(node); }
      });
    } else {
      NoRegrets.ui.showEstimateModal({
        price: scrapePrice(node),
        category: category,
        proceedLabel: "Adaugă oricum",
        onProceed: function () { proceed(node); }
      });
    }
  }

  document.addEventListener("click", onClick, true);
})();
