/* =========================================================
   Compresión de imágenes en el navegador ANTES de subirlas.
   Una foto de celular de 4 MB queda en ~30 KB → ahorra
   almacenamiento y transferencia (egress) de Supabase.
   ========================================================= */
(() => {
  "use strict";
  const MAX_ENTRADA = 15 * 1024 * 1024;   // 15 MB
  const MAX_SALIDA = 280 * 1024;          // el bucket acepta hasta 300 KB

  const cargar = file => new Promise((ok, fail) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Store.AppError("IMAGEN")); };
    img.src = url;
  });
  const toBlob = (cv, type, q) => new Promise(ok => cv.toBlob(ok, type, q));
  let webp = null;
  const soportaWebp = () => {
    if (webp === null) {
      const c = document.createElement("canvas"); c.width = c.height = 1;
      webp = c.toDataURL("image/webp").startsWith("data:image/webp");
    }
    return webp;
  };

  /**
   * @param {File} file
   * @param {{w:number,h:number,modo:"cover"|"contain",fondo?:string}} o
   * @returns {Promise<Blob>} image/webp (o image/jpeg si el navegador no codifica webp)
   */
  async function comprimir(file, { w, h, modo = "cover", fondo = "" }) {
    if (!(file instanceof Blob) || !/^image\//.test(file.type) || file.size > MAX_ENTRADA) throw new Store.AppError("IMAGEN");
    const img = await cargar(file);
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) throw new Store.AppError("IMAGEN");

    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    const tipo = soportaWebp() ? "image/webp" : "image/jpeg";       // Safari antiguo: JPEG
    const relleno = fondo || (tipo === "image/jpeg" ? "#17110d" : "");  // JPEG no tiene transparencia
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (modo === "cover") {
      cv.width = w; cv.height = h;
      const s = Math.max(w / iw, h / ih);
      sw = w / s; sh = h / s; sx = (iw - sw) / 2; sy = (ih - sh) / 2;
    } else {
      const s = Math.min(1, w / iw, h / ih);
      cv.width = Math.max(1, Math.round(iw * s)); cv.height = Math.max(1, Math.round(ih * s));
    }
    if (relleno) { ctx.fillStyle = relleno; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);

    for (const q of [0.78, 0.68, 0.58, 0.48]) {
      const b = await toBlob(cv, tipo, q);
      if (b && b.type === tipo && b.size <= MAX_SALIDA) return b;
    }
    throw new Store.AppError("IMAGEN");
  }

  window.Imagen = Object.freeze({
    plato: f => comprimir(f, { w: 600, h: 450, modo: "cover" }),
    portada: f => comprimir(f, { w: 800, h: 600, modo: "cover" }),
    logo: f => comprimir(f, { w: 600, h: 340, modo: "contain" })
  });
})();
