/* Panel de membresías.
   - Sin configuración de Firebase: modo local (localStorage) con acceso de admin-config.js.
   - Con configuración: login real (Firebase Auth, correo y contraseña) y datos en Firestore
     en tiempo real (miembros, pagos, config/general, vencimientos). */
(function () {
  const L = window.PFAdminLogic;
  const ACCESS = window.PF_ADMIN_ACCESS || {};
  /* ?modo=local fuerza el modo local aunque haya configuración (útil mientras no exista el primer admin). */
  const FB = typeof window.PF_firebaseEnabled === "function" && window.PF_firebaseEnabled()
    && !/[?&]modo=local(&|$)/.test(location.search);
  const SESSION = "pf-ibague-admin-sesion-v1";
  const STORE = "pf-ibague-admin-socios-v1";
  const CFG_STORE = "pf-ibague-admin-config-v1";
  const MIGRADO = "pf-ibague-admin-migrado-v1";

  const DEMO_MEMBERS = [
    { id: "demo-m01", nombre: "Zulma Herrera",   telefono: "317 555 0101", correo: "zulma@demo.local",   plan: "Full",   valor: 90000,  vence: "2027-01-01", pagos: [{ id: "demo-p01", monto: 90000,  fecha: "2026-12-01", metodo: "Nequi", extendio: true }] },
    { id: "demo-m02", nombre: "Andrés Molina",   telefono: "310 555 0102", correo: "",                    plan: "Básico", valor: 80000,  vence: "2026-12-05", pagos: [{ id: "demo-p02", monto: 80000,  fecha: "2026-11-05", metodo: "Efectivo", extendio: true }] },
    { id: "demo-m03", nombre: "Camila Rojas",    telefono: "312 555 0103", correo: "camila@demo.local",  plan: "Básico", valor: 80000,  vence: "2026-11-20", pagos: [{ id: "demo-p03", monto: 80000,  fecha: "2026-10-20", metodo: "Transferencia", extendio: true }] },
    { id: "demo-m04", nombre: "Juan Pablo Díaz", telefono: "315 555 0104", correo: "",                    plan: "Pareja", valor: 120000, vence: "2027-01-02", pagos: [{ id: "demo-p04", monto: 120000, fecha: "2026-12-02", metodo: "Transferencia", extendio: true }] },
    { id: "demo-m05", nombre: "Laura Méndez",    telefono: "318 555 0105", correo: "laura@demo.local",   plan: "Full",   valor: 90000,  vence: "2026-12-08", pagos: [{ id: "demo-p05", monto: 90000,  fecha: "2026-11-08", metodo: "Nequi", extendio: true }] },
    { id: "demo-m06", nombre: "Sebastián Cruz",  telefono: "300 555 0106", correo: "",                    plan: "Básico", valor: 80000,  vence: "2027-01-03", pagos: [{ id: "demo-p06", monto: 80000,  fecha: "2026-12-03", metodo: "Efectivo", extendio: true }] },
    { id: "demo-m07", nombre: "Natalia Vargas",  telefono: "301 555 0107", correo: "natalia@demo.local", plan: "Full",   valor: 90000,  vence: "2026-12-30", pagos: [{ id: "demo-p07", monto: 90000,  fecha: "2026-11-30", metodo: "Daviplata", extendio: true }] },
    { id: "demo-m08", nombre: "Óscar Beltrán",   telefono: "304 555 0108", correo: "",                    plan: "Básico", valor: 80000,  vence: "2026-11-28", pagos: [{ id: "demo-p08", monto: 80000,  fecha: "2026-10-28", metodo: "Efectivo", extendio: true }] },
    { id: "demo-m09", nombre: "Valentina Gil",   telefono: "320 555 0109", correo: "",                    plan: "Pareja", valor: 120000, vence: "2026-12-10", pagos: [{ id: "demo-p09", monto: 120000, fecha: "2026-11-10", metodo: "Tarjeta", extendio: true }] },
    { id: "demo-m10", nombre: "Mateo Rincón",    telefono: "321 555 0110", correo: "mateo@demo.local",   plan: "Full",   valor: 90000,  vence: "2026-12-01", pagos: [{ id: "demo-p10", monto: 90000,  fecha: "2026-11-01", metodo: "Nequi", extendio: true }] }
  ];
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function uid(prefix) {
    return prefix + "-" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const isoOf = L.isoOf;
  const parseISO = L.parseISO;
  function cop(n) { return "$\u00a0" + Number(n || 0).toLocaleString("es-CO") + " COP"; }
  function fmtFecha(iso) {
    const d = parseISO(iso);
    if (!d) return "—";
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function note(text) {
    const el = $("#admin-toast-line");
    if (el) el.textContent = text || "";
  }
  const estadoDe = (vence) => L.estadoDe(vence, STATE.config);
  const addMonth = (vence) => L.addMonth(vence, STATE.config);

  /* ---------- estado en memoria (lo que pinta render) ---------- */
  const STATE = { members: [], pagos: [], config: L.normalizeConfig(), demo: false };

  /* ============================================================
   *  Backend local (localStorage)
   * ============================================================ */
  function emptyStore() { return { version: 1, demo: false, members: [] }; }
  function normalize(raw) {
    const st = emptyStore();
    if (!raw || typeof raw !== "object") return st;
    st.demo = Boolean(raw.demo);
    const list = Array.isArray(raw.members) ? raw.members : (Array.isArray(raw.socios) ? raw.socios : []);
    st.members = list.map((m) => ({
      id: m.id || uid("m"),
      nombre: String(m.nombre || "").trim(),
      telefono: String(m.telefono || m.contacto || "").trim(),
      correo: String(m.correo || "").trim(),
      plan: String(m.plan || "Básico"),
      valor: Number(m.valor) || 0,
      vence: m.vence || "",
      inicio: m.inicio || "",
      notas: String(m.notas || ""),
      pagos: Array.isArray(m.pagos) ? m.pagos.map((p) => ({
        id: p.id || uid("p"),
        monto: Number(p.monto) || 0,
        fecha: p.fecha || "",
        metodo: p.metodo || "Otro",
        extendio: Boolean(p.extendio)
      })) : []
    })).filter((m) => m.nombre);
    return st;
  }
  /* seed=true: la primera vez en modo local se crea la demostración. */
  function loadStore(seed) {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) {
        if (!seed) return emptyStore();
        const seeded = { version: 1, demo: true, members: DEMO_MEMBERS.map((m) => JSON.parse(JSON.stringify(m))) };
        saveStore(seeded);
        return seeded;
      }
      return normalize(JSON.parse(raw));
    } catch { return emptyStore(); }
  }
  function saveStore(st) { localStorage.setItem(STORE, JSON.stringify(st)); }
  function loadLocalConfig() {
    try { return L.normalizeConfig(JSON.parse(localStorage.getItem(CFG_STORE))); }
    catch { return L.normalizeConfig(); }
  }

  function refreshLocal() {
    const st = loadStore(true);
    STATE.demo = st.demo;
    STATE.members = st.members;
    STATE.pagos = [];
    st.members.forEach((m) => (m.pagos || []).forEach((p) => {
      STATE.pagos.push({ id: p.id, miembroId: m.id, nombre: m.nombre, monto: p.monto, fecha: p.fecha, metodo: p.metodo, extendio: p.extendio });
    }));
    STATE.config = loadLocalConfig();
  }

  const localBackend = {
    async saveMember(data) {
      const st = loadStore(true);
      const i = st.members.findIndex((m) => m.id === data.id);
      if (i >= 0) st.members[i] = { ...st.members[i], ...data };
      else st.members.push(data);
      st.demo = st.demo && st.members.some((m) => String(m.id).startsWith("demo-"));
      saveStore(st);
    },
    async deleteMember(id) {
      const st = loadStore(true);
      st.members = st.members.filter((m) => m.id !== id);
      if (!st.members.some((m) => String(m.id).startsWith("demo-"))) st.demo = false;
      saveStore(st);
    },
    async addPago(socioId, pago, extender) {
      const st = loadStore(true);
      const m = st.members.find((x) => x.id === socioId);
      if (!m) return null;
      m.pagos = m.pagos || [];
      m.pagos.push({ id: pago.id, monto: pago.monto, fecha: pago.fecha, metodo: pago.metodo, extendio: extender });
      m.pagos.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
      if (extender) m.vence = addMonth(m.vence);
      st.demo = st.demo && st.members.some((x) => String(x.id).startsWith("demo-"));
      saveStore(st);
      return m.vence;
    },
    async saveConfig(cfg) {
      localStorage.setItem(CFG_STORE, JSON.stringify(cfg));
    }
  };

  /* ============================================================
   *  Backend Firebase (Auth + Firestore, tiempo real)
   * ============================================================ */
  let fbReady = null, auth = null, db = null, unsubs = [], fbUser = null;
  const SDK = "https://www.gstatic.com/firebasejs/10.14.1";
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res;
      s.onerror = () => rej(new Error("No se pudo cargar " + src));
      document.head.appendChild(s);
    });
  }
  function fbInit() {
    if (fbReady) return fbReady;
    fbReady = (async () => {
      await loadScript(SDK + "/firebase-app-compat.js");
      await loadScript(SDK + "/firebase-auth-compat.js");
      await loadScript(SDK + "/firebase-firestore-compat.js");
      const c = window.PF_FIREBASE_CONFIG;
      firebase.initializeApp({
        apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId,
        storageBucket: c.storageBucket, messagingSenderId: c.messagingSenderId, appId: c.appId
      });
      auth = firebase.auth();
      db = firebase.firestore();
      /* Solo para pruebas con el emulador (nunca se define en producción). */
      const emu = window.PF_FIREBASE_EMULATOR;
      if (emu) {
        auth.useEmulator("http://" + emu.host + ":" + emu.authPort, { disableWarnings: true });
        db.useEmulator(emu.host, emu.firestorePort);
      }
    })();
    return fbReady;
  }
  const ts = () => firebase.firestore.FieldValue.serverTimestamp();

  function memberFromDoc(id, d) {
    return {
      id, nombre: d.nombre || "", telefono: d.telefono || "", correo: d.correo || "",
      plan: d.plan || "Básico", valor: Number(d.valorMensual) || 0,
      vence: d.fechaVencimiento || "", inicio: d.fechaInicio || "", notas: d.notas || "", pagos: [],
      usuario: d.usuario || "", authUid: d.authUid || ""
    };
  }
  function memberToDoc(m, isNew) {
    const doc = {
      nombre: m.nombre, telefono: m.telefono, correo: m.correo, plan: m.plan,
      valorMensual: Number(m.valor) || 0, fechaInicio: m.inicio || "",
      fechaVencimiento: m.vence, estadoPago: estadoDe(m.vence).id,
      notas: m.notas || "", actualizadoEn: ts()
    };
    if (isNew) doc.creadoEn = ts();
    return doc;
  }
  function venDoc(nombre, vence) {
    return { ...L.docVencimiento(nombre, vence), actualizadoEn: ts() };
  }
  /* Escribe (o borra) la consulta pública vencimientos/{hash} de un socio. */
  async function syncVencimiento(batch, prevTel, m) {
    const prevOk = L.telValido(prevTel);
    const nowOk = m && L.telValido(m.telefono);
    if (prevOk && (!nowOk || L.normTel(prevTel) !== L.normTel(m.telefono))) {
      batch.delete(db.collection("vencimientos").doc(await L.hashTel(prevTel)));
    }
    if (nowOk) {
      batch.set(db.collection("vencimientos").doc(await L.hashTel(m.telefono)), venDoc(m.nombre, m.vence));
    }
  }
  async function commitChunks(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = db.batch();
      ops.slice(i, i + 400).forEach((fn) => fn(batch));
      await batch.commit();
    }
  }
  const memberById = (id) => STATE.members.find((m) => m.id === id) || null;

  const fbBackend = {
    async saveMember(data) {
      const prev = memberById(data.id);
      const batch = db.batch();
      batch.set(db.collection("miembros").doc(data.id), memberToDoc(data, !prev), { merge: true });
      await syncVencimiento(batch, prev && prev.telefono, data);
      await batch.commit();
    },
    async deleteMember(id) {
      const prev = memberById(id);
      const batch = db.batch();
      batch.delete(db.collection("miembros").doc(id));
      if (prev) await syncVencimiento(batch, prev.telefono, null);
      await batch.commit();
    },
    async addPago(socioId, pago, extender) {
      const m = memberById(socioId);
      if (!m) return null;
      const nuevaFecha = extender ? addMonth(m.vence) : m.vence;
      const batch = db.batch();
      batch.set(db.collection("pagos").doc(pago.id), {
        miembroId: m.id, nombreMiembro: m.nombre, monto: pago.monto, fecha: pago.fecha,
        metodo: pago.metodo, extendioVencimiento: extender,
        registradoPor: (fbUser && fbUser.email) || "", creadoEn: ts()
      });
      const upd = { fechaVencimiento: nuevaFecha, estadoPago: estadoDe(nuevaFecha).id, actualizadoEn: ts() };
      batch.update(db.collection("miembros").doc(m.id), upd);
      await syncVencimiento(batch, m.telefono, { ...m, vence: nuevaFecha });
      await batch.commit();
      return nuevaFecha;
    },
    async saveConfig(cfg) {
      await db.collection("config").doc("general").set({ ...cfg, actualizadoEn: ts() }, { merge: true });
    }
  };
  const backend = FB ? fbBackend : localBackend;

  function stopListening() { unsubs.forEach((u) => { try { u(); } catch {} }); unsubs = []; }
  function listenFirestore() {
    stopListening();
    const fail = (err) => {
      console.warn("Firestore:", err);
      note(err && err.code === "permission-denied"
        ? "Sin permiso: tu cuenta no está en la colección admins o las reglas no están publicadas."
        : "No se pudo leer Firestore. Revisa la conexión.");
    };
    let rawM = [], rawP = [];
    const rebuild = () => {
      const byId = {};
      STATE.members = rawM.map((d) => { const m = memberFromDoc(d.id, d.data()); byId[m.id] = m; return m; });
      STATE.pagos = rawP.map((d) => {
        const p = d.data();
        const row = { id: d.id, miembroId: p.miembroId, nombre: p.nombreMiembro || (byId[p.miembroId] || {}).nombre || "—", monto: Number(p.monto) || 0, fecha: p.fecha || "", metodo: p.metodo || "Otro", extendio: Boolean(p.extendioVencimiento) };
        if (byId[p.miembroId]) byId[p.miembroId].pagos.push(row);
        return row;
      });
      STATE.members.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      render();
    };
    unsubs.push(db.collection("miembros").onSnapshot((s) => { rawM = s.docs; rebuild(); }, fail));
    unsubs.push(db.collection("pagos").onSnapshot((s) => { rawP = s.docs; rebuild(); }, fail));
    unsubs.push(db.collection("config").doc("general").onSnapshot((s) => {
      STATE.config = L.normalizeConfig(s.exists ? s.data() : null);
      render();
    }, fail));
  }

  /* ============================================================
   *  UI
   * ============================================================ */
  function showPanel(on) {
    $("#admin-login")?.classList.toggle("hidden", on);
    $("#admin-panel")?.classList.toggle("hidden", !on);
  }
  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    document.body.classList.add("modal-open");
  }
  function closeModal(id) {
    const m = typeof id === "string" ? document.getElementById(id) : id;
    if (!m) return;
    m.hidden = true;
    if (![...$$(".admin-modal")].some((x) => !x.hidden)) document.body.classList.remove("modal-open");
  }
  const getMember = memberById;
  const logged = () => { try { return sessionStorage.getItem(SESSION) === "ok"; } catch { return false; } };

  const normBusca = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  function render() {
    const cfg = STATE.config;
    const banner = $("#demo-banner");
    if (banner) banner.hidden = FB || !STATE.demo;
    const btnDemo = $("#btn-limpiar-demo");
    if (btnDemo) btnDemo.hidden = FB || !STATE.demo;
    const modo = $("#admin-modo");
    if (modo) {
      modo.className = "muted";
      modo.textContent = FB
        ? "Conectado a Firebase · los cambios se sincronizan en tiempo real."
        : "Modo local: los datos se guardan solo en este navegador. Firebase aún no está configurado (firebase-config.js).";
    }
    const sub = $("#kpi-porvencer-sub");
    if (sub) sub.textContent = `En ${cfg.diasAlertaVencimiento} días o menos`;
    syncConfigForm();
    syncMigrateButton();

    const rows = STATE.members.map((m) => ({ ...m, est: estadoDe(m.vence) }));
    const alDia = rows.filter((r) => r.est.id === "al-dia");
    const porVencer = rows.filter((r) => r.est.id === "por-vencer");
    const vencidos = rows.filter((r) => r.est.id === "vencido");
    const mes = today().getMonth();
    const year = today().getFullYear();
    const cobrados = STATE.pagos.filter((p) => {
      const d = parseISO(p.fecha);
      return d && d.getMonth() === mes && d.getFullYear() === year;
    }).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    const total = cobrados.reduce((a, p) => a + (Number(p.monto) || 0), 0);

    $("#kpi-total").textContent = cop(total);
    $("#kpi-total-sub").textContent = cobrados.length + (cobrados.length === 1 ? " pago recibido este mes" : " pagos recibidos este mes");
    $("#kpi-aldia").textContent = String(alDia.length);
    $("#kpi-porvencer").textContent = String(porVencer.length);
    $("#kpi-vencidos").textContent = String(vencidos.length);

    const alertas = [...porVencer, ...vencidos].sort((a, b) => a.est.days - b.est.days);
    const box = $("#admin-alertas");
    if (!alertas.length) {
      box.innerHTML = "<p class='muted'>No hay vencimientos próximos ni membresías vencidas.</p>";
    } else {
      box.innerHTML = alertas.map((r) => {
        const txt = r.est.days < 0
          ? `Venció hace ${Math.abs(r.est.days)} día${Math.abs(r.est.days) === 1 ? "" : "s"} (${fmtFecha(r.vence)})`
          : r.est.days === 0
            ? "Vence hoy"
            : `Vence en ${r.est.days} día${r.est.days === 1 ? "" : "s"} (${fmtFecha(r.vence)})`;
        return `<div class="alert-row ${r.est.id}"><strong>${esc(r.nombre)}</strong><span>${txt} · ${cop(r.valor)}</span></div>`;
      }).join("");
    }

    $("#tabla-pagos").innerHTML = cobrados.map((p) =>
      `<tr><td>${esc(p.nombre)}</td><td>${fmtFecha(p.fecha)}</td><td>${esc(p.metodo)}</td><td>${cop(p.monto)}</td></tr>`
    ).join("") || `<tr><td colspan="4">Todavía no hay pagos registrados este mes.</td></tr>`;

    const filtro = ($("#filtro-estado")?.value) || "todos";
    const q = normBusca(($("#buscar-socio")?.value) || "");
    const qd = q.replace(/\D/g, "");
    const shown = rows.filter((r) => (filtro === "todos" || r.est.id === filtro)
      && (!q || normBusca(`${r.nombre} ${r.telefono} ${r.usuario}`).includes(q)
        || (qd.length >= 3 && String(r.telefono).replace(/\D/g, "").includes(qd))));
    $("#tabla-miembros").innerHTML = shown.map((r) => {
      const plazo = r.est.days < 0 ? `Hace ${Math.abs(r.est.days)} d` : r.est.days === 0 ? "Hoy" : `En ${r.est.days} d`;
      const mail = r.correo ? `<div class="mini">${esc(r.correo)}</div>` : "";
      return `<tr data-id="${esc(r.id)}">
        <td>${esc(r.nombre)}</td>
        <td>${esc(r.telefono)}${mail}</td>
        <td class="usuario-cell">${r.usuario ? `<code>${esc(r.usuario)}</code>` : `<span class="muted">—</span>`}</td>
        <td>${esc(r.plan)}</td>
        <td>${fmtFecha(r.vence)}</td>
        <td>${cop(r.valor)}</td>
        <td><span class="st-pill ${r.est.id}">${r.est.label} · ${plazo}</span></td>
        <td class="acciones">
          <button type="button" class="chip" data-act="editar" data-id="${esc(r.id)}">Editar</button>
          <button type="button" class="chip" data-act="pago" data-id="${esc(r.id)}">Pago</button>
          <button type="button" class="chip" data-act="pagado" data-id="${esc(r.id)}">Marcar pagado</button>
          ${r.authUid ? `<button type="button" class="chip" data-act="reset" data-id="${esc(r.id)}">Clave</button>` : ""}
          <button type="button" class="chip" data-act="borrar" data-id="${esc(r.id)}">Eliminar</button>
        </td>
      </tr>`;
    }).join("") || `<tr><td colspan="8">No hay socios todavía. Toca «Agregar socio» para empezar.</td></tr>`;
  }

  /* ---------- Restablecer contraseña de un socio (solicitud cifrada) ---------- */
  const RESET_PUB = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmm5TRJA9tYSYgZOiIre0
