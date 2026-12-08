/* Tienda de la portada: catálogo público sin precios. El carrito se envía a Zully por WhatsApp. */
(function () {
  const grid = document.getElementById("pf-tienda-grid");
  if (!grid) return;
  const c = window.PF_FIREBASE_CONFIG || {};
  const WA = "573105676981";
  const KEY = "pf-ibague-carrito-portada-v1";
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 6h14v6l3 4v24a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V16l3-4z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 22h20M14 34h20" stroke="currentColor" stroke-width="2.4"/></svg>';
  const val = (f) => (f == null ? undefined : f.stringValue !== undefined ? f.stringValue : f.integerValue !== undefined ? Number(f.integerValue) : f.doubleValue !== undefined ? f.doubleValue : f.booleanValue);
  let productos = [];
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { cart = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} };
  const prod = (id) => productos.find((p) => p.id === id);
  function fail() { grid.innerHTML = '<p class="muted">No pudimos cargar el catálogo ahora. Escríbele a Zully por <a href="https://wa.me/573105676981" target="_blank" rel="noopener noreferrer">WhatsApp 310 567 6981</a> · 317 386 3239.</p>'; }

  function lineas() {
    return Object.entries(cart).map(([id, cant]) => ({ p: prod(id), cant: Number(cant) || 0 })).filter((l) => l.p && l.cant > 0 && l.p.activo !== false);
  }
  function mensaje(ls) {
    const lista = ls.map((l) => "- " + l.cant + " x " + l.p.nombre).join("\n");
    return "Hola Zully, quiero consultar el precio de estos productos de Planeta Fitness:\n" + lista;
  }
  function render() {
    const list = productos.filter((p) => p.activo !== false).sort((a, b) => (a.orden || 0) - (b.orden || 0) || String(a.nombre).localeCompare(String(b.nombre), "es"));
    grid.innerHTML = list.map((p) => {
      const agotado = !(Number(p.stock) > 0);
      const n = cart[p.id] || 0;
      return '<article class="prod-card' + (agotado ? " agotado" : "") + '">' +
        '<div class="prod-foto">' + (p.foto ? '<img src="' + esc(p.foto) + '" alt="' + esc(p.nombre) + '" loading="lazy">' : ICON) + '</div>' +
        '<div class="prod-body">' + (p.categoria ? '<p class="eyebrow">' + esc(p.categoria) + '</p>' : '') +
        '<h3>' + esc(p.nombre) + '</h3>' + (p.descripcion ? '<p class="muted mini">' + esc(p.descripcion) + '</p>' : '') +
        (agotado ? '<p class="mini">Agotado</p>' : (n ? '<p class="mini">En el carrito: ' + n + '</p>' : '')) +
        '<button class="btn btn-ghost prod-buy" type="button" data-agregar="' + esc(p.id) + '"' + (agotado ? " disabled" : "") + '>Agregar al carrito</button></div></article>';
    }).join("") || '<p class="muted">Todavía no hay productos en la tienda.</p>';
    renderCarrito();
  }
  function renderCarrito() {
    Object.keys(cart).forEach((id) => { if (productos.length && !prod(id)) delete cart[id]; });
    const ls = lineas();
    const cnt = ls.reduce((a, l) => a + l.cant, 0);
    const items = document.getElementById("pf-carrito-items");
    const wa = document.getElementById("pf-carrito-wa");
    const bar = document.getElementById("pf-carrito-bar");
    if (items) {
      items.innerHTML = ls.map((l) => '<div class="carrito-linea"><div><strong>' + esc(l.p.nombre) + '</strong><span class="mini">Cantidad: ' + l.cant + '</span></div><div class="qty"><button class="chip" type="button" data-menos="' + esc(l.p.id) + '" aria-label="Quitar uno">−</button><span>' + l.cant + '</span><button class="chip" type="button" data-mas="' + esc(l.p.id) + '" aria-label="Agregar uno">+</button><button class="chip" type="button" data-quitar="' + esc(l.p.id) + '">Quitar</button></div></div>').join("") || '<p class="muted">Tu carrito está vacío.</p>';
    }
    if (wa) {
      if (ls.length) {
        wa.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(mensaje(ls));
        wa.removeAttribute("aria-disabled");
        wa.classList.remove("is-disabled");
      } else {
        wa.href = "https://wa.me/" + WA;
        wa.setAttribute("aria-disabled", "true");
      }
    }
    if (bar) {
      bar.hidden = !cnt;
      const n = document.getElementById("pf-carrito-bar-n");
      if (n) n.textContent = String(cnt);
    }
  }

  document.addEventListener("click", (e) => {
    const add = e.target.closest("[data-agregar]");
    const mas = e.target.closest("[data-mas]");
    const menos = e.target.closest("[data-menos]");
    const quitar = e.target.closest("[data-quitar]");
    if (add) {
      const id = add.getAttribute("data-agregar");
      const p = prod(id);
      if (!p || !(Number(p.stock) > 0)) return;
      cart[id] = Math.min(Number(p.stock) || 1, (cart[id] || 0) + 1);
      save();
      render();
      const cartEl = document.getElementById("pf-carrito");
      if (cartEl && window.matchMedia("(max-width: 980px)").matches) cartEl.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (!mas && !menos && !quitar) return;
    if (!e.target.closest("#pf-carrito")) return;
    const btn = mas || menos || quitar;
    const id = btn.getAttribute("data-mas") || btn.getAttribute("data-menos") || btn.getAttribute("data-quitar");
    const p = prod(id);
    if (!p) return;
    const n = cart[id] || 0;
    if (mas) cart[id] = Math.min(Number(p.stock) || 0, n + 1);
    if (menos) cart[id] = Math.max(0, n - 1);
    if (quitar || !cart[id]) delete cart[id];
    save();
    render();
  });
  const vaciar = document.getElementById("pf-carrito-vaciar");
  if (vaciar) vaciar.addEventListener("click", () => { cart = {}; save(); render(); });
  const bar = document.getElementById("pf-carrito-bar");
  if (bar) bar.addEventListener("click", () => { const el = document.getElementById("pf-carrito"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
  const wa = document.getElementById("pf-carrito-wa");
  if (wa) wa.addEventListener("click", (e) => { if (!lineas().length) e.preventDefault(); });

  if (!c.projectId) { fail(); return; }
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(c.projectId) + "/databases/(default)/documents/productos?pageSize=100&key=" + encodeURIComponent(c.apiKey || "");
  fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    productos = (d.documents || []).map((doc) => { const o = { id: doc.name.split("/").pop() }; Object.keys(doc.fields || {}).forEach((k) => { o[k] = val(doc.fields[k]); }); return o; });
    render();
  }).catch(fail);
})();
