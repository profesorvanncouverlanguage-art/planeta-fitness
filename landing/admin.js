/* Panel de membresías — CRUD en localStorage */
(function () {
  const ACCESS = window.PF_ADMIN_ACCESS || {};
  const SESSION = "pf-ibague-admin-sesion-v1";
  const STORE = "pf-ibague-admin-socios-v1";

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
  function today() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function isoOf(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function parseISO(s) {
    const [y, m, d] = String(s || "").split("-").map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }
  function daysUntil(iso) {
    const d = parseISO(iso);
    if (!d) return 0;
    return Math.round((d - today()) / 86400000);
  }
  function estadoDe(vence) {
    const n = daysUntil(vence);
    if (n < 0) return { id: "vencido", label: "Vencido", days: n };
    if (n <= 5) return { id: "por-vencer", label: n === 0 ? "Vence hoy" : "Por vencer", days: n };
    return { id: "al-dia", label: "Al día", days: n };
  }
  function cop(n) {
    return "$\u00a0" + Number(n || 0).toLocaleString("es-CO") + " COP";
  }
  function fmtFecha(iso) {
    const d = parseISO(iso);
    if (!d) return "—";
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
  }
  function addOneMonth(iso) {
    let d = parseISO(iso) || today();
    if (d < today()) d = today();
    const day = d.getDate();
    const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
    n.setDate(Math.min(day, last));
    return isoOf(n);
  }

  function emptyStore() {
    return { version: 1, demo: false, members: [] };
  }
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
  function loadStore() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) {
        const seeded = { version: 1, demo: true, members: DEMO_MEMBERS.map((m) => JSON.parse(JSON.stringify(m))) };
        saveStore(seeded);
        return seeded;
      }
      return normalize(JSON.parse(raw));
    } catch {
      return emptyStore();
    }
  }
  function saveStore(st) {
    localStorage.setItem(STORE, JSON.stringify(st));
  }
  function getMember(id) {
    return loadStore().members.find((m) => m.id === id) || null;
  }
  function upsertMember(data) {
    const st = loadStore();
    const i = st.members.findIndex((m) => m.id === data.id);
    if (i >= 0) st.members[i] = { ...st.members[i], ...data };
    else st.members.push(data);
    if (!data.id.startsWith("demo-")) st.demo = st.demo && st.members.some((m) => String(m.id).startsWith("demo-"));
    saveStore(st);
    return st;
  }
  function removeMember(id) {
    const st = loadStore();
    st.members = st.members.filter((m) => m.id !== id);
    if (!st.members.some((m) => String(m.id).startsWith("demo-"))) st.demo = false;
    saveStore(st);
  }
  function addPago(socioId, pago, extender) {
    const st = loadStore();
    const m = st.members.find((x) => x.id === socioId);
    if (!m) return null;
    m.pagos = m.pagos || [];
    m.pagos.push(pago);
    m.pagos.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    if (extender) m.vence = addOneMonth(m.vence);
    if (!String(m.id).startsWith("demo-")) st.demo = st.demo && st.members.some((x) => String(x.id).startsWith("demo-"));
    saveStore(st);
    return m;
  }

  function note(text) {
    const el = $("#admin-toast-line");
    if (el) el.textContent = text || "";
  }

  function logged() {
    try { return sessionStorage.getItem(SESSION) === "ok"; } catch { return false; }
  }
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

  function render() {
    const st = loadStore();
    const banner = $("#demo-banner");
    if (banner) banner.hidden = !st.demo;
    const btnDemo = $("#btn-limpiar-demo");
    if (btnDemo) btnDemo.hidden = !st.demo;

    const rows = st.members.map((m) => ({ ...m, est: estadoDe(m.vence) }));
    const alDia = rows.filter((r) => r.est.id === "al-dia");
    const porVencer = rows.filter((r) => r.est.id === "por-vencer");
    const vencidos = rows.filter((r) => r.est.id === "vencido");
    const mes = today().getMonth();
    const year = today().getFullYear();
    const cobrados = [];
    rows.forEach((r) => {
      (r.pagos || []).forEach((p) => {
        const d = parseISO(p.fecha);
        if (d && d.getMonth() === mes && d.getFullYear() === year) cobrados.push({ ...p, nombre: r.nombre });
      });
    });
    cobrados.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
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
    const shown = rows.filter((r) => filtro === "todos" || r.est.id === filtro);
    $("#tabla-miembros").innerHTML = shown.map((r) => {
      const plazo = r.est.days < 0 ? `Hace ${Math.abs(r.est.days)} d` : r.est.days === 0 ? "Hoy" : `En ${r.est.days} d`;
      const mail = r.correo ? `<div class="mini">${esc(r.correo)}</div>` : "";
      return `<tr data-id="${esc(r.id)}">
        <td>${esc(r.nombre)}</td>
        <td>${esc(r.telefono)}${mail}</td>
        <td>${esc(r.plan)}</td>
        <td>${fmtFecha(r.vence)}</td>
        <td>${cop(r.valor)}</td>
        <td><span class="st-pill ${r.est.id}">${r.est.label} · ${plazo}</span></td>
        <td class="acciones">
          <button type="button" class="chip" data-act="editar" data-id="${esc(r.id)}">Editar</button>
          <button type="button" class="chip" data-act="pago" data-id="${esc(r.id)}">Pago</button>
          <button type="button" class="chip" data-act="pagado" data-id="${esc(r.id)}">Marcar pagado</button>
          <button type="button" class="chip" data-act="borrar" data-id="${esc(r.id)}">Eliminar</button>
        </td>
      </tr>`;
    }).join("") || `<tr><td colspan="7">No hay socios todavía. Toca «Agregar socio» para empezar.</td></tr>`;
  }

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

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
      $("#socio-plan").value = ["Básico", "Full", "Pareja", "Otro"].includes(m.plan) ? m.plan : "Otro";
      if (!["Básico", "Full", "Pareja", "Otro"].includes(m.plan)) {
        const sel = $("#socio-plan");
        if (![...sel.options].some((o) => o.value === m.plan)) {
          const opt = document.createElement("option");
          opt.value = m.plan; opt.textContent = m.plan; sel.appendChild(opt);
        }
        sel.value = m.plan;
      }
      $("#socio-valor").value = m.valor;
      $("#socio-vence").value = m.vence;
    } else {
      $("#socio-vence").value = isoOf(today());
      $("#socio-valor").value = 80000;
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

  $("#admin-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const u = ($("#admin-user")?.value || "").trim();
    const p = $("#admin-pass")?.value || "";
    const err = $("#login-error");
    if (u === ACCESS.usuario && p === ACCESS.contrasena) {
      try { sessionStorage.setItem(SESSION, "ok"); } catch {}
      if (err) err.hidden = true;
      showPanel(true);
      render();
    } else {
      if (err) { err.hidden = false; err.textContent = "Usuario o contraseña incorrectos."; }
    }
  });
  $("#admin-salir")?.addEventListener("click", () => {
    try { sessionStorage.removeItem(SESSION); } catch {}
    showPanel(false);
    $("#admin-form")?.reset();
  });
  $("#filtro-estado")?.addEventListener("change", render);
  $("#btn-nuevo")?.addEventListener("click", () => openSocio(null));

  $("#form-socio")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = $("#socio-id").value || uid("m");
    const prev = getMember(id);
    upsertMember({
      id,
      nombre: $("#socio-nombre").value.trim(),
      telefono: $("#socio-telefono").value.trim(),
      correo: $("#socio-correo").value.trim(),
      plan: $("#socio-plan").value,
      valor: Number($("#socio-valor").value) || 0,
      vence: $("#socio-vence").value,
      pagos: prev ? prev.pagos : []
    });
    closeModal("modal-socio");
    render();
    note(prev ? "Socio actualizado." : "Socio agregado.");
  });

  $("#form-pago")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const socioId = $("#pago-socio-id").value;
    const extender = $("#pago-extender").checked;
    const pago = {
      id: uid("p"),
      monto: Number($("#pago-monto").value) || 0,
      fecha: $("#pago-fecha").value,
      metodo: $("#pago-metodo").value,
      extendio: extender
    };
    const m = addPago(socioId, pago, extender);
    closeModal("modal-pago");
    render();
    note(m ? `Pago registrado${extender ? ". Nueva fecha de vencimiento: " + fmtFecha(m.vence) : "."}` : "No se pudo registrar el pago.");
  });

  document.addEventListener("click", (e) => {
    const closer = e.target.closest("[data-close-modal]");
    if (closer) closeModal(closer.dataset.closeModal);
    if (e.target.classList.contains("admin-modal")) closeModal(e.target);
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (act === "editar") openSocio(id);
    if (act === "pago") openPago(id);
    if (act === "pagado") {
      const m = getMember(id);
      if (!m) return;
      const updated = addPago(id, {
        id: uid("p"),
        monto: m.valor,
        fecha: isoOf(today()),
        metodo: "Efectivo",
        extendio: true
      }, true);
      render();
      note(updated ? `Marcado como pagado. Vence el ${fmtFecha(updated.vence)}.` : "");
    }
    if (act === "borrar") {
      pendingDelete = id;
      const m = getMember(id);
      $("#borrar-texto").textContent = m
        ? `Se eliminará a ${m.nombre} y su historial de pagos en este navegador. Esta acción no se puede deshacer.`
        : "Se borrarán los datos de este socio.";
      openModal("modal-borrar");
    }
  });
  $("#borrar-confirmar")?.addEventListener("click", () => {
    if (pendingDelete) {
      const m = getMember(pendingDelete);
      removeMember(pendingDelete);
      note(m ? `${m.nombre} fue eliminado.` : "Socio eliminado.");
      pendingDelete = null;
    }
    closeModal("modal-borrar");
    render();
  });

  $("#btn-limpiar-demo")?.addEventListener("click", () => {
    if (!loadStore().demo) return;
    if (!confirm("Se borrarán los 10 socios de demostración y quedarás con la lista vacía. ¿Seguro?")) return;
    saveStore(emptyStore());
    render();
    note("Demostración borrada. Ya puedes agregar socios reales.");
  });

  $("#btn-exportar")?.addEventListener("click", () => {
    const st = loadStore();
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
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = normalize(JSON.parse(reader.result));
        if (!parsed.members.length && !confirm("El archivo no trae socios. ¿Reemplazar la lista actual por una vacía?")) return;
        else if (parsed.members.length && !confirm(`Se importarán ${parsed.members.length} socio(s) y se reemplazará la lista actual. ¿Continuar?`)) return;
        saveStore(parsed);
        render();
        note("Datos importados.");
      } catch {
        note("No se pudo leer ese JSON.");
      }
    };
    reader.readAsText(file);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $$(".admin-modal").forEach((m) => { if (!m.hidden) closeModal(m); });
  });

  if (logged()) {
    showPanel(true);
    render();
  } else {
    showPanel(false);
  }
})();