0hYokeXAL+NH8FrRSrS044/nJBjSZ/o0rUglmbmA2zBglq0eXZnfCX70t8GJyQEr
ii9HCe0wUXhKWXtT9+t+WAMnBuN5e2yxSbPctGg+Xt6ulpkc0KA2TyDnDVFnQFtn
XilKZ0UaSqqyRIFw6cOv0XyFQKd6qlKTctvDb9KiONnjkoBg/DQcXOZR5lYlx9Og
hmQUgHgYknreiIeGU2g79NJgvmpc5Zc47+/RDSzDzTAT1x6kUCgybgrLOWUBL9fU
0muuUpqQpHkVDPjkny/tpUvj3asVaeQdNJUeCRy3lrbVD1j0b3ebiPzySmNFokhJ
lQIDAQAB
-----END PUBLIC KEY-----`;
  $("#buscar-socio")?.addEventListener("input", () => render());
  let resetTarget = null;
  function genPassword() {
    const abc = "abcdefghjkmnpqrstuvwxyz23456789";
    const buf = new Uint32Array(8);
    crypto.getRandomValues(buf);
    return Array.from(buf, (n) => abc[n % abc.length]).join("");
  }
  function pemToBuf(pem) {
    const b64 = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  async function encryptForReset(text) {
    const key = await crypto.subtle.importKey("spki", pemToBuf(RESET_PUB), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
    const ct = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, new TextEncoder().encode(text));
    let bin = "";
    new Uint8Array(ct).forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function resetMsg(t, err) {
    const el = $("#reset-msg");
    if (!el) return;
    el.hidden = !t;
    el.textContent = t || "";
    el.classList.toggle("ok", !err);
  }
  async function openReset(id) {
    const m = getMember(id);
    if (!m || !m.authUid) return;
    resetTarget = m;
    $("#reset-socio").textContent = m.nombre;
    $("#reset-usuario").textContent = m.usuario || "—";
    $("#reset-pass").value = genPassword();
    resetMsg("");
    $("#reset-pending").hidden = true;
    openModal("modal-reset");
    if (FB && db) {
      try {
        const snap = await db.collection("reseteos").doc(m.authUid).get();
        if (snap.exists && snap.data().estado === "pendiente") {
          $("#reset-pending").hidden = false;
          const t = snap.data().solicitadoEn;
          $("#reset-pending-date").textContent = t && t.toDate ? t.toDate().toLocaleString("es-CO") : "";
        }
      } catch (e) {}
    }
  }
  $("#reset-gen")?.addEventListener("click", () => { $("#reset-pass").value = genPassword(); });
  $("#reset-copy")?.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#reset-pass").value); resetMsg("Copiada."); }
    catch (e) { resetMsg("No se pudo copiar.", true); }
  });
  $("#reset-save")?.addEventListener("click", async () => {
    const m = resetTarget;
    if (!m || !FB || !db) { resetMsg("Solo disponible con Firebase.", true); return; }
    try {
      const cifrada = await encryptForReset($("#reset-pass").value);
      await db.collection("reseteos").doc(m.authUid).set({
        miembroId: m.id, usuario: m.usuario || "", authUid: m.authUid,
        claveCifrada: cifrada, estado: "pendiente",
        solicitadoPor: (fbUser && fbUser.email) || "", solicitadoEn: ts()
      });
      resetMsg("Solicitud guardada. Entrégale esta contraseña al socio cuando se confirme que quedó aplicada.");
    } catch (err) {
      resetMsg("No se pudo guardar: " + (err.code || err.message), true);
    }
  });

  /* Ajustes (config/general) */
  function syncConfigForm() {
    const c = STATE.config;
    const f = $("#form-config");
    if (!f || f.contains(document.activeElement)) return;
    $("#cfg-dias").value = c.diasAlertaVencimiento;
    $("#cfg-modo").value = c.modoMes;
    $("#cfg-duracion").value = c.duracionMesDias;
    $("#cfg-duracion").disabled = c.modoMes !== "dias";
    $("#cfg-valor").value = c.valorMensualPorDefecto;
  }
  $("#cfg-modo")?.addEventListener("change", () => {
    $("#cfg-duracion").disabled = $("#cfg-modo").value !== "dias";
  });
  $("#form-config")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cfg = L.normalizeConfig({
      diasAlertaVencimiento: $("#cfg-dias").value,
      modoMes: $("#cfg-modo").value,
      duracionMesDias: $("#cfg-duracion").value,
      valorMensualPorDefecto: $("#cfg-valor").value
    });
    try {
      await backend.saveConfig(cfg);
      if (!FB) { refreshLocal(); render(); }
      note("Ajustes guardados.");
    } catch (err) { note("No se pudieron guardar los ajustes: " + (err.code || err.message)); }
  });

  /* Migración única localStorage → Firestore */
  function peekLocalMembers() {
    return loadStore(false).members;
  }
  function syncMigrateButton() {
    const b = $("#btn-migrar");
    if (!b) return;
    b.hidden = !FB || !peekLocalMembers().length;
    const imp = $("#btn-importar")?.closest("label");
    if (imp) imp.hidden = FB;
    const exp = $("#btn-exportar");
    if (exp) exp.hidden = false;
  }
  $("#btn-migrar")?.addEventListener("click", async () => {
    if (!FB) return;
    const st = loadStore(false);
    let list = st.members.filter((m) => !String(m.id).startsWith("demo-"));
    if (!list.length) {
      if (!confirm("Solo hay socios de demostración en este navegador. ¿Copiarlos de todos modos a Firestore (para probar)?")) return;
      list = st.members;
    } else if (!confirm(`Se copiarán ${list.length} socio(s) y sus pagos de este navegador a Firestore. Si ya existen, se actualizan sin duplicar. ¿Continuar?`)) return;
    note("Migrando…");
    try {
      const ops = [];
      let nPagos = 0;
      for (const m of list) {
        const ref = db.collection("miembros").doc(m.id);
        const doc = memberToDoc(m, true);
        ops.push((b2) => b2.set(ref, doc, { merge: true }));
        if (L.telValido(m.telefono)) {
          const h = await L.hashTel(m.telefono);
          const v = venDoc(m.nombre, m.vence);
          ops.push((b2) => b2.set(db.collection("vencimientos").doc(h), v));
        }
        (m.pagos || []).forEach((p) => {
          nPagos++;
          const pd = {
            miembroId: m.id, nombreMiembro: m.nombre, monto: p.monto, fecha: p.fecha,
            metodo: p.metodo, extendioVencimiento: Boolean(p.extendio),
            registradoPor: (fbUser && fbUser.email) || "migración", creadoEn: ts()
          };
          ops.push((b2) => b2.set(db.collection("pagos").doc(p.id), pd, { merge: true }));
        });
      }
      await commitChunks(ops);
      try { localStorage.setItem(MIGRADO, new Date().toISOString()); } catch {}
      note(`Migración lista: ${list.length} socio(s) y ${nPagos} pago(s) en Firestore.`);
    } catch (err) {
      note("La migración falló: " + (err.code || err.message));
    }
  });

  /* Modales */
  function openSocio(id) {
    const form = $("#form-socio");
    form.reset();
    $("#socio-id").value = "";
    $("#socio-titulo").textContent = "Nuevo socio";
    if (id) {
      const m = getMember(id);
      if (!m) return;
      $("#socio-titulo").textContent = "Editar socio";
      $("#socio-id").value = m.id;
      $("#socio-nombre").value = m.nombre;
      $("#socio-telefono").value = m.telefono;
      $("#socio-correo").value = m.correo;
      const sel = $("#socio-plan");
      if (![...sel.options].some((o) => o.value === m.plan)) {
        const opt = document.createElement("option");
        opt.value = m.plan; opt.textContent = m.plan; sel.appendChild(opt);
      }
      sel.value = m.plan;
      $("#socio-valor").value = m.valor;
      $("#socio-inicio").value = m.inicio || "";
      $("#socio-vence").value = m.vence;
      $("#socio-notas").value = m.notas || "";
    } else {
      $("#socio-inicio").value = isoOf(today());
      $("#socio-vence").value = isoOf(today());
      $("#socio-valor").value = STATE.config.valorMensualPorDefecto;
    }
    openModal("modal-socio");
    $("#socio-nombre")?.focus();
  }

  function openPago(id) {
    const m = getMember(id);
    if (!m) return;
    $("#pago-socio-id").value = m.id;
    $("#pago-titulo").textContent = "Registrar pago";
    $("#pago-socio-nombre").textContent = `${m.nombre} · vence ${fmtFecha(m.vence)} · ${cop(m.valor)}`;
    $("#pago-monto").value = m.valor;
    $("#pago-fecha").value = isoOf(today());
    $("#pago-metodo").value = "Efectivo";
    $("#pago-extender").checked = true;
    const hist = (m.pagos || []).slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    $("#pago-historial").innerHTML = hist.map((p) =>
      `<tr><td>${fmtFecha(p.fecha)}</td><td>${esc(p.metodo)}</td><td>${cop(p.monto)}</td><td>${p.extendio ? "Extendió 1 mes" : ""}</td></tr>`
    ).join("") || `<tr><td colspan="4">Sin pagos registrados todavía.</td></tr>`;
    openModal("modal-pago");
    $("#pago-monto")?.focus();
  }

  let pendingDelete = null;

  /* ---------- acceso ---------- */
  function authMessage(err) {
    const c = (err && err.code) || "";
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return "Correo o contraseña incorrectos.";
    if (c === "auth/too-many-requests") return "Demasiados intentos. Espera unos minutos.";
    if (c === "auth/network-request-failed") return "Sin conexión con Firebase.";
    return "No se pudo iniciar sesión (" + (c || (err && err.message) || "error") + ").";
  }
  function loginError(text) {
    const err = $("#login-error");
    if (!err) return;
    err.hidden = !text;
    err.textContent = text || "";
  }

  function setupLoginUI() {
    const intro = $("#login-intro");
    const label = $("label[for='admin-user']");
    const input = $("#admin-user");
    const pass = $("#admin-pass");
    if (FB) {
      if (intro) intro.textContent = "Membresías del templo. Entra con tu correo y contraseña de administrador (Firebase). Los datos se guardan en la nube y se actualizan en tiempo real.";
      if (label) label.textContent = "Correo";
      if (input) { input.type = "email"; input.name = "correo"; input.autocomplete = "email"; }
      if (pass) pass.autocomplete = "current-password";
    } else {
      const aviso = $("#login-modo");
      if (aviso) {
        aviso.hidden = false;
        aviso.textContent = "Modo local/demo: Firebase todavía no está configurado, así que este acceso es solo una barrera visual y los datos viven únicamente en este navegador.";
      }
    }
  }

  async function startFirebaseAuth() {
    try {
      await fbInit();
    } catch (err) {
      loginError("No se pudo cargar Firebase. Revisa la conexión y la configuración.");
      return;
    }
    auth.onAuthStateChanged(async (user) => {
      stopListening();
      fbUser = null;
      if (!user) { showPanel(false); return; }
      try {
        const adm = await db.collection("admins").doc(user.uid).get();
        if (!adm.exists) {
          loginError("Esta cuenta no tiene permiso de administrador. Pide que añadan tu uid (" + user.uid + ") en la colección admins.");
          await auth.signOut();
          return;
        }
      } catch (err) {
        loginError("No se pudo comprobar el permiso de administrador (" + (err.code || err.message) + "). ¿Están publicadas las reglas?");
        await auth.signOut();
        return;
      }
      fbUser = user;
      loginError("");
      showPanel(true);
      render();
      listenFirestore();
    });
  }

  $("#admin-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const u = ($("#admin-user")?.value || "").trim();
    const p = $("#admin-pass")?.value || "";
    if (FB) {
      try {
        loginError("");
        await fbInit();
        await auth.signInWithEmailAndPassword(u, p);
      } catch (err) { loginError(authMessage(err)); }
      return;
    }
    if (u === ACCESS.usuario && p === ACCESS.contrasena) {
      try { sessionStorage.setItem(SESSION, "ok"); } catch {}
      loginError("");
      refreshLocal();
      showPanel(true);
      render();
    } else {
      loginError("Usuario o contraseña incorrectos.");
    }
  });
  $("#admin-salir")?.addEventListener("click", async () => {
    if (FB) {
      try { await auth.signOut(); } catch {}
    } else {
      try { sessionStorage.removeItem(SESSION); } catch {}
      showPanel(false);
    }
    $("#admin-form")?.reset();
  });
  $("#filtro-estado")?.addEventListener("change", render);
  $("#btn-nuevo")?.addEventListener("click", () => openSocio(null));

  async function afterWrite() {
    if (!FB) refreshLocal();
    render();
  }

  $("#form-socio")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("#socio-id").value || uid("m");
    const prev = getMember(id);
    const data = {
      id,
      nombre: $("#socio-nombre").value.trim(),
      telefono: $("#socio-telefono").value.trim(),
      correo: $("#socio-correo").value.trim(),
      plan: $("#socio-plan").value,
      valor: Number($("#socio-valor").value) || 0,
      inicio: $("#socio-inicio").value || "",
      vence: $("#socio-vence").value,
      notas: $("#socio-notas").value.trim(),
      pagos: prev ? prev.pagos : []
    };
    try {
      await backend.saveMember(data);
      closeModal("modal-socio");
      await afterWrite();
      note(prev ? "Socio actualizado." : "Socio agregado.");
    } catch (err) { note("No se pudo guardar: " + (err.code || err.message)); }
  });

  $("#form-pago")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const socioId = $("#pago-socio-id").value;
    const extender = $("#pago-extender").checked;
    const pago = {
      id: uid("p"),
      monto: Number($("#pago-monto").value) || 0,
      fecha: $("#pago-fecha").value,
      metodo: $("#pago-metodo").value
    };
    try {
      const vence = await backend.addPago(socioId, pago, extender);
      closeModal("modal-pago");
      await afterWrite();
      note(vence ? `Pago registrado${extender ? ". Nueva fecha de vencimiento: " + fmtFecha(vence) : "."}` : "No se pudo registrar el pago.");
    } catch (err) { note("No se pudo registrar el pago: " + (err.code || err.message)); }
  });

  document.addEventListener("click", async (e) => {
    const closer = e.target.closest("[data-close-modal]");
    if (closer) closeModal(closer.dataset.closeModal);
    if (e.target.classList.contains("admin-modal")) closeModal(e.target);
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (act === "reset") openReset(id);
    if (act === "editar") openSocio(id);
    if (act === "pago") openPago(id);
    if (act === "pagado") {
      const m = getMember(id);
      if (!m) return;
      try {
        const vence = await backend.addPago(id, { id: uid("p"), monto: m.valor, fecha: isoOf(today()), metodo: "Efectivo" }, true);
        await afterWrite();
        note(vence ? `Marcado como pagado. Vence el ${fmtFecha(vence)}.` : "");
      } catch (err) { note("No se pudo registrar el pago: " + (err.code || err.message)); }
    }
    if (act === "borrar") {
      pendingDelete = id;
      const m = getMember(id);
      $("#borrar-texto").textContent = m
        ? (FB
          ? `Se eliminará a ${m.nombre}. Sus pagos quedan en el registro de pagos. Esta acción no se puede deshacer.`
          : `Se eliminará a ${m.nombre} y su historial de pagos en este navegador. Esta acción no se puede deshacer.`)
        : "Se borrarán los datos de este socio.";
      openModal("modal-borrar");
    }
  });
  $("#borrar-confirmar")?.addEventListener("click", async () => {
    if (pendingDelete) {
      const m = getMember(pendingDelete);
      try {
        await backend.deleteMember(pendingDelete);
        await afterWrite();
        note(m ? `${m.nombre} fue eliminado.` : "Socio eliminado.");
      } catch (err) { note("No se pudo eliminar: " + (err.code || err.message)); }
      pendingDelete = null;
    }
    closeModal("modal-borrar");
  });

  $("#btn-limpiar-demo")?.addEventListener("click", () => {
    if (FB || !loadStore(true).demo) return;
    if (!confirm("Se borrarán los 10 socios de demostración y quedarás con la lista vacía. ¿Seguro?")) return;
    saveStore(emptyStore());
    refreshLocal();
    render();
    note("Demostración borrada. Ya puedes agregar socios reales.");
  });

  $("#btn-exportar")?.addEventListener("click", () => {
    const st = { version: 1, demo: false, members: STATE.members.map((m) => ({ ...m, pagos: (m.pagos || []).map((p) => ({ id: p.id, monto: p.monto, fecha: p.fecha, metodo: p.metodo, extendio: p.extendio })) })) };
    const blob = new Blob([JSON.stringify(st, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "planeta-fitness-socios.json";
    a.click();
    URL.revokeObjectURL(a.href);
    note("Copia de respaldo descargada.");
  });
  $("#btn-importar")?.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file || FB) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = normalize(JSON.parse(reader.result));
        if (!parsed.members.length && !confirm("El archivo no trae socios. ¿Reemplazar la lista actual por una vacía?")) return;
        else if (parsed.members.length && !confirm(`Se importarán ${parsed.members.length} socio(s) y se reemplazará la lista actual. ¿Continuar?`)) return;
        saveStore(parsed);
        refreshLocal();
        render();
        note("Datos importados.");
      } catch { note("No se pudo leer ese JSON."); }
    };
    reader.readAsText(file);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $$(".admin-modal").forEach((m) => { if (!m.hidden) closeModal(m); });
  });

  /* ---------- arranque ---------- */
  setupLoginUI();
  if (FB) {
    showPanel(false);
    startFirebaseAuth();
  } else if (logged()) {
    refreshLocal();
    showPanel(true);
    render();
  } else {
    showPanel(false);
  }
})();
