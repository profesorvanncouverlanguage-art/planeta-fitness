/* Tienda de la portada: lee el catálogo público (Firestore, solo lectura, sin login). */
(function () {
  const grid = document.getElementById("pf-tienda-grid");
  if (!grid) return;
  const c = window.PF_FIREBASE_CONFIG || {};
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const cop = (n) => "$" + Number(n || 0).toLocaleString("es-CO") + " COP";
  const ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 6h14v6l3 4v24a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V16l3-4z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 22h20M14 34h20" stroke="currentColor" stroke-width="2.4"/></svg>';
  const val = (f) => (f == null ? undefined : f.stringValue !== undefined ? f.stringValue : f.integerValue !== undefined ? Number(f.integerValue) : f.doubleValue !== undefined ? f.doubleValue : f.booleanValue);
  function fail() { grid.innerHTML = '<p class="muted">No pudimos cargar el catálogo ahora. Míralo en <a href="socios.html#tienda">Mi cuenta</a>.</p>'; }
  if (!c.projectId) { fail(); return; }
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(c.projectId) + "/databases/(default)/documents/productos?pageSize=100&key=" + encodeURIComponent(c.apiKey || "");
  fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    const list = (d.documents || []).map((doc) => { const o = { id: doc.name.split("/").pop() }; Object.keys(doc.fields || {}).forEach((k) => { o[k] = val(doc.fields[k]); }); return o; })
      .filter((p) => p.activo !== false)
      .sort((a, b) => (a.orden || 0) - (b.orden || 0) || String(a.nombre).localeCompare(String(b.nombre), "es"));
    grid.innerHTML = list.map((p) => {
      const agotado = !(Number(p.stock) > 0);
      return '<article class="prod-card' + (agotado ? " agotado" : "") + '">' +
        '<div class="prod-foto">' + (p.foto ? '<img src="' + esc(p.foto) + '" alt="' + esc(p.nombre) + '" loading="lazy">' : ICON) + '</div>' +
        '<div class="prod-body">' + (p.categoria ? '<p class="eyebrow">' + esc(p.categoria) + '</p>' : '') +
        '<h3>' + esc(p.nombre) + '</h3>' + (p.descripcion ? '<p class="muted mini">' + esc(p.descripcion) + '</p>' : '') +
        '<div class="prod-precio">' + cop(p.precio) + '</div>' +
        (p.ejemplo ? '<span class="chip-match approx">Precio de ejemplo</span>' : '') +
        (agotado ? '<p class="mini">Agotado</p>' : '') +
        '<a class="btn btn-ghost prod-buy" href="socios.html#tienda">Comprar</a></div></article>';
    }).join("") || '<p class="muted">Todavía no hay productos en la tienda.</p>';
  }).catch(fail);
})();
