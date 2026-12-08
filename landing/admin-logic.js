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


  /* ---------- Código de pago (mensualidad y tienda) ----------
     Formato PF-XXXX. Alfabeto sin caracteres que se confunden (sin 0/O, 1/I/L). */
  const CODE_ALPHA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const CODE_RE = /^PF-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/;
  const PENDIENTE_HORAS = 48;
  function genCodigo(randFn) {
    const r = randFn || ((n) => {
      const c = (root.crypto && root.crypto.getRandomValues) ? root.crypto : require("crypto").webcrypto;
      return Array.from(c.getRandomValues(new Uint32Array(n)));
    });
    return "PF-" + r(4).map((x) => CODE_ALPHA[x % CODE_ALPHA.length]).join("");
  }
  /* Lo que escribe una persona → código normalizado ("pf k7m2" → "PF-K7M2"). */
  function normCodigo(s) {
    let t = String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (t.startsWith("PF")) t = t.slice(2);
    return "PF-" + t;
  }
  function codigoValido(s) { return CODE_RE.test(String(s || "")); }
  /* Busca un código PF-XXXX dentro de un texto (descripción de una transferencia, correo). */
  function codigoEnTexto(txt) {
    const m = String(txt || "").toUpperCase().match(/PF[\s\-_.]?([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4})(?![0-9A-Z])/);
    return m ? "PF-" + m[1] : null;
  }
  /* Un código pendiente vence 48 h después de creado. */
  function expiraEnMs(creadoMs) { return Number(creadoMs) + PENDIENTE_HORAS * 3600000; }
  function codigoExpirado(creadoMs, nowMs) {
    if (!creadoMs) return false;
    return (nowMs || Date.now()) > expiraEnMs(creadoMs);
  }

  /* ---------- Perfil: IMC ---------- */
  function imc(pesoKg, estaturaCm) {
    const p = Number(pesoKg), e = Number(estaturaCm) / 100;
    if (!(p > 0) || !(e > 0.5)) return null;
    return Math.round((p / (e * e)) * 10) / 10;
  }
  function imcCategoria(v) {
    if (v == null) return "";
    if (v < 18.5) return "Bajo peso";
    if (v < 25) return "Normal";
    if (v < 30) return "Sobrepeso";
    return "Obesidad";
  }

  /* ---------- QR EMVCo (Bre-B) ----------
     El QR impreso del gimnasio es estático (tag 01 = "11"). Según el estándar EMVCo colombiano,
     un QR "11" con tag 54 (monto) > 0 es "estático con valor". Generarlo es EXPERIMENTAL: el campo
     de seguridad (tag 91) lo firma la red y un banco podría rechazarlo. Por eso se activa solo
     desde el admin (ajustesPublicos/pagos.qrMontoActivo) después de probar un pago real. */
  function emvParse(payload) {
    const out = [];
    let i = 0;
    const s = String(payload || "");
    while (i + 4 <= s.length) {
      const tag = s.slice(i, i + 2), len = Number(s.slice(i + 2, i + 4));
      if (!/^\d{2}$/.test(tag) || !Number.isFinite(len)) return null;
      out.push({ tag, value: s.slice(i + 4, i + 4 + len) });
      i += 4 + len;
    }
    return i === s.length ? out : null;
  }
  const emvField = (tag, value) => tag + String(value.length).padStart(2, "0") + value;
  function crc16(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }
  function emvValido(payload) {
    const f = emvParse(payload);
    if (!f || !f.length || f[f.length - 1].tag !== "63") return false;
    return crc16(String(payload).slice(0, -4)) === f[f.length - 1].value.toUpperCase();
  }
  /* Devuelve el payload con el monto (tag 54) y el CRC recalculado. */
  function emvConMonto(payload, monto) {
    const f = emvParse(payload);
    const m = Math.round(Number(monto));
    if (!f || !(m > 0)) return null;
    const campos = f.filter((x) => x.tag !== "63" && x.tag !== "54");
    const val = m.toFixed(2);
    const idx = campos.findIndex((x) => Number(x.tag) > 54);
    campos.splice(idx < 0 ? campos.length : idx, 0, { tag: "54", value: val });
    const body = campos.map((x) => emvField(x.tag, x.value)).join("") + "6304";
    return body + crc16(body);
  }

  const api = { emvParse, emvValido, emvConMonto, crc16, CODE_ALPHA, PENDIENTE_HORAS, genCodigo, normCodigo, codigoValido, codigoEnTexto, expiraEnMs, codigoExpirado, imc, imcCategoria, DEFAULT_CONFIG, normalizeConfig, isoOf, parseISO, daysUntil, estadoDe, addMonth, normTel, telValido, hashTel, primerNombre, docVencimiento };
  root.PFAdminLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
