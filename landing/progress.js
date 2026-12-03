/* Planeta Fitness — registro de peso, series y repeticiones por ejercicio */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const DATA_EL = $("#pf-data");
  if (!DATA_EL) return;
  const EX = JSON.parse(DATA_EL.textContent).exercises || {};
  const KEY = "pf-ibague-progreso-v1";
  const KG_LB = 2.20462;
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const FEEL = { facil: "Fácil", justo: "Justo", duro: "Duro" };
  let current = null;
  let unit = "lb";
  let feel = "justo";

  const pad = (n) => String(n).padStart(2, "0");
  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const fmtDate = (k) => { const [, m, d] = k.split("-").map(Number); return `${d} ${MESES[m - 1]}`; };
  const fmtW = (w) => String(Math.round(Number(w) * 10) / 10);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function load() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY));
      if (o && typeof o === "object" && o.ex) return o;
    } catch (e) {}
    return { v: 1, unit: "lb", ex: {} };
  }
  function save(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  }
  const entries = (db, id) => (db.ex[id] || []).slice().sort((a, b) => a.d.localeCompare(b.d));
  const toUnit = (w, from, to) => (from === to ? w : from === "kg" ? w * KG_LB : w / KG_LB);
  const half = (x) => Math.round(x * 2) / 2;
  /* salto: ~5 %, redondeado a 2,5 y nunca menos de 2,5 (25 lb -> 27,5 lb) */
  const step = (w) => Math.max(2.5, Math.round((w * 0.05) / 2.5) * 2.5);

  function suggestion(exid, e) {
    if (!e) return null;
    const t = (EX[exid] && EX[exid].target) || null;
    const w = Number(e.w) || 0;
    const u = e.u;
    const metS = t ? e.s >= t.s : e.s >= 3;
    const metR = t ? e.r >= t.r : true;
    const met = metS && metR && (t ? true : e.f === "facil");
    if (e.f === "duro") {
      if (w <= 0) return { kind: "down", text: "Bájale un poco: baja la dificultad o las reps." };
      const dn = Math.max(0, half(w - step(w)));
      return { kind: "down", text: `Bájale un poco: prueba ${fmtW(dn)} ${u}.` };
    }
    if (met) {
      if (w <= 0) return { kind: "up", text: "¡Lo lograste! Sube las reps o suma un poco de peso." };
      return { kind: "up", text: `Súbele: prueba ${fmtW(w + step(w))} ${u}.` };
    }
    if (t) return { kind: "keep", text: `Mantén el peso (${fmtW(w)} ${u}) hasta completar ${t.s}×${t.r}.` };
    return { kind: "keep", text: `Mantén el peso (${fmtW(w)} ${u}) y busca una repetición más.` };
  }

  function spark(vals, wpx, hpx) {
    if (!vals.length) return "";
    const pad2 = 6;
    const min = Math.min(...vals), max = Math.max(...vals);
    const rng = max - min || 1;
    const X = (i) => (vals.length === 1 ? wpx / 2 : pad2 + (i * (wpx - pad2 * 2)) / (vals.length - 1));
    const Y = (v) => hpx - pad2 - ((v - min) / rng) * (hpx - pad2 * 2) * (max === min ? 0 : 1) - (max === min ? (hpx - pad2 * 2) / 2 : 0);
    const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
    const dots = vals.map((v, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${i === vals.length - 1 ? 4 : 2.6}" class="${i === vals.length - 1 ? "last" : ""}"/>`).join("");
    const line = vals.length > 1 ? `<polyline points="${pts.join(" ")}" fill="none"/>` : "";
    return `<svg viewBox="0 0 ${wpx} ${hpx}" role="img" aria-label="Evolución del peso">${line}${dots}</svg>`;
  }

  /* ---------- formulario en el modal ---------- */
  function setUnit(u, convert) {
    const input = $("#prog-peso");
    if (convert && input && input.value !== "" && u !== unit) {
      input.value = String(half(toUnit(Number(input.value), unit, u)));
    }
    unit = u;
    $$("#prog-unit [data-unit]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.unit === u ? "true" : "false"));
  }
  function setFeel(f) {
    feel = f;
    $$("#prog-feel [data-feel]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.feel === f ? "true" : "false"));
  }

  function renderModal(exid) {
    const db = load();
    const list = entries(db, exid);
    const t = (EX[exid] && EX[exid].target) || null;
    const tk = todayKey();
    const latest = list[list.length - 1] || null;
    const prev = list.filter((e) => e.d < tk).pop() || null;
    const lastEl = $("#prog-last");
    const one = (e) => `${fmtW(e.w)} ${e.u} · ${e.s} series · ${e.r} reps`;
    if (lastEl) {
      lastEl.textContent = prev
        ? `La vez pasada: ${one(prev)}`
        : latest ? `Hoy: ${one(latest)}` : "Aún sin registros. Anota tu primer peso.";
    }
    setUnit((latest && latest.u) || db.unit || "lb", false);
    setFeel(latest && latest.d === tk ? latest.f : "justo");
    $("#prog-peso").value = latest ? String(latest.w) : "";
    $("#prog-series").value = latest ? latest.s : t ? t.s : "";
    $("#prog-reps").value = latest ? latest.r : t ? t.r : "";
    $("#prog-nota").value = latest && latest.d === tk ? latest.n || "" : "";
    renderSug(exid);
    renderHist(exid);
  }

  function renderSug(exid) {
    const list = entries(load(), exid);
    const sug = suggestion(exid, list[list.length - 1]);
    const el = $("#prog-sug");
    if (!el) return;
    el.className = "prog-sug" + (sug ? " is-" + sug.kind : "");
    el.textContent = sug ? sug.text : "Anota hoy tu peso y te digo cuándo subirle.";
  }

  function renderHist(exid) {
    const list = entries(load(), exid);
    const chart = $("#prog-chart");
    const ul = $("#prog-hist");
    const u = list.length ? list[list.length - 1].u : unit;
    const vals = list.slice(-8).map((e) => toUnit(Number(e.w) || 0, e.u, u));
    if (chart) {
      chart.innerHTML = list.length >= 2
        ? `<div class="chart-box">${spark(vals, 300, 90)}<div class="chart-ends"><span>${fmtW(vals[0])} ${u}</span><span>${fmtW(vals[vals.length - 1])} ${u}</span></div></div>`
        : "";
    }
    if (ul) {
      ul.innerHTML = list.slice(-5).reverse().map((e) =>
        `<li><b>${fmtDate(e.d)}</b><span>${fmtW(e.w)} ${e.u} · ${e.s}×${e.r}</span><em class="f-${e.f}">${FEEL[e.f] || ""}</em>${e.n ? `<small>${esc(e.n)}</small>` : ""}</li>`
      ).join("");
    }
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (!current) return;
    const w = parseFloat(String($("#prog-peso").value).replace(",", "."));
    const s = parseInt($("#prog-series").value, 10);
    const r = parseInt($("#prog-reps").value, 10);
    if (!(w >= 0) || !(s > 0) || !(r > 0)) {
      const sug = $("#prog-sug");
      sug.className = "prog-sug is-err";
      sug.textContent = "Escribe peso, series y reps.";
      return;
    }
    const db = load();
    db.unit = unit;
    const tk = todayKey();
    const rest = (db.ex[current] || []).filter((e) => e.d !== tk);
    rest.push({ d: tk, w: Math.round(w * 10) / 10, u: unit, s, r, f: feel, n: ($("#prog-nota").value || "").trim().slice(0, 80), t: Date.now() });
    db.ex[current] = rest.sort((a, b) => a.d.localeCompare(b.d)).slice(-200);
    save(db);
    const toast = $("#toast");
    if (toast) { toast.textContent = "Guardado"; toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 1800); }
    renderModal(current);
    renderSummary();
    document.dispatchEvent(new CustomEvent("pf:progreso"));
  }

  /* ---------- resumen "Mi progreso" ---------- */
  function renderSummary() {
    const host = $("#progress-list");
    const stats = $("#pg-stats");
    if (!host) return;
    const db = load();
    const ids = Object.keys(db.ex).filter((id) => EX[id] && db.ex[id].length);
    if (!ids.length) {
      if (stats) stats.innerHTML = "";
      host.innerHTML = `<div class="pg-empty"><svg class="i i-xl" aria-hidden="true"><use href="#i-trend"/></svg><p>Aún no hay registros</p><a class="btn btn-gold" href="#rutina">Ir a la rutina</a></div>`;
      return;
    }
    const rows = ids.map((id) => {
      const list = entries(db, id);
      const last = list[list.length - 1];
      const first = list[0];
      const delta = list.length > 1 ? toUnit(Number(last.w), last.u, last.u) - toUnit(Number(first.w), first.u, last.u) : 0;
      return { id, list, last, delta };
    }).sort((a, b) => b.last.d.localeCompare(a.last.d) || b.last.t - a.last.t);
    const total = rows.reduce((n, r) => n + r.list.length, 0);
    const ups = rows.filter((r) => r.delta > 0).length;
    if (stats) {
      stats.innerHTML =
        `<div><b>${rows.length}</b><span>Ejercicios</span></div>` +
        `<div><b>${total}</b><span>Registros</span></div>` +
        `<div><b>${ups}</b><span>Subiste</span></div>`;
    }
    host.innerHTML = rows.map((r) => {
      const vals = r.list.slice(-8).map((e) => toUnit(Number(e.w) || 0, e.u, r.last.u));
      const d = Math.round(r.delta * 10) / 10;
      const chip = r.list.length < 2 ? `<span class="pg-chip">Nuevo</span>` : d > 0 ? `<span class="pg-chip up">+${fmtW(d)} ${r.last.u}</span>` : d < 0 ? `<span class="pg-chip down">${fmtW(d)} ${r.last.u}</span>` : `<span class="pg-chip">Igual</span>`;
      const sug = suggestion(r.id, r.last);
      return `<button type="button" class="pg-card" data-open-ex="${r.id}">
        <span class="pg-name">${esc(EX[r.id].nombre)}</span>
        <span class="pg-big"><b>${fmtW(r.last.w)}</b> ${r.last.u}</span>
        <span class="pg-sub">${r.last.s}×${r.last.r} · ${fmtDate(r.last.d)}</span>
        <span class="pg-spark">${spark(vals, 160, 44)}</span>
        ${chip}
        ${sug ? `<span class="pg-sug is-${sug.kind}">${esc(sug.text)}</span>` : ""}
      </button>`;
    }).join("");
  }

  document.addEventListener("pf:modal", (e) => {
    current = e.detail.exid;
    renderModal(current);
  });
  $("#prog-form")?.addEventListener("submit", onSubmit);
  $$("#prog-unit [data-unit]").forEach((b) => b.addEventListener("click", () => setUnit(b.dataset.unit, true)));
  $$("#prog-feel [data-feel]").forEach((b) => b.addEventListener("click", () => setFeel(b.dataset.feel)));
  renderSummary();
  window.PFProgreso = { load, suggestion, step, renderSummary };
})();
