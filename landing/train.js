/* Planeta Fitness — modal, series, cronómetro, música y saludo */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const DATA_EL = $("#pf-data");
  if (!DATA_EL) return;
  const DATA = JSON.parse(DATA_EL.textContent);
  const EX = DATA.exercises || {};
  const ROUTINE_KEY = "pf-ibague-rutina-v1";
  function currentRoutine(){
    const fromBody = document.body.dataset.rutina;
    if(fromBody === "hombre" || fromBody === "mujer") return fromBody;
    try {
      const saved = localStorage.getItem(ROUTINE_KEY);
      if(saved === "hombre" || saved === "mujer") return saved;
    } catch(e) {}
    return "mujer";
  }
  function currentDays(){
    const routines = DATA.routines || {};
    const picked = routines[currentRoutine()];
    return picked && picked.length ? picked : (DATA.days || []);
  }
  const MACH = DATA.machines || {};
  const PERFIL_KEY = "pf-ibague-perfil-v1";
  const SETS_KEY = "pf-ibague-series-v1";
  const MUSIC_DB = "pf-ibague-music-v1";
  const AUDIUS_APP = "PlanetaFitnessIbague";

  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => new Date();
  const isWeekday = (d) => d.getDay() >= 1 && d.getDay() <= 5;
  /* Sábado opcional (si la rutina lo trae): se puede cerrar el día, pero no es obligatorio. */
  const isEntreno = (d) => isWeekday(d) || (d.getDay() === 6 && currentDays().some((x) => x.id === "sabado"));

  function toast(msg) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._id);
    toast._id = setTimeout(() => t.classList.remove("show"), 2800);
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* ---------- perfil y frase del día ---------- */
  function loadPerfil() {
    try { return JSON.parse(localStorage.getItem(PERFIL_KEY)) || {}; }
    catch { return {}; }
  }
  function savePerfil(p) {
    localStorage.setItem(PERFIL_KEY, JSON.stringify(p));
    if (window.PFCloud && window.PFCloud.enabled) {
      window.PFCloud.syncProfile().catch(() => {});
    }
  }
  window.PFPerfil = {
    get() { return loadPerfil(); },
    set(partial) { const p = { ...loadPerfil(), ...partial }; savePerfil(p); return p; }
  };

  function sanitizeNombre(raw) {
    return String(raw || "")
      .replace(/[^\p{L}\p{M}\s'-]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24);
  }

  function dayMeta(d) {
    const map = { 1: "lunes", 2: "martes", 3: "miercoles", 4: "jueves", 5: "viernes", 6: "sabado" };
    const id = map[d.getDay()];
    return currentDays().find((x) => x.id === id) || null;
  }

  function pickPhrase(perfil, d, streak) {
    const style = perfil.style || "intenso";
    const nombre = perfil.nombre || "campeón";
    const meta = dayMeta(d);
    const foco = meta ? meta.foco.toLowerCase() : "";
    if (!isEntreno(d) && window.PF_PHRASES_WEEKEND && window.PF_PHRASES_WEEKEND[style]) {
      return fillPhrase(window.PF_PHRASES_WEEKEND[style], { nombre, foco, racha: String(streak || 0) });
    }
    const bank = (window.PF_PHRASES || []).filter((p) => p.style === style);
    const available = bank.filter((p) => {
      if (p.minStreak && (streak || 0) < p.minStreak) return false;
      if (p.needDay && !foco) return false;
      return true;
    });
    const pool = available.length ? available : bank;
    if (!pool.length) return `${nombre}, hoy es un buen día para entrenar.`;
    const idx = hashStr(`${iso(d)}|${style}|${nombre.toLowerCase()}`) % pool.length;
    return fillPhrase(pool[idx].text, { nombre, foco, racha: String(streak || 0) });
  }

  function fillPhrase(tpl, vars) {
    return tpl.replace(/\{(nombre|foco|racha)\}/g, (_, k) => vars[k] ?? "");
  }

  function currentStreakForPhrase() {
    if (window.PFRacha && window.PFRacha.snapshot) return window.PFRacha.snapshot().streak || 0;
    return 0;
  }

  function renderSaludo(animate) {
    const perfil = loadPerfil();
    const el = $("#saludo-frase");
    const card = $("#saludo-card");
    const kicker = $("#saludo-kicker");
    if (!el) return;
    const d = today();
    const phrase = pickPhrase(perfil, d, currentStreakForPhrase());
    el.textContent = phrase;
    if (kicker) {
      kicker.textContent = perfil.nombre
        ? (isEntreno(d) ? `Hola, ${perfil.nombre}` : `Hola, ${perfil.nombre} · descanso`)
        : "Tu frase del día";
    }
    $$("[data-style]").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.style === (perfil.style || "intenso") ? "true" : "false");
    });
    if (animate && card) {
      card.classList.remove("in");
      void card.offsetWidth;
      card.classList.add("in");
    } else {
      card?.classList.add("in");
    }
  }

  function openNameGate(force) {
    const perfil = loadPerfil();
    const gate = $("#name-gate");
    if (!gate) return;
    if (!force && perfil.nombre) return;
    $("#gate-nombre").value = perfil.nombre || "";
    const st = perfil.style || "intenso";
    $$("#name-gate [data-gate-style]").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.gateStyle === st ? "true" : "false");
    });
    gate.classList.add("open");
    gate.setAttribute("aria-hidden", "false");
    setTimeout(() => $("#gate-nombre")?.focus(), 120);
  }

  function closeNameGate() {
    const gate = $("#name-gate");
    gate?.classList.remove("open");
    gate?.setAttribute("aria-hidden", "true");
  }

  function commitNombre(fromGate) {
    const input = fromGate ? $("#gate-nombre") : $("#edit-nombre-input");
    const nombre = sanitizeNombre(input?.value);
    if (!nombre) {
      toast("Escribe solo tu nombre.");
      input?.focus();
      return false;
    }
    const styleBtn = fromGate
      ? $("#name-gate [data-gate-style][aria-pressed='true']")
      : $("[data-style][aria-pressed='true']");
    const style = (fromGate ? styleBtn?.dataset.gateStyle : styleBtn?.dataset.style) || loadPerfil().style || "intenso";
    window.PFPerfil.set({ nombre, style });
    closeNameGate();
    $("#edit-nombre-pop")?.classList.remove("open");
    renderSaludo(true);
    toast(`Listo, ${nombre}.`);
    return true;
  }

  document.addEventListener("click", (e) => {
    const gs = e.target.closest("[data-gate-style]");
    if (gs) {
      $$("#name-gate [data-gate-style]").forEach((b) => b.setAttribute("aria-pressed", b === gs ? "true" : "false"));
    }
    const st = e.target.closest("[data-style]");
    if (st && st.dataset.style) {
      window.PFPerfil.set({ style: st.dataset.style });
      renderSaludo(true);
    }
  });
  $("#gate-entrar")?.addEventListener("click", () => commitNombre(true));
  $("#gate-form")?.addEventListener("submit", (e) => { e.preventDefault(); commitNombre(true); });
  $("#gate-skip")?.addEventListener("click", () => {
    const styleBtn = $("#name-gate [data-gate-style][aria-pressed='true']");
    window.PFPerfil.set({ style: styleBtn?.dataset.gateStyle || "intenso" });
    closeNameGate();
    renderSaludo(true);
  });
  $("#edit-nombre")?.addEventListener("click", () => openNameGate(true));

  /* ---------- progreso de series ---------- */
  function loadSets() {
    try { return JSON.parse(localStorage.getItem(SETS_KEY)) || {}; }
    catch { return {}; }
  }
  function saveSets(s) { localStorage.setItem(SETS_KEY, JSON.stringify(s)); }

  function todaySets() {
    const all = loadSets();
    const k = iso(today());
    if (!all[k]) all[k] = {};
    return { all, k, map: all[k] };
  }

  function doneCount(exid) {
    const { map } = todaySets();
    return Number(map[exid] || 0);
  }

  function totalSeries(exid) {
    return (EX[exid] && EX[exid].series) || 4;
  }

  function setDone(exid, n) {
    const { all, k, map } = todaySets();
    map[exid] = Math.max(0, Math.min(totalSeries(exid), n));
    all[k] = map;
    /* acumulado de series para un futuro ranking */
    all.totalSets = (all.totalSets || 0) + 1;
    saveSets(all);
    if (window.PFRacha && window.PFRacha.setSetsTotal) window.PFRacha.setSetsTotal(all.totalSets);
    renderSetRow(exid);
    updateGuidedBar();
  }

  function renderSetRow(exid) {
    const row = document.querySelector(`[data-sets='${exid}']`);
    if (!row) return;
    const total = totalSeries(exid);
    const done = doneCount(exid);
    const warm = (EX[exid] && EX[exid].warmup) || 0;
    let dots = "";
    for (let i = 0; i < total; i++) {
      const cls = i < done ? "on" : "";
      const label = i < warm ? "Aprox." : `Serie ${i - warm + 1}`;
      dots += `<span class="set-dot ${cls}" title="${label}"></span>`;
    }
    row.innerHTML = `<span class="set-label">${done} / ${total}</span><span class="set-dots">${dots}</span>`;
    $$(`article.ex[data-ex='${exid}']`).forEach((card) => card.classList.toggle("ex-done", done >= total));
    const btn = document.querySelector(`[data-fin-serie='${exid}']`);
    if (btn) btn.disabled = done >= total;
  }

  function renderAllSets() {
    Object.keys(EX).forEach(renderSetRow);
    updateGuidedBar();
  }

  function dayExerciseIds() {
    const meta = dayMeta(today());
    return meta ? meta.items.slice() : [];
  }

  function nextIncomplete(fromId) {
    const ids = dayExerciseIds();
    if (!ids.length) return null;
    const start = fromId ? ids.indexOf(fromId) : -1;
    for (let i = start + 1; i < ids.length; i++) {
      if (doneCount(ids[i]) < totalSeries(ids[i])) return ids[i];
    }
    return null;
  }

  function firstIncomplete() {
    const ids = dayExerciseIds();
    return ids.find((id) => doneCount(id) < totalSeries(id)) || null;
  }

  function dayComplete() {
    const ids = dayExerciseIds();
    return ids.length > 0 && ids.every((id) => doneCount(id) >= totalSeries(id));
  }

  function updateGuidedBar() {
    const ids = dayExerciseIds();
    const prog = $("#train-progress");
    const close = $("#close-day");
    if (!ids.length) {
      if (prog) prog.textContent = "Hoy es día de descanso. La racha no se rompe.";
      return;
    }
    const done = ids.filter((id) => doneCount(id) >= totalSeries(id)).length;
    if (prog) prog.textContent = `${done} de ${ids.length} ejercicios · ${dayMeta(today()).foco}`;
    if (close) close.disabled = false;
    $("#start-guided")?.classList.toggle("hidden", dayComplete());
  }

  function finishSet(exid, { fromModal } = {}) {
    if (!EX[exid]) return;
    const total = totalSeries(exid);
    const done = doneCount(exid);
    if (done >= total) {
      toast("Ya completaste las series de este ejercicio.");
      return;
    }
    const next = done + 1;
    setDone(exid, next);
    const rest = EX[exid].descanso || 60;
    startRest(rest, { auto: true, exid });
    const name = EX[exid].nombre;
    if (next >= total) {
      const nxt = nextIncomplete(exid);
      if (nxt) {
        toast(`Completaste ${name}. Descanso y sigue ${EX[nxt].nombre}.`);
        pendingNext = nxt;
      } else if (dayComplete()) {
        toast("Cerraste todos los ejercicios del día.");
        pendingNext = null;
        offerCloseDay();
      }
    } else {
      const warm = EX[exid].warmup || 0;
      const label = done < warm ? "Aproximación lista" : `Serie ${next - warm} de ${total - warm}`;
      toast(`${label}. Descanso de ${rest} s.`);
      pendingNext = null;
    }
    if (fromModal) syncModalSets(exid);
  }

  let pendingNext = null;

  function offerCloseDay() {
    const box = $("#day-done");
    if (box) {
      box.classList.add("open");
      box.setAttribute("aria-hidden", "false");
    } else {
      closeDay(true);
    }
  }

  function closeDay(confirmAuto) {
    $("#day-done")?.classList.remove("open");
    if (!isEntreno(today())) {
      toast("Hoy es descanso: la racha no se toca.");
      return;
    }
    if (window.PFRacha && window.PFRacha.markTodayIfNeeded) {
      const marked = window.PFRacha.markTodayIfNeeded();
      toast(marked ? "Día cerrado. Tu racha suma." : "Este día ya estaba en tu racha.");
    } else {
      $("#mark-today")?.click();
    }
  }

  /* ---------- modal de ejercicio ---------- */
  let lastFocus = null;
  let currentEx = null;

  function fmtDur(s) {
    s = Number(s) || 0;
    return `${Math.floor(s / 60)}:${pad(s % 60)}`;
  }

  function openModal(exid) {
    const ex = EX[exid];
    const modal = $("#ex-modal");
    if (!ex || !modal) return;
    lastFocus = document.activeElement;
    currentEx = exid;
    const v = ex.video || {};
    const matchLabel = v.match === "tipo" ? "Mismo tipo de máquina" : "Aproximado";
    const matchCls = v.match === "tipo" ? "ok" : "approx";
    $("#modal-kicker").textContent = ex.maq ? `${ex.maq} · ${ex.maqNombre}` : ex.maqNombre;
    $("#modal-title").textContent = ex.nombre;
    $("#modal-task").textContent = ex.tarea;
    const photo = $("#modal-photo");
    photo.src = ex.full || ex.foto;
    photo.alt = ex.maq ? `${ex.maqNombre} en Planeta Fitness Ibagué` : `${ex.nombre}: imagen de referencia del movimiento`;
    const host = $("#modal-video");
    host.innerHTML = "";
    if (v.id) {
      host.innerHTML = `
        <button type="button" class="yt-lazy" data-yt="${v.id}" aria-label="Reproducir video de técnica">
          <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" width="480" height="360">
          <span class="yt-play" aria-hidden="true"></span>
        </button>
        <p class="yt-meta"><span class="chip-match ${matchCls}">${matchLabel}</span>
          ${v.titulo || ""} · ${v.canal || ""} · ${fmtDur(v.duracion)}
          ${v.nota ? `<span class="yt-note">${v.nota}</span>` : ""}</p>`;
    }
    const pasos = (ex.pasos || []).map((p) => `<li>${escapeHtml(p)}</li>`).join("");
    $("#modal-steps").innerHTML = pasos;
    $("#modal-extra").innerHTML = [
      ex.alt ? `<p>${escapeHtml(ex.alt)}</p>` : "",
      ex.extra ? `<p>${escapeHtml(ex.extra)}</p>` : ""
    ].join("");
    const src = $("#modal-source");
    if (src && ex.fuente_url) {
      src.innerHTML = `Fuente: <a href="${ex.fuente_url}" target="_blank" rel="noopener noreferrer">${escapeHtml(ex.fuente_nombre || ex.fuente_url)}</a>`;
    }
    const mlink = $("#modal-maq-link");
    mlink.hidden = !ex.maq;
    if (ex.maq) { mlink.href = `#maq-${ex.maq}`; mlink.dataset.maqOpen = ex.maq; }
    else { mlink.removeAttribute("href"); delete mlink.dataset.maqOpen; }
    syncModalSets(exid);
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    document.dispatchEvent(new CustomEvent("pf:modal", { detail: { exid } }));
    $("#ex-modal-close")?.focus();
  }

  /* ---------- ficha de máquina (se abre al instante, sin saltar por la página) ---------- */
  let maqFrom = null;
  function openMaq(id, fromEx) {
    const m = MACH[id];
    const modal = $("#maq-modal");
    if (!m || !modal) return false;
    maqFrom = fromEx || null;
    $("#maq-code").textContent = m.id + (m.marca ? " · " + m.marca : "");
    $("#maq-title").textContent = m.nombre;
    $("#maq-group").textContent = m.grupo || "";
    $("#maq-nota").textContent = m.nota || "";
    const fig = $("#maq-fig");
    const img = $("#maq-photo");
    const skel = $("#maq-skel");
    fig.classList.add("is-loading");
    fig.classList.remove("is-error");
    skel.textContent = "Cargando…";
    let triedSmall = false;
    img.onload = () => fig.classList.remove("is-loading");
    img.onerror = () => {
      if (!triedSmall && m.foto && img.getAttribute("src") !== m.foto) {
        triedSmall = true;
        img.src = m.foto;
        return;
      }
      fig.classList.add("is-error");
      skel.innerHTML = '<button type="button" class="chip" id="maq-retry">Reintentar</button>';
      $("#maq-retry")?.addEventListener("click", () => openMaq(id, maqFrom));
    };
    img.alt = `${m.nombre} en Planeta Fitness Ibagué`;
    img.removeAttribute("src");
    img.src = m.full || m.foto;
    if (img.complete && img.naturalWidth > 0) fig.classList.remove("is-loading");
    const exBtn = $("#maq-ex");
    const exid = (fromEx && EX[fromEx] && EX[fromEx].maq === id && fromEx) ||
      Object.keys(EX).find((k) => EX[k].maq === id) || null;
    if (exBtn) { exBtn.hidden = !exid; exBtn.dataset.exid = exid || ""; }
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    $("#maq-close")?.focus();
    return true;
  }
  function closeMaq() {
    const modal = $("#maq-modal");
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    if (!$("#ex-modal")?.classList.contains("open")) document.body.classList.remove("modal-open");
    if (/^#maq-/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
  }
  window.PFOpenMaq = openMaq;

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function syncModalSets(exid) {
    const host = $("#modal-sets");
    if (!host) return;
    const total = totalSeries(exid);
    const done = doneCount(exid);
    const warm = (EX[exid] && EX[exid].warmup) || 0;
    let dots = "";
    for (let i = 0; i < total; i++) {
      dots += `<span class="set-dot ${i < done ? "on" : ""}"></span>`;
    }
    host.innerHTML = `<div class="set-row">${dots}<span class="set-label">${done} / ${total}${warm ? " (la primera es aproximación)" : ""}</span></div>`;
    const btn = $("#modal-fin-serie");
    if (btn) {
      btn.disabled = done >= total;
      btn.dataset.finSerie = exid;
    }
  }

  function closeModal() {
    const modal = $("#ex-modal");
    const host = $("#modal-video");
    if (host) host.innerHTML = host.innerHTML; /* drop iframe */
    if (host) host.innerHTML = "";
    modal?.classList.remove("open");
    modal?.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    currentEx = null;
    lastFocus?.focus?.();
  }

  function loadYt(id, host) {
    const wrap = document.createElement("div");
    wrap.className = "yt-frame";
    wrap.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1" title="Video de técnica" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>`;
    host.replaceWith(wrap);
  }

  document.addEventListener("click", (e) => {
    const mo = e.target.closest("[data-maq-open]");
    if (mo) {
      e.preventDefault();
      const from = currentEx;
      const id = mo.dataset.maqOpen || (from && EX[from] && EX[from].maq);
      if (id) {
        if (from) closeModal();
        if (!openMaq(id, from)) location.hash = "#maq-" + id;
      }
      return;
    }
    const mcard = e.target.closest("article.maq");
    if (mcard && mcard.dataset.maq && !e.target.closest("a")) {
      openMaq(mcard.dataset.maq);
      return;
    }
    const fin = e.target.closest("[data-fin-serie]");
    if (fin && fin.dataset.finSerie) {
      e.preventDefault();
      finishSet(fin.dataset.finSerie, { fromModal: Boolean(e.target.closest("#ex-modal")) });
      return;
    }
    if (e.target.closest("a[href]")) return;
    const openBtn = e.target.closest("[data-open-ex]");
    if (openBtn) {
      e.preventDefault();
      openModal(openBtn.dataset.openEx);
      return;
    }
    const card = e.target.closest("article.ex");
    if (card && !e.target.closest("a, button, .ex-actions")) {
      openModal(card.dataset.ex);
      return;
    }
    const lazy = e.target.closest(".yt-lazy");
    if (lazy && lazy.dataset.yt) {
      loadYt(lazy.dataset.yt, lazy);
    }
  });

  $("#ex-modal-close")?.addEventListener("click", closeModal);
  $("#ex-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "ex-modal") closeModal();
  });
  $("#maq-close")?.addEventListener("click", closeMaq);
  $("#maq-close2")?.addEventListener("click", closeMaq);
  $("#maq-modal")?.addEventListener("click", (e) => { if (e.target.id === "maq-modal") closeMaq(); });
  $("#maq-ex")?.addEventListener("click", () => {
    const id = $("#maq-ex").dataset.exid;
    closeMaq();
    if (id) openModal(id);
  });
  $("#start-guided")?.addEventListener("click", () => {
    const id = firstIncomplete() || dayExerciseIds()[0];
    if (!id) { toast("Hoy no hay rutina oficial."); return; }
    (document.querySelector(`.day-panel.active [data-ex='${id}']`) || document.getElementById("ej-" + id))?.scrollIntoView({ behavior: "smooth", block: "start" });
    openModal(id);
  });
  $("#close-day")?.addEventListener("click", () => closeDay(false));
  $("#day-done-yes")?.addEventListener("click", () => closeDay(true));
  $("#day-done-no")?.addEventListener("click", () => $("#day-done")?.classList.remove("open"));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if ($("#maq-modal")?.classList.contains("open")) closeMaq();
      else if ($("#ex-modal")?.classList.contains("open")) closeModal();
      if ($("#name-gate")?.classList.contains("open") && loadPerfil().nombre) closeNameGate();
      $("#day-done")?.classList.remove("open");
    }
  });

  /* deep links */
  const prevApply = window.PFApplyHash;
  window.PFOpenExercise = openModal;
  function applyHash() {
    const h = location.hash.slice(1);
    if (!h) return;
    if (h.startsWith("maq-") && MACH[h.slice(4)]) {
      openMaq(h.slice(4));
      return;
    }
    const exid = h.startsWith("ej-") ? h.slice(3) : h.startsWith("det-") ? h.slice(4) : null;
    if (exid && EX[exid]) {
      openModal(exid);
      document.getElementById("ej-" + exid)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (typeof prevApply === "function") prevApply();
  }
  window.addEventListener("hashchange", applyHash);

  /* ---------- cronómetro de descanso y reloj de sesión ---------- */
  /* El visor arranca en 00:00. La duración elegida es la META.
     Al pulsar Iniciar (o al terminar una serie) cuenta hacia arriba
     hasta esa meta y avisa al llegar. Reiniciar vuelve a 00:00. */
  const REST_KEY = "pf-ibague-descanso-v1";
  const restState = { t: 0, total: 60, running: false, int: null, done: false };
  const chrono = { t: 0, running: false, int: null };

  function loadRestGoal() {
    try {
      const n = Number((JSON.parse(localStorage.getItem(REST_KEY)) || {}).seconds);
      if (Number.isFinite(n) && n >= 5 && n <= 99 * 60 + 59) return Math.round(n);
    } catch (e) {}
    return 60;
  }
  function saveRestGoal(sec) {
    localStorage.setItem(REST_KEY, JSON.stringify({ seconds: sec }));
  }
  function fmtClock(s) {
    s = Math.max(0, Math.round(Number(s) || 0));
    return pad(Math.floor(s / 60)) + ":" + pad(s % 60);
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.4);
    } catch (e) {}
    if (navigator.vibrate) navigator.vibrate([160, 80, 160]);
  }

  function setRing(p) {
    const ring = $("#rest-ring-fg");
    if (!ring) return;
    const C = 2 * Math.PI * 46;
    ring.style.strokeDasharray = String(C);
    ring.style.strokeDashoffset = String(C * (1 - p));
  }

  function syncRestInputs() {
    const minEl = $("#rest-min");
    const secEl = $("#rest-sec");
    if (minEl && document.activeElement !== minEl) minEl.value = String(Math.floor(restState.total / 60));
    if (secEl && document.activeElement !== secEl) secEl.value = String(restState.total % 60).padStart(2, "0");
    $$("[data-rest]").forEach((b) => {
      b.setAttribute("aria-pressed", Number(b.dataset.rest) === restState.total ? "true" : "false");
    });
  }

  function setRestGoal(sec, { silent } = {}) {
    const n = Math.round(Number(sec));
    if (!Number.isFinite(n) || n < 5 || n > 99 * 60 + 59) {
      if (!silent) toast("Elige un descanso entre 5 segundos y 99:59.");
      return false;
    }
    restState.total = n;
    saveRestGoal(n);
    syncRestInputs();
    if (restState.running && restState.t >= restState.total) finishRest(true);
    else renderRest();
    return true;
  }

  function renderRest() {
    const lab = $("#rest-time");
    if (lab) lab.textContent = fmtClock(restState.t);
    const goal = $("#rest-goal");
    if (goal) goal.textContent = fmtClock(restState.total);
    setRing(restState.total ? Math.min(1, restState.t / restState.total) : 0);
    const start = $("#rest-start");
    const pause = $("#rest-pause");
    if (start) start.disabled = restState.running;
    if (pause) pause.disabled = !restState.running;
    $("#rest-dock")?.classList.toggle("ticking", restState.running);
    const dockLab = $("#dock-rest");
    if (dockLab) {
      dockLab.textContent = restState.running || restState.t > 0
        ? `Descanso ${fmtClock(restState.t)} / ${fmtClock(restState.total)}`
        : "Descanso";
    }
    if (restState.running || restState.t > 0) $("#rest-dock")?.classList.add("show");
    else $("#rest-dock")?.classList.remove("show", "ticking");
  }

  function startRest(_sec, { exid } = {}) {
    if (restState.running) return;
    if (restState.done || restState.t >= restState.total) {
      restState.t = 0;
      restState.done = false;
    }
    restState.exid = exid || restState.exid;
    restState.running = true;
    clearInterval(restState.int);
    restState.int = setInterval(tickRest, 1000);
    renderRest();
    $("#rest-dock")?.classList.add("show");
    if (!chrono.running && !chrono.t) startChrono();
  }

  function pauseRest() {
    restState.running = false;
    clearInterval(restState.int);
    renderRest();
  }

  function resetRest() {
    restState.running = false;
    restState.done = false;
    restState.t = 0;
    clearInterval(restState.int);
    renderRest();
  }

  function finishRest(fromGoalChange) {
    restState.running = false;
    restState.done = true;
    restState.t = restState.total;
    clearInterval(restState.int);
    renderRest();
    if (!fromGoalChange) {
      beep();
      toast("Se acabó el descanso.");
      if (pendingNext) {
        const nxt = pendingNext;
        pendingNext = null;
        openModal(nxt);
      }
    }
  }

  function tickRest() {
    if (!restState.running) return;
    restState.t += 1;
    if (restState.t >= restState.total) finishRest(false);
    else renderRest();
  }

  function startChrono() {
    if (chrono.running) return;
    chrono.running = true;
    clearInterval(chrono.int);
    chrono.int = setInterval(() => {
      chrono.t += 1;
      const el = $("#chrono-time");
      if (el) el.textContent = fmtDur(chrono.t);
    }, 1000);
    $("#chrono-toggle") && ($("#chrono-toggle").textContent = "Pausar sesión");
  }
  function pauseChrono() {
    chrono.running = false;
    clearInterval(chrono.int);
    $("#chrono-toggle") && ($("#chrono-toggle").textContent = "Seguir sesión");
  }

  restState.total = loadRestGoal();

  $$("[data-rest]").forEach((b) => {
    b.addEventListener("click", () => setRestGoal(Number(b.dataset.rest)));
  });
  $("#rest-custom-go")?.addEventListener("click", () => {
    const m = Number($("#rest-min")?.value);
    const s = Number($("#rest-sec")?.value);
    if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || s < 0 || s > 59) {
      toast("Escribe los minutos y segundos del descanso.");
      return;
    }
    setRestGoal(m * 60 + s);
  });
  $("#rest-start")?.addEventListener("click", () => startRest());
  $("#rest-pause")?.addEventListener("click", pauseRest);
  $("#rest-reset")?.addEventListener("click", resetRest);
  $("#rest-skip")?.addEventListener("click", () => {
    resetRest();
    if (pendingNext) {
      const nxt = pendingNext;
      pendingNext = null;
      openModal(nxt);
    }
  });
  $("#chrono-toggle")?.addEventListener("click", () => {
    if (chrono.running) pauseChrono(); else startChrono();
  });
  $("#chrono-reset")?.addEventListener("click", () => {
    pauseChrono();
    chrono.t = 0;
    const el = $("#chrono-time");
    if (el) el.textContent = "0:00";
  });
  $("#modal-rest")?.addEventListener("click", () => {
    startRest(null, { exid: currentEx });
  });

  /* ---------- reproductor local + Audius ---------- */
  const audio = $("#pf-audio") || Object.assign(document.createElement("audio"), { id: "pf-audio" });
  if (!audio.parentNode) document.body.appendChild(audio);
  audio.preload = "metadata";
  const playlist = []; /* {kind:'local'|'audius', title, artist, src|blob, id} */
  let cursor = 0;
  let objectUrls = [];

  function currentTrack() { return playlist[cursor] || null; }

  function renderPlaylist() {
    const box = $("#playlist");
    if (!box) return;
    if (!playlist.length) {
      box.innerHTML = "<p class='muted'>Busca o sube tu música.</p>";
      return;
    }
    box.innerHTML = playlist.map((t, i) =>
      `<button type="button" class="pl-item ${i === cursor ? "on" : ""}" data-play="${i}">
        <strong>${escapeHtml(t.title)}</strong>
        <span>${escapeHtml(t.artist || (t.kind === "local" ? "Tu archivo" : "Audius"))}</span>
      </button>`
    ).join("");
  }

  function playAt(i) {
    if (i < 0 || i >= playlist.length) return;
    cursor = i;
    const t = playlist[i];
    if (t.kind === "local") {
      audio.src = t.src;
    } else {
      audio.src = `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=${AUDIUS_APP}`;
    }
    audio.play().catch(() => toast("No se pudo reproducir esta pista."));
    $("#now-title") && ($("#now-title").textContent = t.title);
    $("#now-artist") && ($("#now-artist").textContent = t.artist || (t.kind === "audius" ? "Audius" : "Tu archivo"));
    $("#play-toggle") && ($("#play-toggle").textContent = "Pausa");
    renderPlaylist();
  }

  audio.addEventListener("ended", () => {
    if (cursor < playlist.length - 1) playAt(cursor + 1);
    else $("#play-toggle") && ($("#play-toggle").textContent = "Reproducir");
  });
  audio.addEventListener("timeupdate", () => {
    const bar = $("#seek");
    if (bar && audio.duration) bar.value = String((audio.currentTime / audio.duration) * 1000);
    const t = $("#seek-lab");
    if (t) t.textContent = `${fmtDur(audio.currentTime || 0)} / ${fmtDur(audio.duration || 0)}`;
  });
  $("#seek")?.addEventListener("input", (e) => {
    if (audio.duration) audio.currentTime = (Number(e.target.value) / 1000) * audio.duration;
  });
  $("#vol")?.addEventListener("input", (e) => { audio.volume = Number(e.target.value); });
  $("#play-toggle")?.addEventListener("click", () => {
    if (!playlist.length) return toast("Agrega música primero.");
    if (!audio.src) return playAt(cursor);
    if (audio.paused) { audio.play(); $("#play-toggle").textContent = "Pausa"; }
    else { audio.pause(); $("#play-toggle").textContent = "Reproducir"; }
  });
  $("#play-prev")?.addEventListener("click", () => playAt(Math.max(0, cursor - 1)));
  $("#play-next")?.addEventListener("click", () => playAt(Math.min(playlist.length - 1, cursor + 1)));
  $("#playlist")?.addEventListener("click", (e) => {
    const it = e.target.closest("[data-play]");
    if (it) playAt(Number(it.dataset.play));
  });

  /* IndexedDB para recordar archivos locales */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(MUSIC_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("tracks", { keyPath: "id", autoIncrement: true });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function persistLocal(file) {
    try {
      const db = await idb();
      await new Promise((res, rej) => {
        const tx = db.transaction("tracks", "readwrite");
        tx.objectStore("tracks").add({ title: file.name, blob: file, type: file.type, added: Date.now() });
        tx.oncomplete = res; tx.onerror = () => rej(tx.error);
      });
    } catch (e) { /* si el navegador lo bloquea, igual se puede oír en esta sesión */ }
  }
  async function restoreLocal() {
    try {
      const db = await idb();
      const rows = await new Promise((res, rej) => {
        const tx = db.transaction("tracks", "readonly");
        const q = tx.objectStore("tracks").getAll();
        q.onsuccess = () => res(q.result || []);
        q.onerror = () => rej(q.error);
      });
      rows.forEach((row) => {
        const src = URL.createObjectURL(row.blob);
        objectUrls.push(src);
        playlist.push({ kind: "local", title: row.title.replace(/\.[a-z0-9]+$/i, ""), artist: "Tu archivo", src, id: "local-" + row.id });
      });
      renderPlaylist();
    } catch (e) {}
  }

  $("#music-files")?.addEventListener("change", async (e) => {
    const files = [...(e.target.files || [])].filter((f) => /audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name));
    for (const file of files) {
      const src = URL.createObjectURL(file);
      objectUrls.push(src);
      playlist.push({ kind: "local", title: file.name.replace(/\.[a-z0-9]+$/i, ""), artist: "Tu archivo", src });
      persistLocal(file);
    }
    renderPlaylist();
    if (files.length && audio.paused) playAt(playlist.length - files.length);
    toast(files.length ? `${files.length} pista(s) agregadas.` : "No se encontró un audio válido.");
    e.target.value = "";
  });

  async function audiusSearch(q) {
    const box = $("#music-results");
    if (box) box.innerHTML = "<p class='muted'>Buscando en Audius…</p>";
    try {
      const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&limit=12&app_name=${AUDIUS_APP}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      const tracks = j.data || [];
      if (!tracks.length) {
        if (box) box.innerHTML = "<p class='muted'>No hubo resultados para esa búsqueda.</p>";
        return;
      }
      if (box) {
        box.innerHTML = tracks.map((t) => {
          const title = t.title || "Pista";
          const artist = (t.user && (t.user.name || t.user.handle)) || "Artista";
          return `<button type="button" class="pl-item" data-audius='${JSON.stringify({ id: t.id, title, artist }).replace(/'/g, "&#39;")}'>
            <strong>${escapeHtml(title)}</strong>
            <span>${escapeHtml(artist)} · Audius</span>
          </button>`;
        }).join("");
      }
    } catch (err) {
      if (box) box.innerHTML = "<p class='muted'>No se pudo consultar Audius en este momento.</p>";
    }
  }

  $("#music-results")?.addEventListener("click", (e) => {
    const it = e.target.closest("[data-audius]");
    if (!it) return;
    let t;
    try { t = JSON.parse(it.dataset.audius.replace(/&#39;/g, "'")); } catch { return; }
    playlist.push({ kind: "audius", id: t.id, title: t.title, artist: t.artist });
    renderPlaylist();
    playAt(playlist.length - 1);
  });
  $("#music-search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#music-q")?.value.trim();
    if (q) audiusSearch(q);
  });
  $$("[data-genre]").forEach((b) => {
    b.addEventListener("click", () => {
      $$("[data-genre]").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      const q = b.dataset.genre;
      if ($("#music-q")) $("#music-q").value = q;
      audiusSearch(q);
    });
  });

  /* ---------- arranque ---------- */
  document.addEventListener("pf:rutina", () => { renderAllSets(); renderSaludo(false); });
  renderAllSets();
  renderSaludo(true);
  renderPlaylist();
  restoreLocal();
  renderRest();
  syncRestInputs();
  if (!loadPerfil().nombre) openNameGate(false);
  setTimeout(applyHash, 100);
  document.addEventListener("pf:racha", () => renderSaludo(false));
})();
