/* Panel de administración — datos de demostración en COP */
(function () {
  const ACCESS = window.PF_ADMIN_ACCESS || {};
  const SESSION = "pf-ibague-admin-sesion-v1";

  /* DATOS DE DEMOSTRACIÓN. No son socios reales del gym.
     Fechas en ISO (YYYY-MM-DD). valor en pesos colombianos. */
  const DEMO = [
    { id: "m01", nombre: "Zulma Herrera",   plan: "Full",     valor: 90000,  pagadoEl: "2026-12-01", vence: "2027-01-01" },
    { id: "m02", nombre: "Andrés Molina",   plan: "Básico",   valor: 80000,  pagadoEl: "2026-11-05", vence: "2026-12-05" },
    { id: "m03", nombre: "Camila Rojas",    plan: "Básico",   valor: 80000,  pagadoEl: "2026-10-20", vence: "2026-11-20" },
    { id: "m04", nombre: "Juan Pablo Díaz", plan: "Pareja",   valor: 120000, pagadoEl: "2026-12-02", vence: "2027-01-02" },
    { id: "m05", nombre: "Laura Méndez",    plan: "Full",     valor: 90000,  pagadoEl: "2026-11-08", vence: "2026-12-08" },
    { id: "m06", nombre: "Sebastián Cruz",  plan: "Básico",   valor: 80000,  pagadoEl: "2026-12-03", vence: "2027-01-03" },
    { id: "m07", nombre: "Natalia Vargas",  plan: "Full",     valor: 90000,  pagadoEl: "2026-11-30", vence: "2026-12-30" },
    { id: "m08", nombre: "Óscar Beltrán",   plan: "Básico",   valor: 80000,  pagadoEl: "2026-10-28", vence: "2026-11-28" },
    { id: "m09", nombre: "Valentina Gil",   plan: "Pareja",   valor: 120000, pagadoEl: "2026-11-10", vence: "2026-12-10" },
    { id: "m10", nombre: "Mateo Rincón",    plan: "Full",     valor: 90000,  pagadoEl: "2026-11-01", vence: "2026-12-01" }
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function today() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function parseISO(s) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  function daysUntil(iso) {
    return Math.round((parseISO(iso) - today()) / 86400000);
  }
  function estadoDe(vence) {
    const n = daysUntil(vence);
    if (n < 0) return { id: "vencido", label: "Vencido", days: n };
    if (n <= 5) return { id: "por-vencer", label: n === 0 ? "Vence hoy" : "Por vencer", days: n };
    return { id: "al-dia", label: "Al día", days: n };
  }
  function cop(n) {
    return "$\u00a0" + Number(n).toLocaleString("es-CO") + " COP";
  }
  function fmtFecha(iso) {
    const d = parseISO(iso);
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
  }

  function logged() {
    try { return sessionStorage.getItem(SESSION) === "ok"; } catch { return false; }
  }
  function showPanel(on) {
    $("#admin-login")?.classList.toggle("hidden", on);
    $("#admin-panel")?.classList.toggle("hidden", !on);
  }

  function render() {
    const rows = DEMO.map((m) => ({ ...m, est: estadoDe(m.vence) }));
    const alDia = rows.filter((r) => r.est.id === "al-dia");
    const porVencer = rows.filter((r) => r.est.id === "por-vencer");
    const vencidos = rows.filter((r) => r.est.id === "vencido");
    const mes = today().getMonth();
    const year = today().getFullYear();
    const cobrados = rows.filter((r) => {
      const p = parseISO(r.pagadoEl);
      return p.getMonth() === mes && p.getFullYear() === year;
    });
    const total = cobrados.reduce((a, r) => a + r.valor, 0);

    $("#kpi-total").textContent = cop(total);
    $("#kpi-total-sub").textContent = cobrados.length + " pagos recibidos este mes";
    $("#kpi-aldia").textContent = String(alDia.length);
    $("#kpi-porvencer").textContent = String(porVencer.length);
    $("#kpi-vencidos").textContent = String(vencidos.length);

    const alertas = [...porVencer, ...vencidos].sort((a, b) => a.est.days - b.est.days);
    const box = $("#admin-alertas");
    if (!alertas.length) {
      box.innerHTML = "<p class='muted'>No hay vencimientos próximos ni atrasos en los datos de demostración.</p>";
    } else {
      box.innerHTML = alertas.map((r) => {
        const tarde = r.est.days < 0;
        const txt = tarde
          ? `Venció hace ${Math.abs(r.est.days)} día${Math.abs(r.est.days) === 1 ? "" : "s"} (${fmtFecha(r.vence)})`
          : r.est.days === 0
            ? "Vence hoy"
            : `Vence en ${r.est.days} día${r.est.days === 1 ? "" : "s"} (${fmtFecha(r.vence)})`;
        return `<div class="alert-row ${r.est.id}"><strong>${r.nombre}</strong><span>${txt} · ${cop(r.valor)}</span></div>`;
      }).join("");
    }

    $("#tabla-pagos").innerHTML = cobrados.map((r) =>
      `<tr><td>${r.nombre}</td><td>${r.plan}</td><td>${fmtFecha(r.pagadoEl)}</td><td>${cop(r.valor)}</td></tr>`
    ).join("") || `<tr><td colspan="4">Todavía no hay pagos registrados este mes en la demostración.</td></tr>`;

    const filtro = ($("#filtro-estado")?.value) || "todos";
    const shown = rows.filter((r) => filtro === "todos" || r.est.id === filtro);
    $("#tabla-miembros").innerHTML = shown.map((r) => {
      const plazo = r.est.days < 0
        ? `Hace ${Math.abs(r.est.days)} d`
        : r.est.days === 0 ? "Hoy" : `En ${r.est.days} d`;
      return `<tr>
        <td>${r.nombre}</td>
        <td>${r.plan}</td>
        <td>${fmtFecha(r.pagadoEl)}</td>
        <td>${fmtFecha(r.vence)}</td>
        <td>${cop(r.valor)}</td>
        <td><span class="st-pill ${r.est.id}">${r.est.label} · ${plazo}</span></td>
      </tr>`;
    }).join("");
  }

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
    const form = $("#admin-form");
    form?.reset();
  });
  $("#filtro-estado")?.addEventListener("change", render);

  if (logged()) {
    showPanel(true);
    render();
  } else {
    showPanel(false);
  }
})();
