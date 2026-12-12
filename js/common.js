/* =========================================================
   Utilidades compartidas (carta, seguimiento y admin)
   ========================================================= */
(() => {
  "use strict";

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
  /** Escapa texto para insertarlo en HTML (evita XSS). */
  const esc = v => String(v ?? "").replace(/[&<>"'`]/g, c => ESC[c]);

  /** Dinero en céntimos (enteros) para evitar errores de coma flotante. */
  const toCents = n => {
    const x = Math.round(Number(n) * 100);
    return Number.isFinite(x) ? x : 0;
  };
  const money = cents => `${NEGOCIO.moneda} ${(cents / 100).toFixed(2)}`;

  const normalize = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  /** Solo rutas locales de imagen (img/...) para evitar cargar recursos externos. */
  const safeImg = s => (typeof s === "string" && /^img\/[a-z0-9._-]+$/i.test(s) ? s : "");
  const TAGS = { top: "⭐ Más pedido", hot: "🌶️ Picante", new: "✨ Nuevo" };
  const CATS = new Set(CATEGORIAS.map(c => c.id));

  /** Normaliza un producto (venga de Supabase o de data.js). Devuelve null si es inválido. */
  function cleanProduct(p) {
    if (!p || !Number.isInteger(Number(p.id))) return null;
    const precio = Number(p.precio);
    if (!Number.isFinite(precio) || precio < 0) return null;
    return {
      id: Number(p.id),
      cat: CATS.has(p.cat) ? p.cat : "fast",
      nombre: String(p.nombre ?? "").slice(0, 80),
      desc: String(p.desc ?? p.descripcion ?? "").slice(0, 300),
      precio,
      cents: toCents(precio),
      emoji: String(p.emoji || "🍽️").slice(0, 16),
      img: safeImg(p.img),
      tag: TAGS[p.tag] ? p.tag : "",
      disponible: p.disponible !== false,
      orden: Number(p.orden) || Number(p.id)
    };
  }

  /* ---------- Estados del pedido ---------- */
  const ESTADOS = {
    recibido:   { label: "Pedido recibido",        icon: "🧾", corto: "Recibido" },
    confirmado: { label: "Pedido confirmado",      icon: "✅", corto: "Confirmado" },
    preparando: { label: "En preparación",         icon: "👨‍🍳", corto: "Preparando" },
    listo:      { label: "Listo para recoger",     icon: "🛍️", corto: "Listo" },
    en_camino:  { label: "Repartidor en camino",   icon: "🛵", corto: "En camino" },
    entregado:  { label: "Entregado",              icon: "🎉", corto: "Entregado" },
    cancelado:  { label: "Pedido cancelado",       icon: "❌", corto: "Cancelado" }
  };
  const FLUJO = {
    delivery: ["recibido", "confirmado", "preparando", "en_camino", "entregado"],
    recojo:   ["recibido", "confirmado", "preparando", "listo", "entregado"]
  };
  const FINALES = new Set(["entregado", "cancelado"]);

  /* ---------- Validación del pedido (igual que en el servidor) ---------- */
  const cleanPhone = t => {
    let d = String(t ?? "").replace(/\D/g, "");
    if (/^51\d{9}$/.test(d)) d = d.slice(2);
    return d;
  };
  /** Devuelve { ok, error, campo, datos } */
  function validarCliente({ tipo, nombre, telefono, direccion, nota, pago }) {
    const d = {
      tipo: tipo === "recojo" ? "recojo" : tipo === "delivery" ? "delivery" : "",
      nombre: String(nombre ?? "").replace(/\s+/g, " ").trim(),
      telefono: cleanPhone(telefono),
      direccion: String(direccion ?? "").trim(),
      nota: String(nota ?? "").trim(),
      pago: String(pago ?? "").trim()
    };
    if (!d.tipo) return { ok: false, error: "Elige delivery o recojo", campo: "tipo" };
    if (d.nombre.length < 2 || d.nombre.length > 60) return { ok: false, error: "👤 Escribe tu nombre", campo: "nombre" };
    if (!/^9\d{8}$/.test(d.telefono)) return { ok: false, error: "📞 Escribe un celular válido (9 dígitos, empieza con 9)", campo: "telefono" };
    if (d.tipo === "delivery" && (d.direccion.length < 5 || d.direccion.length > 200))
      return { ok: false, error: "📍 Escribe tu dirección y una referencia", campo: "direccion" };
    if (d.tipo === "recojo") d.direccion = "";
    if (d.nota.length > 300) return { ok: false, error: "📝 La nota es muy larga (máx. 300)", campo: "nota" };
    if (!NEGOCIO.metodosPago.includes(d.pago)) return { ok: false, error: "💳 Elige un método de pago", campo: "pago" };
    return { ok: true, datos: d };
  }

  /** Traduce errores del servidor a mensajes para el cliente. */
  function mensajeError(err) {
    const m = String(err?.message || err || "");
    if (m.startsWith("AGOTADO:")) return `😕 "${m.slice(8)}" se acaba de agotar. Lo quitamos de tu pedido.`;
    const map = {
      TIENDA_CERRADA: "🔒 En este momento no estamos recibiendo pedidos.",
      TIPO_INVALIDO: "Elige delivery o recojo.",
      NOMBRE_INVALIDO: "👤 Revisa tu nombre.",
      TELEFONO_INVALIDO: "📞 Revisa tu número de celular.",
      DIRECCION_INVALIDA: "📍 Revisa tu dirección.",
      NOTA_LARGA: "📝 La nota es muy larga.",
      PAGO_INVALIDO: "💳 Elige un método de pago.",
      ITEMS_INVALIDOS: "Tu pedido tiene productos inválidos. Revísalo.",
      PRODUCTO_NO_EXISTE: "Un producto ya no existe en la carta. Revisa tu pedido.",
      DEMASIADOS_PEDIDOS: "⏳ Ya enviaste varios pedidos. Espera unos minutos o escríbenos por WhatsApp.",
      RED: "📶 Sin conexión con el servidor. Intenta de nuevo.",
      SESION: "Tu sesión expiró. Vuelve a ingresar."
    };
    for (const k of Object.keys(map)) if (m.includes(k)) return map[k];
    return "Ocurrió un error. Intenta de nuevo.";
  }

  const fmtHora = iso => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
  };
  const fmtFecha = iso => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("es-PE", { day: "2-digit", month: "short" }) + " " + fmtHora(iso);
  };

  const wspLink = (msg, numero = NEGOCIO.whatsapp) =>
    `https://wa.me/${String(numero).replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`;

  const CODIGO_RE = /^[0-9A-F]{10}$/;

  /* ---------- Toast ---------- */
  let tt;
  function toast(t, ms = 2200) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = t;
    el.classList.add("show");
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove("show"), ms);
  }

  /* Si una foto no carga, se reemplaza por el emoji del plato (sin JS inline). */
  document.addEventListener("error", e => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.emoji) return;
    const span = document.createElement("span");
    span.className = img.dataset.fallbackClass || "emoji";
    span.textContent = img.dataset.emoji;
    img.replaceWith(span);
  }, true);

  window.U = Object.freeze({
    esc, toCents, money, normalize, safeImg, TAGS, cleanProduct, ESTADOS, FLUJO, FINALES,
    cleanPhone, validarCliente, mensajeError, fmtHora, fmtFecha, wspLink, CODIGO_RE, toast
  });
})();
