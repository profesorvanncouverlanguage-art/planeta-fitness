/* Planeta Fitness — compresión de imágenes en el navegador (antes de guardarlas).
   Devuelve un data URL WebP (o JPEG si el navegador no codifica WebP) que cabe en un
   documento de Firestore. No sube nada por sí mismo. */
(function () {
  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("No se pudo leer la imagen.")); };
      img.src = url;
    });
  }
  const bytesOf = (dataUrl) => Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 3 / 4);

  /* opts: { maxLado: 1080, maxBytes: 220000 } */
  async function comprimir(file, opts) {
    const o = Object.assign({ maxLado: 1080, maxBytes: 220000 }, opts || {});
    if (!file || !/^image\//.test(file.type || "")) throw new Error("El archivo no es una imagen.");
    const img = await loadImage(file);
    let lado = o.maxLado;
    for (let intento = 0; intento < 6; intento++) {
      const esc = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * esc));
      const h = Math.max(1, Math.round(img.naturalHeight * esc));
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      for (const q of [0.8, 0.7, 0.6, 0.5, 0.42]) {
        let url = cv.toDataURL("image/webp", q);
        if (!url.startsWith("data:image/webp")) url = cv.toDataURL("image/jpeg", q);
        if (bytesOf(url) <= o.maxBytes) return { dataUrl: url, w, h, bytes: bytesOf(url) };
      }
      lado = Math.round(lado * 0.75);
    }
    throw new Error("La imagen es demasiado pesada incluso comprimida.");
  }
  window.PFImg = { comprimir, bytesOf };
})();
