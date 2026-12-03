/* Lógica pura del panel (sin DOM ni Firebase), para poder probarla en Node.
   Fechas siempre como texto AAAA-MM-DD. */
(function (root) {
  const SALT = "pf-ibague-v1:";
  const DEFAULT_CONFIG = {
    diasAlertaVencimiento: 5,
    modoMes: "calendario",      // "calendario" = mismo día del mes siguiente; "dias" = duracionMesDias días
    duracionMesDias: 30,
    valorMensualPorDefecto: 80000
  };

  function normalizeConfig(raw) {
    const c = Object.assign({}, DEFAULT_CONFIG);
    if (raw && typeof raw === "object") {
      const d = Number(raw.diasAlertaVencimiento);
      if (Number.isFinite(d) && d >= 0 && d <= 60) c.diasAlertaVencimiento = Math.round(d);
      if (raw.modoMes === "dias" || raw.modoMes === "calendario") c.modoMes = raw.modoMes;
      const m = Number(raw.duracionMesDias);
      if (Number.isFinite(m) && m >= 1 && m <= 366) c.duracionMesDias = Math.round(m);
      const v = Number(raw.valorMensualPorDefecto);
      if (Number.isFinite(v) && v >= 0) c.valorMensualPorDefecto = Math.round(v);
    }
    return c;
  }

  const pad = (n) => String(n).padStart(2, "0");
  function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) {
    const p = String(s || "").split("-").map(Number);
    if (!p[0] || !p[1] || !p[2]) return null;
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  function daysUntil(iso, now) {
    const d = parseISO(iso);
    if (!d) return 0;
    return Math.round((d - startOfDay(now || new Date())) / 86400000);
  }

  function estadoDe(vence, cfg, now) {
    const c = normalizeConfig(cfg);
    const n = daysUntil(vence, now);
    if (n < 0) return { id: "vencido", label: "Vencido", days: n };
    if (n <= c.diasAlertaVencimiento) return { id: "por-vencer", label: n === 0 ? "Vence hoy" : "Por vencer", days: n };
    return { id: "al-dia", label: "Al día", days: n };
  }

  /* Nueva fecha de vencimiento tras un pago. Si ya venció, cuenta desde hoy. */
  function addMonth(iso, cfg, now) {
    const c = normalizeConfig(cfg);
    const today = startOfDay(now || new Date());
    let d = parseISO(iso) || today;
    if (d < today) d = today;
    if (c.modoMes === "dias") {
      const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + c.duracionMesDias);
      return isoOf(n);
    }
    const day = d.getDate();
    const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
    n.setDate(Math.min(day, last));
    return isoOf(n);
  }

  /* Teléfono → solo dígitos; si trae indicativo (57…), se queda con los últimos 10. */
  function normTel(t) {
    let s = String(t || "").replace(/\D+/g, "");
    if (s.length > 10) s = s.slice(-10);
    return s;
  }
  function telValido(t) { return normTel(t).length >= 7; }

  async function hashTel(t) {
    const subtle = (root.crypto && root.crypto.subtle) || (typeof require === "function" && require("crypto").webcrypto.subtle);
    const data = new TextEncoder().encode(SALT + normTel(t));
    const buf = await subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function primerNombre(n) {
    return String(n || "").trim().split(/\s+/)[0].slice(0, 24);
  }

  /* Documento público mínimo: solo nombre de pila y vencimiento. */
  function docVencimiento(nombre, vence) {
    return { nombrePila: primerNombre(nombre), fechaVencimiento: String(vence || "") };
  }

  const api = { DEFAULT_CONFIG, normalizeConfig, isoOf, parseISO, daysUntil, estadoDe, addMonth, normTel, telValido, hashTel, primerNombre, docVencimiento };
  root.PFAdminLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
