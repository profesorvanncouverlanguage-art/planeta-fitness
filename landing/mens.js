/* Aviso cálido de membresía en la landing. Se guarda solo en este navegador. */
(function () {
  const KEY = "pf-ibague-mensualidad-v1";
  const WA = "https://wa.me/573105676981";
  const $ = (s, r = document) => r.querySelector(s);
  const form = $("#dues-form");
  const msg = $("#dues-msg");
  const card = $("#dues-card");
  const cta = $("#dues-renovar");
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
  function waHref(nombre) {
    const quien = nombre ? nombre.trim() : "";
    const texto = quien
      ? `Hola, soy ${quien}. Quiero renovar mi membresía de Planeta Fitness.`
      : "Hola, quiero renovar mi membresía de Planeta Fitness.";
    return WA + "?text=" + encodeURIComponent(texto);
  }

  function render() {
    const data = load();
    if (data.nombre && $("#dues-nombre")) $("#dues-nombre").value = data.nombre;
    if (data.vence && $("#dues-fecha")) $("#dues-fecha").value = data.vence;
    card?.classList.remove("dues-ok", "dues-soon", "dues-missed");
    if (cta) cta.hidden = true;
    if (!data.vence) {
      msg.hidden = false;
      msg.className = "dues-msg";
      msg.textContent = "Escribe tu nombre y hasta cuándo tienes membresía. Lo guardamos en este celular, para recordarte con cariño cuándo renovar.";
      return;
    }
    const n = daysUntil(data.vence);
    const quien = data.nombre ? data.nombre.trim() : "Hola";
    let text, cls;
    if (n < 0) {
      text = `${quien}, ¡te extrañamos! Renueva tu membresía y retoma tu racha.`;
      cls = "dues-missed";
    } else if (n === 0) {
      text = `${quien}, tu membresía vence hoy, ¡renuévala y sigue entrenando!`;
      cls = "dues-soon";
    } else if (n <= 5) {
      text = `${quien}, tu membresía vence pronto, ¡renuévala y sigue entrenando!`;
      cls = "dues-soon";
    } else {
      text = `${quien}, tu membresía está activa hasta el ${fmt(data.vence)}. ¡Te esperamos en el templo!`;
      cls = "dues-ok";
    }
    msg.hidden = false;
    msg.className = "dues-msg " + cls;
    card?.classList.add(cls);
    msg.textContent = text;
    if (cta) {
      cta.hidden = false;
      const a = $("#dues-wa");
      if (a) {
        a.href = waHref(data.nombre);
        a.textContent = n < 0 || n <= 5 ? "Renovar por WhatsApp" : "Escríbenos por WhatsApp";
      }
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = ($("#dues-nombre")?.value || "").trim().slice(0, 24);
    const vence = $("#dues-fecha")?.value || "";
    if (!vence) {
      msg.hidden = false;
      msg.className = "dues-msg dues-soon";
      msg.textContent = "Indica hasta cuándo tienes tu membresía, para poder recordártelo.";
      return;
    }
    save({ nombre, vence });
    render();
  });
  $("#dues-borrar")?.addEventListener("click", () => {
    try { localStorage.removeItem(KEY); } catch {}
    form.reset();
    card?.classList.remove("dues-ok", "dues-soon", "dues-missed");
    render();
  });
  render();
})();
