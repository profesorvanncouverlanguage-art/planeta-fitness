/* Planeta Fitness — cuenta del socio.
   Entrar con usuario (celular) y contraseña · membresía · mi cuerpo (peso, estatura, IMC) ·
   fotos de avance con antes/después · códigos de pago PF-XXXX · tienda con carrito. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const L = window.PFAdminLogic;
  const DOMINIO = "socios.planetafitness.app";
  const SDK = "https://www.gstatic.com/firebasejs/10.14.1";
  const WA = "573105676981";
  const CART_KEY = "pf-ibague-carrito-v1";
  let auth = null, db = null;
  const S = { user: null, cuenta: null, medidas: [], fotos: [], codigos: [], productos: [], medios: {}, unsubs: [], pagoActual: null };

  const normUsuario = (u) => {
    let s = String(u || "").trim().toLowerCase().replace(/\s+/g, "");
    const d = s.replace(/\D/g, "");
    if (d.length >= 10 && /^[\d+\-().]+$/.test(s)) s = d.slice(-10);
    return s;
  };
  const emailDe = (u) => `${normUsuario(u)}@${DOMINIO}`;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cop = (n) => "$\u00a0" + Number(n || 0).toLocaleString("es-CO");
  const hoyISO = () => L.isoOf(new Date());
  const fmt1 = (n) => (Math.round(Number(n) * 10) / 10).toLocaleString("es-CO");
  const tsMs = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : 0);

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("No se pudo cargar " + src));
      document.head.appendChild(s);
    });
  }
  let ready = null;
  function init() {
    if (ready) return ready;
    ready = (async () => {
      await loadScript(SDK + "/firebase-app-compat.js");
      await loadScript(SDK + "/firebase-auth-compat.js");
      await loadScript(SDK + "/firebase-firestore-compat.js");
      const c = window.PF_FIREBASE_CONFIG;
      if (!firebase.apps.length) {
        firebase.initializeApp({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, storageBucket: c.storageBucket, messagingSenderId: c.messagingSenderId, appId: c.appId });
      }
      auth = firebase.auth();
      db = firebase.firestore();
      const emu = window.PF_FIREBASE_EMULATOR;
      if (emu) { auth.useEmulator("http://" + emu.host + ":" + emu.authPort, { disableWarnings: true }); db.useEmulator(emu.host, emu.firestorePort); }
      try { await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
    })();
    return ready;
  }
  const ts = () => firebase.firestore.FieldValue.serverTimestamp();
  function msg(id, text, ok) {
    const el = $(id);
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || "";
    el.classList.toggle("ok", Boolean(ok));
  }
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  function fmtFecha(iso, corto) {
    const d = L.parseISO(iso);
    if (!d) return "—";
    return corto ? `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}` : d.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  }
  function fmtMs(ms) {
    return ms ? new Date(ms).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
  }
  function show(logged) {
    $("#socio-login").classList.toggle("hidden", logged);
    $("#socio-panel").classList.toggle("hidden", !logged);
    $("#socio-salir").hidden = !logged;
  }
  function openModal(id) { const m = document.getElementById(id); if (m) { m.hidden = false; document.body.classList.add("modal-open"); } }
  function closeModal(id) {
    const m = typeof id === "string" ? document.getElementById(id) : id;
    if (!m) return;
    m.hidden = true;
    if (![...$$(".admin-modal")].some((x) => !x.hidden)) document.body.classList.remove("modal-open");
  }
  function stop() { S.unsubs.forEach((u) => { try { u(); } catch (e) {} }); S.unsubs = []; }

  /* ---------------- pestañas ---------------- */
  function selectTab(name) {
    if (!$(`.socio-tab[data-panel="${name}"]`)) name = "membresia";
    $$(".socio-tabs .day-tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    $$(".socio-tab").forEach((p) => { p.hidden = p.dataset.panel !== name; });
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
  }
  $$(".socio-tabs .day-tab").forEach((b) => b.addEventListener("click", () => selectTab(b.dataset.tab)));
  document.addEventListener("click", (e) => { const t = e.target.closest("[data-ir-tab]"); if (t) { selectTab(t.dataset.irTab); window.scrollTo({ top: 0, behavior: "smooth" }); } });

  /* ---------------- membresía ---------------- */
  function renderCuenta() {
    const data = S.cuenta || {};
    const nombre = data.nombrePila || "";
    $("#socio-hola").textContent = nombre ? `Hola, ${nombre}` : "Hola";
    $("#socio-user").textContent = data.usuario || "—";
    const vence = data.fechaVencimiento || "";
    $("#socio-vence").textContent = vence ? fmtFecha(vence) : "Sin fecha";
    const card = $("#socio-estado-card");
    card.classList.remove("ok", "soon", "missed");
    const txt = $("#socio-estado-txt");
    const ren = $("#socio-renovar");
    const pagar = $("#socio-pagar-btn");
    const valor = Number(data.valorMensual) || 0;
    if (!vence) {
      txt.textContent = "Pregunta en recepción hasta cuándo tienes membresía.";
      ren.hidden = true;
    } else {
      const n = L.daysUntil(vence);
      if (n < 0) { txt.textContent = `Tu membresía venció hace ${Math.abs(n)} día${Math.abs(n) === 1 ? "" : "s"}.`; card.classList.add("missed"); ren.hidden = false; }
      else if (n <= 5) { txt.textContent = n === 0 ? "Tu membresía vence hoy." : `Tu membresía vence en ${n} día${n === 1 ? "" : "s"}.`; card.classList.add("soon"); ren.hidden = false; }
      else { txt.textContent = "Tu membresía está activa."; card.classList.add("ok"); ren.hidden = true; }
    }
    pagar.hidden = !(valor > 0);
    $("#socio-plan").textContent = data.plan ? `Plan: ${data.plan}${valor ? " · " + cop(valor) + " al mes" : ""}` : "";
    $("#pago-mens-info").textContent = valor > 0
      ? `${data.plan ? "Plan " + data.plan + " · " : ""}${cop(valor)} · Al verificarse, tu membresía se extiende un mes.`
      : "Tu valor mensual no está registrado. Pregunta en recepción.";
    $("#pago-mens-btn").disabled = !(valor > 0);
  }

  /* ---------------- mi cuerpo ---------------- */
  const medidasCol = () => db.collection("perfiles").doc(S.user.uid).collection("medidas");
  function renderMedidas() {
    const list = S.medidas.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : tsMs(a.creadoEn) - tsMs(b.creadoEn)));
    const last = list[list.length - 1];
    const lastEst = [...list].reverse().find((m) => Number(m.estaturaCm) > 0);
    $("#pf-peso").textContent = last ? fmt1(last.pesoKg) + " kg" : "—";
    $("#pf-peso-sub").textContent = last ? fmtFecha(last.fecha, true) : "Último registro";
    $("#pf-estatura").textContent = lastEst ? fmt1(lastEst.estaturaCm) : "—";
    const v = last && lastEst ? L.imc(last.pesoKg, lastEst.estaturaCm) : null;
    $("#pf-imc").textContent = v != null ? fmt1(v) : "—";
    $("#pf-imc-cat").textContent = v != null ? L.imcCategoria(v) : "Necesita peso y estatura";
    if (list.length >= 2) {
      const d = Math.round((list[list.length - 1].pesoKg - list[0].pesoKg) * 10) / 10;
      $("#pf-cambio").textContent = (d > 0 ? "+" : "") + fmt1(d) + " kg";
      $("#pf-cambio-sub").textContent = "Desde el " + fmtFecha(list[0].fecha, true);
    } else { $("#pf-cambio").textContent = "—"; $("#pf-cambio-sub").textContent = "Desde el primer registro"; }
    if (lastEst && !$("#medida-estatura").value) $("#medida-estatura").value = lastEst.estaturaCm;
    $("#medida-chart").innerHTML = chart(list);
    $("#medida-hist").innerHTML = list.slice().reverse().map((m) => {
      const im = L.imc(m.pesoKg, m.estaturaCm);
      return `<tr><td>${fmtFecha(m.fecha, true)}</td><td>${fmt1(m.pesoKg)} kg</td><td>${m.estaturaCm ? fmt1(m.estaturaCm) + " cm" : "—"}</td><td>${im != null ? fmt1(im) + " · " + L.imcCategoria(im) : "—"}</td><td>${esc(m.nota || (m.origen === "excel" ? "Registro del gimnasio" : ""))}</td><td><button class="chip" type="button" data-borrar-medida="${esc(m.id)}">Borrar</button></td></tr>`;
    }).join("") || `<tr><td colspan="6">Aún no hay registros. Guarda tu primer peso arriba.</td></tr>`;
  }
  function chart(list) {
    const pts = list.filter((m) => Number(m.pesoKg) > 0);
    if (pts.length < 2) return `<p class="muted">${pts.length ? "Con dos registros verás tu gráfico." : "Aún no hay registros."}</p>`;
    const W = 600, H = 160, P = 18;
    const t0 = L.parseISO(pts[0].fecha).getTime(), t1 = L.parseISO(pts[pts.length - 1].fecha).getTime() || t0 + 1;
    const ws = pts.map((m) => Number(m.pesoKg));
    let lo = Math.min(...ws), hi = Math.max(...ws);
    if (hi - lo < 2) { lo -= 1; hi += 1; }
    const x = (m) => P + ((L.parseISO(m.fecha).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
    const y = (w) => H - P - ((w - lo) / (hi - lo)) * (H - 2 * P);
    const poly = pts.map((m) => `${x(m).toFixed(1)},${y(m.pesoKg).toFixed(1)}`).join(" ");
    const dots = pts.map((m, i) => `<circle cx="${x(m).toFixed(1)}" cy="${y(m.pesoKg).toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.5}"${i === pts.length - 1 ? ' class="last"' : ""}><title>${fmtFecha(m.fecha, true)}: ${fmt1(m.pesoKg)} kg</title></circle>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Evolución del peso"><polyline fill="none" points="${poly}"/>${dots}</svg>
      <div class="chart-ends"><span>${fmtFecha(pts[0].fecha, true)} · ${fmt1(pts[0].pesoKg)} kg</span><span>${fmtFecha(pts[pts.length - 1].fecha, true)} · ${fmt1(pts[pts.length - 1].pesoKg)} kg</span></div>`;
  }
  $("#medida-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fecha = $("#medida-fecha").value;
    const peso = Math.round(Number($("#medida-peso").value) * 10) / 10;
    const est = Math.round(Number($("#medida-estatura").value) * 10) / 10;
    if (!fecha || !(peso >= 20 && peso <= 350) || !(est >= 90 && est <= 250)) { msg("#medida-msg", "Revisa la fecha, el peso (kg) y la estatura (cm)."); return; }
    try {
      await medidasCol().add({ fecha, pesoKg: peso, estaturaCm: est, nota: $("#medida-nota").value.trim().slice(0, 120), origen: "socio", creadoEn: ts() });
      $("#medida-peso").value = ""; $("#medida-nota").value = "";
      msg("#medida-msg", "Registro guardado.", true);
    } catch (err) { msg("#medida-msg", "No se pudo guardar (" + (err.code || err.message) + ")."); }
  });

  /* ---------------- fotos de avance ---------------- */
  const fotosCol = () => db.collection("perfiles").doc(S.user.uid).collection("fotos");
  const fotosHD = () => db.collection("perfiles").doc(S.user.uid).collection("fotosHD");
  const hdCache = {};
  async function hd(id) {
    if (hdCache[id]) return hdCache[id];
    const s = await fotosHD().doc(id).get();
    const f = S.fotos.find((x) => x.id === id);
    hdCache[id] = s.exists ? s.data().img : (f && f.thumb) || "";
    return hdCache[id];
  }
  function renderFotos() {
    const list = S.fotos.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    $("#foto-grid").innerHTML = list.slice().reverse().map((f) =>
      `<button class="foto-item" type="button" data-foto="${esc(f.id)}"><img src="${esc(f.thumb)}" alt="Foto del ${esc(fmtFecha(f.fecha, true))}" loading="lazy"><span>${fmtFecha(f.fecha, true)}${f.nota ? " · " + esc(f.nota) : ""}</span></button>`
    ).join("") || `<p class="muted">Todavía no hay fotos.</p>`;
    const opts = list.map((f) => `<option value="${esc(f.id)}">${fmtFecha(f.fecha, true)}${f.nota ? " · " + esc(f.nota) : ""}</option>`).join("");
    const a = $("#cmp-antes"), d = $("#cmp-despues");
    const va = a.value, vd = d.value;
    a.innerHTML = opts; d.innerHTML = opts;
    if (list.length) {
      a.value = list.some((f) => f.id === va) ? va : list[0].id;
      d.value = list.some((f) => f.id === vd) ? vd : list[list.length - 1].id;
    }
    renderCompare();
  }
  let cmpTok = 0;
  async function renderCompare() {
    const box = $("#cmp-box");
    const a = S.fotos.find((f) => f.id === $("#cmp-antes").value);
    const d = S.fotos.find((f) => f.id === $("#cmp-despues").value);
    if (S.fotos.length < 2 || !a || !d) { box.innerHTML = `<p class="muted">Sube al menos dos fotos para comparar.</p>`; return; }
    const tok = ++cmpTok;
    box.innerHTML = `<div class="cmp-slider" style="--pos:50%">
        <img class="cmp-a" src="${esc(a.thumb)}" alt="Antes">
        <div class="cmp-top"><img class="cmp-b" src="${esc(d.thumb)}" alt="Después"></div>
        <span class="cmp-lab l">Antes · ${fmtFecha(a.fecha, true)}</span><span class="cmp-lab r">Después · ${fmtFecha(d.fecha, true)}</span>
        <div class="cmp-handle" aria-hidden="true"></div>
      </div>
      <input class="cmp-range" type="range" min="0" max="100" value="50" aria-label="Deslizar antes y después">
      <div class="cmp-side"><figure><img src="${esc(a.thumb)}" alt="Antes"><figcaption>Antes · ${fmtFecha(a.fecha, true)}</figcaption></figure><figure><img src="${esc(d.thumb)}" alt="Después"><figcaption>Después · ${fmtFecha(d.fecha, true)}</figcaption></figure></div>`;
    const sl = box.querySelector(".cmp-slider");
    box.querySelector(".cmp-range").addEventListener("input", (e) => sl.style.setProperty("--pos", e.target.value + "%"));
    try {
      const [ia, id] = await Promise.all([hd(a.id), hd(d.id)]);
      if (tok !== cmpTok) return;
      box.querySelectorAll('img[alt="Antes"]').forEach((i) => { i.src = ia; });
      box.querySelectorAll('img[alt="Después"]').forEach((i) => { i.src = id; });
    } catch (e) {}
  }
  $("#cmp-antes").addEventListener("change", renderCompare);
  $("#cmp-despues").addEventListener("change", renderCompare);
  $("#foto-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const file = $("#foto-file").files[0];
    const fecha = $("#foto-fecha").value;
    if (!file || !fecha) { msg("#foto-msg", "Elige la fecha y una foto."); return; }
    msg("#foto-msg", "Comprimiendo…", true);
    try {
      const big = await window.PFImg.comprimir(file, { maxLado: 1280, maxBytes: 380000 });
      const thumb = await window.PFImg.comprimir(file, { maxLado: 420, maxBytes: 45000 });
      const ref = fotosCol().doc();
      const batch = db.batch();
      batch.set(ref, { fecha, nota: $("#foto-nota").value.trim().slice(0, 80), thumb: thumb.dataUrl, w: big.w, h: big.h, bytes: big.bytes, creadoEn: ts() });
      batch.set(fotosHD().doc(ref.id), { img: big.dataUrl, creadoEn: ts() });
      await batch.commit();
      hdCache[ref.id] = big.dataUrl;
      $("#foto-form").reset(); $("#foto-fecha").value = hoyISO();
      msg("#foto-msg", `Foto guardada (${Math.round(big.bytes / 1024)} KB).`, true);
    } catch (err) { msg("#foto-msg", "No se pudo guardar la foto: " + (err.code || err.message)); }
  });
  let fotoAbierta = null;
  document.addEventListener("click", async (e) => {
    const f = e.target.closest("[data-foto]");
    if (f) {
      fotoAbierta = f.dataset.foto;
      const meta = S.fotos.find((x) => x.id === fotoAbierta);
      $("#foto-titulo").textContent = meta ? fmtFecha(meta.fecha) : "Foto";
      $("#foto-full").src = meta ? meta.thumb : "";
      openModal("modal-foto");
      $("#foto-full").src = await hd(fotoAbierta);
    }
    const bm = e.target.closest("[data-borrar-medida]");
    if (bm && confirm("¿Borrar este registro?")) {
      try { await medidasCol().doc(bm.dataset.borrarMedida).delete(); } catch (err) { msg("#medida-msg", "No se pudo borrar."); }
    }
    const vc = e.target.closest("[data-ver-codigo]");
    if (vc) abrirPago(vc.dataset.verCodigo);
    const closer = e.target.closest("[data-close-modal]");
    if (closer) closeModal(closer.dataset.closeModal);
    if (e.target.classList && e.target.classList.contains("admin-modal")) closeModal(e.target);
  });
  $("#foto-borrar").addEventListener("click", async () => {
    if (!fotoAbierta || !confirm("¿Borrar esta foto?")) return;
    const batch = db.batch();
    batch.delete(fotosCol().doc(fotoAbierta));
    batch.delete(fotosHD().doc(fotoAbierta));
    try { await batch.commit(); closeModal("modal-foto"); } catch (err) { alert("No se pudo borrar."); }
  });

  /* ---------------- códigos de pago ---------------- */
  function estadoCodigo(c) {
    if (c.estado === "pendiente" && L.codigoExpirado(tsMs(c.creadoEn))) return { id: "expirado", label: "Expirado" };
    const M = { pendiente: ["por-vencer", c.comprobante ? "Por verificar" : "Pendiente"], verificado: ["al-dia", "Pagado"], rechazado: ["vencido", "Rechazado"], expirado: ["vencido", "Expirado"], anulado: ["vencido", "Anulado"] };
    const m = M[c.estado] || ["", c.estado];
    return { id: m[0], label: m[1] };
  }
  function renderCodigos() {
    const list = S.codigos.slice().sort((a, b) => tsMs(b.creadoEn) - tsMs(a.creadoEn));
    $("#codigos-hist").innerHTML = list.map((c) => {
      const e = estadoCodigo(c);
      return `<tr><td><code>${esc(c.codigo)}</code></td><td>${esc(c.concepto)}</td><td>${cop(c.monto)}</td><td>${fmtMs(tsMs(c.creadoEn))}</td><td><span class="st-pill ${e.id}">${e.label}</span></td><td>${c.estado === "pendiente" && e.id !== "expirado" ? `<button class="chip" type="button" data-ver-codigo="${esc(c.codigo)}">Ver / pagar</button>` : ""}</td></tr>`;
    }).join("") || `<tr><td colspan="6">Todavía no has generado códigos de pago.</td></tr>`;
    if (S.pagoActual) pintarPago();
  }
  async function crearCodigo(tipo, concepto, monto, pedido) {
    const c = S.cuenta;
    let last = null;
    for (let i = 0; i < 6; i++) {
      const codigo = L.genCodigo();
      const pedidoRef = pedido ? db.collection("pedidos").doc() : null;
      const batch = db.batch();
      batch.set(db.collection("codigosPago").doc(codigo), {
        codigo, uid: S.user.uid, miembroId: c.miembroId || "", usuario: c.usuario || "", nombre: c.nombrePila || "",
        tipo, concepto: concepto.slice(0, 120), monto, estado: "pendiente", pedidoId: pedidoRef ? pedidoRef.id : "", creadoEn: ts()
      });
      if (pedidoRef) batch.set(pedidoRef, { ...pedido, uid: S.user.uid, miembroId: c.miembroId || "", usuario: c.usuario || "", nombre: c.nombrePila || "", codigo, estado: "pendiente", creadoEn: ts() });
      try { await batch.commit(); return codigo; } catch (err) { last = err; console.warn("código", codigo, err.code); if (err.code !== "permission-denied") break; }
    }
    throw last || new Error("No se pudo crear el código");
  }
  $("#pago-mens-btn").addEventListener("click", () => pagarMensualidad());
  $("#socio-pagar-btn").addEventListener("click", () => { selectTab("pagos"); pagarMensualidad(); });
  async function pagarMensualidad() {
    msg("#pago-mens-msg", "");
    const valor = Number(S.cuenta && S.cuenta.valorMensual) || 0;
    if (!(valor > 0)) { msg("#pago-mens-msg", "Tu valor mensual no está registrado. Pregunta en recepción."); return; }
    const abierto = S.codigos.find((c) => c.tipo === "mensualidad" && c.estado === "pendiente" && !L.codigoExpirado(tsMs(c.creadoEn)));
    if (abierto) { abrirPago(abierto.codigo); return; }
    try {
      const codigo = await crearCodigo("mensualidad", `Mensualidad${S.cuenta.plan ? " " + S.cuenta.plan : ""}`, valor, null);
      abrirPago(codigo);
    } catch (err) { msg("#pago-mens-msg", "No se pudo generar el código (" + (err.code || err.message) + ")."); }
  }
  function abrirPago(codigo) {
    S.pagoActual = codigo;
    $("#pagar-comprobante").value = "";
    msg("#pagar-msg", "");
    $("#pagar-comp-prev").hidden = true;
    pintarPago();
    openModal("modal-pagar");
  }
  function pintarPago() {
    const c = S.codigos.find((x) => x.codigo === S.pagoActual);
    const cod = S.pagoActual || "";
    $("#pagar-codigo").textContent = cod;
    $("#pagar-codigo-2").textContent = cod;
    if (!c) { $("#pagar-titulo").textContent = "Pagar"; return; }
    $("#pagar-titulo").textContent = c.tipo === "pedido" ? "Pagar pedido" : "Pagar mensualidad";
    $("#pagar-concepto").textContent = c.concepto + (c.tipo === "pedido" && c.ejemplo ? " · precios de ejemplo: confirma en recepción" : "");
    $("#pagar-monto").textContent = cop(c.monto);
    const creado = tsMs(c.creadoEn);
    $("#pagar-expira").textContent = creado ? `Válido hasta ${fmtMs(L.expiraEnMs(creado))} (48 horas).` : "Válido por 48 horas.";
    const e = estadoCodigo(c);
    const pill = $("#pagar-estado");
    pill.className = "st-pill " + e.id;
    pill.textContent = c.estado === "verificado" ? "¡Pago verificado!" : e.label;
    const abierto = c.estado === "pendiente" && e.id !== "expirado";
    $("#pagar-comprobante").disabled = !abierto;
    $("#pagar-anular").hidden = !abierto;
    const txt = `Hola, soy ${c.nombre || ""} (usuario ${c.usuario || ""}). Pagué ${cop(c.monto)} con el código ${c.codigo}. Adjunto el comprobante.`;
    $("#pagar-wa").href = `https://wa.me/${(S.medios.whatsapp || WA).replace(/\D/g, "")}?text=${encodeURIComponent(txt)}`;
    pintarMedios(c);
  }
  /* QR: si el admin activó "QR con monto exacto" (y el contenido EMVCo es válido) se genera uno
     con el monto de este pago; si no, se muestra el QR Bre-B impreso del gimnasio. */
  function pintarMedios(c) {
    const m = S.medios || {};
    const llave = m.brebLlave || "@gymplanetafitnes";
    const box = $("#pagar-qr-monto"), stat = $("#pagar-qr-static"), cap = $("#pagar-qr-cap");
    let dinamico = false;
    if (m.qrMontoActivo && m.qrPayload && L.emvValido(m.qrPayload) && typeof window.qrcode === "function") {
      const payload = L.emvConMonto(m.qrPayload, c.monto);
      if (payload) {
        try {
          const q = window.qrcode(0, "M"); q.addData(payload); q.make();
          box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true }) + `<div class="qr-monto-tag">${cop(c.monto)}</div>`;
          dinamico = true;
        } catch (e) { dinamico = false; }
      }
    }
    box.hidden = !dinamico; stat.hidden = dinamico;
    cap.innerHTML = dinamico
      ? `QR Nequi · Bre-B con el monto exacto · Llave: <strong>${esc(llave)}</strong>`
      : `QR Nequi · Bre-B · Llave: <strong>${esc(llave)}</strong> · escribe el monto exacto`;
    const li = (t, v, copia) => `<li><strong>${t}</strong><span>${esc(v)}${copia ? ` <button class="chip" type="button" data-copiar="${esc(copia)}">Copiar</button>` : ""}</span></li>`;
    let h = li("Bre-B", `Llave ${llave} (sirve desde Nequi, Bancolombia, DaviPlata y otros bancos)`, llave);
    if (m.nequiNumero) h += li("Nequi", m.nequiNumero + (m.nequiTitular ? " · " + m.nequiTitular : ""), m.nequiNumero.replace(/\D/g, ""));
    if (m.daviplataNumero) h += li("DaviPlata", m.daviplataNumero, m.daviplataNumero.replace(/\D/g, ""));
    if (m.bancolombiaCuenta) h += li("Bancolombia", m.bancolombiaCuenta, m.bancolombiaCuenta);
    h += li("Efectivo", "En recepción: muestra tu código");
    $("#pagar-otros").innerHTML = h;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copiar]");
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = "Copiado"; } catch (err) { b.textContent = b.dataset.copiar; }
  });
  $("#pagar-copiar").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(S.pagoActual || ""); msg("#pagar-msg", "Código copiado.", true); }
    catch (e) { msg("#pagar-msg", "Copia el código: " + (S.pagoActual || "")); }
  });
  $("#pagar-comprobante").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    const cod = S.pagoActual;
    if (!file || !cod) return;
    msg("#pagar-msg", "Comprimiendo y subiendo…", true);
    try {
      const im = await window.PFImg.comprimir(file, { maxLado: 1400, maxBytes: 380000 });
      const batch = db.batch();
      batch.set(db.collection("comprobantes").doc(cod), { codigo: cod, uid: S.user.uid, img: im.dataUrl, w: im.w, h: im.h, creadoEn: ts() });
      batch.update(db.collection("codigosPago").doc(cod), { comprobante: true, comprobanteEn: ts() });
      await batch.commit();
      const prev = $("#pagar-comp-prev");
      prev.src = im.dataUrl; prev.hidden = false;
      msg("#pagar-msg", "Comprobante enviado. El gimnasio lo verificará pronto.", true);
    } catch (err) { msg("#pagar-msg", "No se pudo subir el comprobante (" + (err.code || err.message) + ")."); }
  });
  $("#pagar-anular").addEventListener("click", async () => {
    const c = S.codigos.find((x) => x.codigo === S.pagoActual);
    if (!c || !confirm("¿Anular este código? Si ya pagaste, no lo anules: sube el comprobante.")) return;
    try {
      const batch = db.batch();
      batch.update(db.collection("codigosPago").doc(c.codigo), { estado: "anulado", actualizadoEn: ts() });
      if (c.pedidoId) batch.update(db.collection("pedidos").doc(c.pedidoId), { estado: "anulado", actualizadoEn: ts() });
      await batch.commit();
      closeModal("modal-pagar");
    } catch (err) { msg("#pagar-msg", "No se pudo anular (" + (err.code || err.message) + ")."); }
  });

  /* ---------------- tienda ---------------- */
  function loadCart() { try { const o = JSON.parse(localStorage.getItem(CART_KEY)); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function saveCart(c) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {} }
  let cart = loadCart();
  const prod = (id) => S.productos.find((p) => p.id === id);
  const ICON_PROD = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 6h14v6l3 4v24a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V16l3-4z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 22h20M14 34h20" stroke="currentColor" stroke-width="2.4"/></svg>`;
  function renderTienda() {
    const list = S.productos.filter((p) => p.activo !== false).sort((a, b) => (a.orden || 0) - (b.orden || 0) || String(a.nombre).localeCompare(b.nombre, "es"));
    $("#tienda-ejemplo").hidden = !list.some((p) => p.ejemplo);
    $("#prod-grid").innerHTML = list.map((p) => {
      const n = cart[p.id] || 0;
      const agotado = !(Number(p.stock) > 0);
      return `<article class="prod-card${agotado ? " agotado" : ""}">
        <div class="prod-foto">${p.foto ? `<img src="${esc(p.foto)}" alt="${esc(p.nombre)}" loading="lazy">` : ICON_PROD}</div>
        <div class="prod-body">
          ${p.categoria ? `<p class="eyebrow">${esc(p.categoria)}</p>` : ""}
          <h3>${esc(p.nombre)}</h3>
          ${p.descripcion ? `<p class="muted mini">${esc(p.descripcion)}</p>` : ""}
          <div class="prod-precio">${cop(p.precio)}</div>
          ${p.ejemplo ? `<span class="chip-match approx">Precio de ejemplo</span>` : ""}
          <p class="mini">${agotado ? "Agotado" : `Disponibles: ${Number(p.stock)}`}</p>
          <div class="qty">
            <button class="chip" type="button" data-menos="${esc(p.id)}" aria-label="Quitar uno" ${n ? "" : "disabled"}>−</button>
            <span>${n}</span>
            <button class="chip" type="button" data-mas="${esc(p.id)}" aria-label="Agregar uno" ${agotado || n >= Number(p.stock) ? "disabled" : ""}>+</button>
          </div>
        </div>
      </article>`;
    }).join("") || `<p class="muted">Todavía no hay productos en la tienda.</p>`;
    renderCarrito();
  }
  function lineas() {
    return Object.entries(cart).map(([id, cant]) => ({ p: prod(id), cant: Number(cant) || 0 })).filter((l) => l.p && l.cant > 0 && l.p.activo !== false);
  }
  function renderCarrito() {
    Object.keys(cart).forEach((id) => { if (S.productos.length && !prod(id)) delete cart[id]; });
    const ls = lineas();
    const total = ls.reduce((a, l) => a + l.cant * Number(l.p.precio || 0), 0);
    const cnt = ls.reduce((a, l) => a + l.cant, 0);
    $("#carrito-items").innerHTML = ls.map((l) => `<div class="carrito-linea">
        <div><strong>${esc(l.p.nombre)}</strong><span class="mini">${l.cant} × ${cop(l.p.precio)}</span></div>
        <div class="qty"><button class="chip" type="button" data-menos="${esc(l.p.id)}">−</button><span>${l.cant}</span><button class="chip" type="button" data-mas="${esc(l.p.id)}" ${l.cant >= Number(l.p.stock) ? "disabled" : ""}>+</button><button class="chip" type="button" data-quitar="${esc(l.p.id)}">Quitar</button></div>
      </div>`).join("") || `<p class="muted">Tu carrito está vacío.</p>`;
    $("#carrito-total").textContent = cop(total);
    $("#carrito-pagar").disabled = !ls.length;
    const badge = $("#cart-count");
    badge.hidden = !cnt; badge.textContent = String(cnt);
    const bar = $("#carrito-bar");
    if (bar) { bar.hidden = !cnt; $("#carrito-bar-n").textContent = String(cnt); $("#carrito-bar-total").textContent = cop(total); }
  }
  document.addEventListener("click", (e) => {
    const mas = e.target.closest("[data-mas]"), menos = e.target.closest("[data-menos]"), quitar = e.target.closest("[data-quitar]");
    if (!mas && !menos && !quitar) return;
    const id = (mas || menos || quitar).dataset.mas || (mas || menos || quitar).dataset.menos || (mas || menos || quitar).dataset.quitar;
    const p = prod(id);
    if (!p) return;
    const n = cart[id] || 0;
    if (mas) cart[id] = Math.min(Number(p.stock) || 0, n + 1);
    if (menos) cart[id] = Math.max(0, n - 1);
    if (quitar || !cart[id]) delete cart[id];
    saveCart(cart);
    msg("#carrito-msg", "");
    renderTienda();
  });
  $("#carrito-bar").addEventListener("click", () => $("#carrito").scrollIntoView({ behavior: "smooth", block: "start" }));
  $("#carrito-vaciar").addEventListener("click", () => { cart = {}; saveCart(cart); renderTienda(); });
  $("#carrito-pagar").addEventListener("click", async () => {
    const ls = lineas();
    if (!ls.length) return;
    const falta = ls.find((l) => l.cant > Number(l.p.stock));
    if (falta) { msg("#carrito-msg", `Solo quedan ${falta.p.stock} de ${falta.p.nombre}.`); return; }
    const items = ls.map((l) => ({ id: l.p.id, nombre: String(l.p.nombre).slice(0, 60), precio: Number(l.p.precio) || 0, cant: l.cant, ejemplo: Boolean(l.p.ejemplo) }));
    const total = items.reduce((a, i) => a + i.precio * i.cant, 0);
    const ej = items.some((i) => i.ejemplo) ? " (precio de ejemplo)" : "";
    const lista = items.map((i) => `${i.cant}× ${i.nombre}`).join(", ");
    const concepto = "Tienda: " + (lista.length > 100 - ej.length ? lista.slice(0, 97 - ej.length) + "…" : lista) + ej;
    const btn = $("#carrito-pagar");
    btn.disabled = true;
    try {
      const codigo = await crearCodigo("pedido", concepto, total, { items, total });
      cart = {}; saveCart(cart);
      try { renderTienda(); abrirPago(codigo); } catch (e2) { console.warn(e2); selectTab("pagos"); }
    } catch (err) { msg("#carrito-msg", "No se pudo crear el pedido (" + (err.code || err.message) + ")."); btn.disabled = false; }
  });

  /* ---------------- sesión ---------------- */
  async function startSession(user) {
    stop();
    S.user = user;
    let snap = null;
    try { snap = await db.collection("cuentas").doc(user.uid).get(); } catch (e) { snap = null; }
    if (!snap || !snap.exists) {
      show(false);
      msg("#socio-login-error", "Esta cuenta no es de socio. Si eres administrador, entra por el panel de administración.");
      await auth.signOut();
      return;
    }
    S.cuenta = snap.data();
    show(true);
    renderCuenta();
    $("#medida-fecha").value = hoyISO();
    $("#foto-fecha").value = hoyISO();
    selectTab((location.hash || "").slice(1) || "membresia");
    const fail = (where) => (err) => console.warn(where, err && err.code);
    S.unsubs.push(db.collection("cuentas").doc(user.uid).onSnapshot((s) => { if (s.exists) { S.cuenta = s.data(); renderCuenta(); } }, fail("cuenta")));
    S.unsubs.push(medidasCol().onSnapshot((s) => { S.medidas = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderMedidas(); }, fail("medidas")));
    S.unsubs.push(fotosCol().onSnapshot((s) => { S.fotos = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderFotos(); }, fail("fotos")));
    S.unsubs.push(db.collection("codigosPago").where("uid", "==", user.uid).onSnapshot((s) => {
      S.codigos = s.docs.map((d) => {
        const c = d.data();
        if (c.tipo === "pedido") c.ejemplo = /ejemplo/i.test(c.concepto || "") || false;
        return c;
      });
      renderCodigos();
    }, fail("codigos")));
    S.unsubs.push(db.collection("ajustesPublicos").doc("pagos").onSnapshot((s) => { S.medios = s.exists ? s.data() : {}; if (S.pagoActual) pintarPago(); }, fail("medios")));
    db.collection("perfiles").doc(user.uid).get().then((s) => { if (s.exists && s.data().correoAvisos) $("#socio-correo").value = s.data().correoAvisos; }).catch(() => {});
    S.unsubs.push(db.collection("productos").where("activo", "==", true).onSnapshot((s) => { S.productos = s.docs.map((d) => ({ id: d.id, ...d.data() })); renderTienda(); }, fail("productos")));
  }

  function authMsg(err) {
    const c = (err && err.code) || "";
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return "Usuario o contraseña incorrectos.";
    if (/too-many-requests/.test(c)) return "Demasiados intentos. Espera unos minutos.";
    if (/network/.test(c)) return "Sin conexión. Revisa tu internet.";
    if (/user-disabled/.test(c)) return "Esta cuenta está desactivada. Pregunta en recepción.";
    return "No se pudo entrar. Intenta de nuevo.";
  }

  $("#socio-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    msg("#socio-login-error", "");
    const u = normUsuario($("#socio-usuario").value);
    const p = $("#socio-clave").value;
    if (!u || !p) return;
    try {
      await init();
      await auth.signInWithEmailAndPassword(emailDe(u), p);
    } catch (err) { msg("#socio-login-error", authMsg(err)); }
  });

  $("#socio-salir").addEventListener("click", async () => {
    stop();
    try { await auth.signOut(); } catch (e) {}
    $("#socio-login-form").reset();
  });

  $("#socio-correo-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = $("#socio-correo").value.trim().toLowerCase();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { msg("#socio-correo-msg", "Ese correo no parece válido."); return; }
    try {
      await db.collection("perfiles").doc(S.user.uid).set({ correoAvisos: v, actualizadoEn: ts() }, { merge: true });
      msg("#socio-correo-msg", v ? "Correo guardado." : "Correo borrado.", true);
    } catch (err) { msg("#socio-correo-msg", "No se pudo guardar (" + (err.code || err.message) + ")."); }
  });

  $("#socio-clave-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const actual = $("#clave-actual").value;
    const nueva = $("#clave-nueva").value;
    const nueva2 = $("#clave-nueva2").value;
    if (nueva.length < 6) { msg("#socio-clave-msg", "La nueva contraseña debe tener al menos 6 caracteres."); return; }
    if (nueva !== nueva2) { msg("#socio-clave-msg", "Las dos contraseñas nuevas no coinciden."); return; }
    const user = auth.currentUser;
    if (!user) return;
    try {
      const cred = firebase.auth.EmailAuthProvider.credential(user.email, actual);
      await user.reauthenticateWithCredential(cred);
      await user.updatePassword(nueva);
      $("#socio-clave-form").reset();
      msg("#socio-clave-msg", "Contraseña cambiada.", true);
    } catch (err) {
      const c = (err && err.code) || "";
      if (/invalid-credential|wrong-password/.test(c)) msg("#socio-clave-msg", "La contraseña actual no es correcta.");
      else if (/weak-password/.test(c)) msg("#socio-clave-msg", "La nueva contraseña es muy débil.");
      else msg("#socio-clave-msg", "No se pudo cambiar la contraseña. Intenta de nuevo.");
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".admin-modal").forEach((m) => { if (!m.hidden) closeModal(m); }); });

  (async () => {
    try {
      await init();
      auth.onAuthStateChanged((user) => {
        if (!user) { stop(); S.user = null; show(false); return; }
        startSession(user);
      });
    } catch (e) {
      msg("#socio-login-error", "No se pudo cargar. Revisa tu conexión.");
    }
  })();
})();
