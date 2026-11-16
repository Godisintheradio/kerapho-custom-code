/* Kerapho — Label Price v1.0.0. Product detail and catalog. No checkout changes. */
(function () {
  "use strict";

  const VERSION = "1.0.0";
  const CONFIG = Object.freeze({
    enabled: true,
    discountPercent: 10,
    campaign: "BLACK FRIDAY",
    // Keep preview enabled until the matching checkout promotion is verified.
    preview: true,
    ...window.KeraphoBlackFridayConfig
  });
  window.KeraphoBlackFriday?.destroy();
  const discount = Number(CONFIG.discountPercent);
  if (!CONFIG.enabled || !Number.isFinite(discount) || discount <= 0 || discount >= 100) return;

  const money = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
  const mounted = new Map();
  let selectionSignature = "";
  let selectionReadyAt = 0;
  const normalize = value => String(value ?? "").normalize("NFC").trim();
  const fromPrice = text => /\b(?:da|a partire da)\b/i.test(text);
  const discounted = amount => Math.round(Math.round(amount * 100) * (100 - discount) / 100) / 100;

  function amount(text) {
    const values = String(text).replace(/\bm2\b/gi, "m²").match(/\d+(?:[.,]\d+)*/g);
    if (!values || values.length !== 1) return null;
    let raw = values[0];
    if (raw.includes(",")) raw = raw.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, "");
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function priceData(native) {
    const copy = native.cloneNode(true);
    copy.querySelectorAll(".original-price, del, s, .visually-hidden, .v6-visually-hidden, [hidden], [aria-hidden='true'], .kbf-display")
      .forEach(node => node.remove());
    const sale = copy.querySelector(".sale-price");
    const text = (sale || copy).textContent;
    const unitText = copy.textContent;
    let unit = "";
    if (/\bconfezion[ei]\b|\bconf\.?(?=\s|$)/i.test(unitText)) unit = " / confezione";
    else if (/m²|\bm2\b|\bmq\b/i.test(unitText)) unit = " / m²";
    return { amount: amount(text), from: fromPrice(copy.textContent), unit };
  }

  function onSale(host, native) {
    return host.classList.contains("on-sale") || native.classList.contains("on-sale") ||
      Boolean(native.querySelector(".sale-price, .original-price, del, s"));
  }

  function variants(details) {
    const values = window.Static?.SQUARESPACE_CONTEXT?.product?.variants;
    if (Array.isArray(values) && values.length) return values;
    try {
      const parsed = JSON.parse(details.querySelector(".product-variants[data-variants]")?.getAttribute("data-variants") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }

  function variantAmount(variant) {
    const data = variant.onSale === true ? variant.salePrice : variant.price;
    if (data == null) return null;
    if (data.currencyCode && data.currencyCode !== "EUR") return null;
    let value;
    if (typeof data !== "object") value = Number(data);
    else if (data.decimalValue != null) value = Number(data.decimalValue);
    else if (data.value != null && Number.isInteger(data.fractionalDigits)) value = Number(data.value) / 10 ** data.fractionalDigits;
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function render(host, anchor, type, state) {
    let entry = mounted.get(host);
    if (!entry) {
      const node = document.createElement("div");
      node.className = "kbf-display kbf-display--" + type;
      entry = { node, signature: "" };
      mounted.set(host, entry);
    }
    // Keep the extractor's unit-price line immediately after its native price.
    if (anchor.nextElementSibling !== entry.node) anchor.insertAdjacentElement("afterend", entry.node);
    const signature = JSON.stringify(state);
    if (signature === entry.signature) return;
    entry.signature = signature;
    entry.node.replaceChildren();
    const append = (className, text) => {
      const node = document.createElement("span");
      node.className = "kbf-" + className;
      node.textContent = text;
      entry.node.append(node);
    };
    append("badge", `${CONFIG.campaign} −${discount}%${state.extra ? " EXTRA" : ""}`);
    if (state.price !== null) {
      append("price", (state.from ? "Da " : "") + money.format(discounted(state.price)) + state.unit);
      if (state.mq !== null) {
        append("unit-price", (state.mqFrom ? "Da circa " : "Circa ") + money.format(discounted(state.mq)) + " / m²");
      }
    }
    if (state.message) append("message", state.message);
    append("note", CONFIG.preview
      ? "Simulazione: nessuno sconto applicato al pagamento."
      : state.extra ? "Con ulteriore sconto automatico al checkout" : "Con sconto automatico al checkout");
  }

  function detailState(details, native) {
    const selects = [...details.querySelectorAll(".product-variants select[data-variant-option-name]")];
    const values = variants(details);
    const allSale = values.length > 0 && values.every(value => value.onSale === true);
    const signature = JSON.stringify([location.pathname, selects.map(select => [select.getAttribute("data-variant-option-name"), select.value])]);
    if (signature !== selectionSignature) {
      selectionSignature = signature;
      selectionReadyAt = Date.now() + 800;
    }
    const state = { extra: allSale, price: null, mq: null, unit: "", from: false, mqFrom: false, message: "" };
    if (selects.some(select => !select.value)) {
      state.message = "Seleziona tutte le opzioni per vedere il prezzo promozionale.";
      return state;
    }
    const matching = values.filter(value => selects.every(select =>
      normalize(value.attributes?.[select.getAttribute("data-variant-option-name")]) === normalize(select.value)));
    const variant = matching.length === 1 ? matching[0] : null;
    state.extra = variant ? variant.onSale === true : allSale || (!values.length && onSale(details, native));
    if (Date.now() < selectionReadyAt) {
      state.message = "Aggiornamento prezzi…";
      return state;
    }
    if (!variant && (selects.length || values.length > 1)) {
      state.message = "Prezzo della variante non verificabile.";
      return state;
    }
    const current = priceData(native);
    const expected = variant ? variantAmount(variant) : current.amount;
    if (current.from || current.amount === null || expected === null || Math.round(expected * 100) !== Math.round(current.amount * 100)) {
      state.message = "Prezzo esatto non ancora disponibile.";
      return state;
    }
    state.price = current.amount;
    state.unit = current.unit;
    const unit = details.querySelector(".ag-product-unit-price");
    if (unit && !unit.hidden && unit.getClientRects().length && current.unit !== " / m²" && !fromPrice(unit.textContent)) {
      state.mq = amount(unit.textContent);
    }
    return state;
  }

  function refresh() {
    const active = new Set();
    const details = [...document.querySelectorAll(".ProductItem-details")]
      .find(node => node.getClientRects().length && node.querySelector(".product-price"));
    if (details) {
      const native = details.querySelector(".product-price");
      const unit = details.querySelector(".ag-product-unit-price");
      const anchor = unit && !unit.hidden && unit.getClientRects().length ? unit : native;
      active.add(details);
      render(details, anchor, "detail", detailState(details, native));
    }
    document.querySelectorAll(".ProductList-item").forEach(card => {
      const native = card.querySelector(".product-price, .ProductList-item-price");
      if (!native) return;
      const current = priceData(native);
      const unit = card.querySelector(".ag-vengine-card-price-mq");
      const info = unit?.closest(".ag-vengine-card-info");
      // V Card can arrive asynchronously; never move or rewrite it.
      const anchor = info || native;
      active.add(card);
      render(card, anchor, "card", {
        extra: onSale(card, native), price: current.amount, from: current.from,
        unit: current.unit, mq: unit && current.unit !== " / m²" ? amount(unit.textContent) : null,
        // Without structured per-card variants, keep both minima independent.
        mqFrom: true, message: ""
      });
    });
    for (const [host, entry] of mounted) {
      if (!active.has(host)) {
        entry.node.remove();
        mounted.delete(host);
      }
    }
  }

  // A bounded polling rate avoids feedback loops with the extractor's observer.
  // No native nodes, table cells, prices or variant controls are changed.
  const timer = setInterval(refresh, 600);
  window.KeraphoBlackFriday = {
    version: VERSION,
    refresh,
    destroy() {
      clearInterval(timer);
      mounted.forEach(entry => entry.node.remove());
      mounted.clear();
      delete window.KeraphoBlackFriday;
    }
  };
  refresh();
})();
