/* Aviso de vencimiento de mensualidad en la landing. Se guarda solo en este navegador. */
(function () {
  const KEY = "pf-ibague-mensualidad-v1";
  const $ = (s, r = document) => r.querySelector(s);
  const form = $("#dues-form");
  const msg = $("#dues-msg");
  const card = $("#dues-card");
  if (!form || !msg) return;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
    catch { return {}; }
  }
  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }
  function parseISO(s) {
    const [y, m, d] = String(s).split("-").map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }
  function today() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function daysUntil(iso) {
    const d = parseISO(iso);
    if (!d) return null;
    return Math.round((d - today()) / 86400000);
  }
  function fmt(iso) {
    const d = parseISO(iso);
    if (!d) return "";
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  }

  function render() {
    const data = load();
    if (data.nombre && $("#dues-nombre")) $("#dues-nombre").value = data.nombre;
    if (data.vence && $("#dues-fecha")) $("#dues-fecha").value = data.vence;
    card?.classList.remove("dues-ok", "dues-warn", "dues-late");
    if (!data.vence) {
      msg.hidden = false;
      msg.className = "dues-msg";
      msg.textContent = "Escribe tu nombre y la fecha en que vence tu mensualidad. Se queda guardada en este celular.";
      return;
    }
    const n = daysUntil(data.vence);
    const quien = data.nombre ? data.nombre.trim() : "Hola";
    let text, cls;
    if (n < 0) {
      const abs = Math.abs(n);
      text = `${quien}, tu mensualidad venció hace ${abs} día${abs === 1 ? "" : "s"} (${fmt(data.vence)}). Pasa por el gym a ponerte al día.`;
      cls = "dues-late";
    } else if (n === 0) {
      text = `${quien}, tu mensualidad vence hoy. Evita quedar en atraso.`;
      cls = "dues-warn";
    } else if (n <= 5) {
      text = `${quien}, tu mensualidad vence en ${n} día${n === 1 ? "" : "s"} (${fmt(data.vence)}). Es un buen momento para pagar.`;
      cls = "dues-warn";
    } else {
      text = `${quien}, tu mensualidad vence en ${n} días, el ${fmt(data.vence)}. Vas al día.`;
      cls = "dues-ok";
    }
    msg.hidden = false;
    msg.className = "dues-msg " + cls;
    card?.classList.add(cls);
    msg.textContent = text;
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = ($("#dues-nombre")?.value || "").trim().slice(0, 24);
    const vence = $("#dues-fecha")?.value || "";
    if (!vence) {
      msg.hidden = false;
      msg.className = "dues-msg dues-warn";
      msg.textContent = "Indica la fecha en que vence tu mensualidad.";
      return;
    }
    save({ nombre, vence });
    render();
  });
  $("#dues-borrar")?.addEventListener("click", () => {
    try { localStorage.removeItem(KEY); } catch {}
    form.reset();
    card?.classList.remove("dues-ok", "dues-warn", "dues-late");
    render();
  });
  render();
})();
