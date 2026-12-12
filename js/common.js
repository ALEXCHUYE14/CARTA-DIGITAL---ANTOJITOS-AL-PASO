/* =========================================================
   Utilidades compartidas (carta, seguimiento, admin, plataforma)
   ========================================================= */
(() => {
  "use strict";
  const MONEDA = "S/";

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
  /** Escapa texto para insertarlo en HTML (anti-XSS). */
  const esc = v => String(v ?? "").replace(/[&<>"'`]/g, c => ESC[c]);

  /** Dinero en céntimos enteros (sin errores de coma flotante). */
  const toCents = n => { const x = Math.round(Number(n) * 100); return Number.isFinite(x) ? x : 0; };
  const money = cents => `${MONEDA} ${(cents / 100).toFixed(2)}`;
  const moneyCorto = cents => money(cents).replace(/\.00$/, "");

  const normalize = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  /** Rutas de imagen permitidas: archivos locales img/... o "<negocio_uuid>/archivo" del bucket. */
  const PATH_RE = /^(img\/[a-z0-9._-]+|[0-9a-f-]{36}\/[a-z0-9._-]+)$/i;
  const safePath = s => (typeof s === "string" && PATH_RE.test(s) ? s : "");
  const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
  const ICONO_RE = /^[a-z0-9-]{2,24}$/;
  const HEX_RE = /^#[0-9a-f]{6}$/i;
  const CODIGO_RE = /^[0-9A-F]{10}$/;

  const TAGS = {
    top: { label: "Más pedido", icon: "star" },
    hot: { label: "Picante", icon: "chili" },
    new: { label: "Nuevo", icon: "sparkle" }
  };
  const PAGOS = {
    Efectivo: "cash", Yape: "smartphone", Plin: "smartphone", Tarjeta: "card", Transferencia: "wallet"
  };

  function cleanProduct(p) {
    if (!p || !Number.isSafeInteger(Number(p.id))) return null;
    const precio = Number(p.precio);
    if (!Number.isFinite(precio) || precio < 0) return null;
    return {
      id: Number(p.id),
      cat: Number(p.cat ?? p.categoria_id),
      nombre: String(p.nombre ?? "").slice(0, 80),
      desc: String(p.desc ?? p.descripcion ?? "").slice(0, 300),
      precio,
      cents: toCents(precio),
      icono: ICONO_RE.test(p.icono) ? p.icono : "plato",
      img: safePath(p.img),
      tag: TAGS[p.tag] ? p.tag : "",
      disponible: p.disponible !== false,
      orden: Number(p.orden) || 0
    };
  }

  function cleanNegocio(n) {
    n = n || {};
    const costo = Number(n.costo_delivery);
    const metodos = Array.isArray(n.metodos_pago) ? n.metodos_pago.filter(m => PAGOS[m]) : [];
    const delivery = n.delivery_activo !== false;
    return {
      slug: SLUG_RE.test(n.slug) ? n.slug : "",
      nombre: String(n.nombre || "Carta digital").slice(0, 60),
      eslogan: String(n.eslogan || "").slice(0, 120),
      whatsapp: /^9\d{8}$/.test(n.whatsapp) ? n.whatsapp : "",
      direccion: String(n.direccion || "").slice(0, 150),
      ciudad: String(n.ciudad || "").slice(0, 60),
      horario: String(n.horario || "").slice(0, 120),
      logo: safePath(n.logo),
      portada: safePath(n.portada),
      color1: HEX_RE.test(n.color1) ? n.color1 : "#ffd400",
      color2: HEX_RE.test(n.color2) ? n.color2 : "#e3161b",
      costo_delivery: Number.isFinite(costo) && costo >= 0 && costo <= 100 ? costo : 0,
      delivery_activo: delivery,
      recojo_activo: n.recojo_activo !== false || !delivery,
      metodos_pago: metodos.length ? metodos : ["Efectivo"],
      tienda_abierta: n.tienda_abierta !== false,
      mensaje: String(n.mensaje || "").slice(0, 200)
    };
  }

  /* ---------- Estados del pedido ---------- */
  const ESTADOS = {
    recibido:   { label: "Pedido recibido",      icon: "receipt",      corto: "Recibido" },
    confirmado: { label: "Pedido confirmado",    icon: "check-circle", corto: "Confirmado" },
    preparando: { label: "En preparación",       icon: "chef",         corto: "Preparando" },
    listo:      { label: "Listo para recoger",   icon: "bag",          corto: "Listo" },
    en_camino:  { label: "Repartidor en camino", icon: "moto",         corto: "En camino" },
    entregado:  { label: "Entregado",            icon: "house-check",  corto: "Entregado" },
    cancelado:  { label: "Pedido cancelado",     icon: "x-circle",     corto: "Cancelado" }
  };
  const FLUJO = {
    delivery: ["recibido", "confirmado", "preparando", "en_camino", "entregado"],
    recojo:   ["recibido", "confirmado", "preparando", "listo", "entregado"]
  };
  const FINALES = new Set(["entregado", "cancelado"]);

  /* ---------- Validación del pedido (igual que el servidor) ---------- */
  const cleanPhone = t => {
    let d = String(t ?? "").replace(/\D/g, "");
    if (/^51\d{9}$/.test(d)) d = d.slice(2);
    return d;
  };
  function validarCliente({ tipo, nombre, telefono, direccion, nota, pago }, negocio) {
    const d = {
      tipo: tipo === "recojo" ? "recojo" : tipo === "delivery" ? "delivery" : "",
      nombre: String(nombre ?? "").replace(/\s+/g, " ").trim(),
      telefono: cleanPhone(telefono),
      direccion: String(direccion ?? "").trim(),
      nota: String(nota ?? "").trim(),
      pago: String(pago ?? "").trim()
    };
    if (!d.tipo || (d.tipo === "delivery" && !negocio.delivery_activo) || (d.tipo === "recojo" && !negocio.recojo_activo))
      return { ok: false, error: "Elige delivery o recojo", campo: "tipo" };
    if (d.nombre.length < 2 || d.nombre.length > 60) return { ok: false, error: "Escribe tu nombre", campo: "nombre" };
    if (!/^9\d{8}$/.test(d.telefono)) return { ok: false, error: "Escribe un celular válido (9 dígitos, empieza con 9)", campo: "telefono" };
    if (d.tipo === "delivery" && (d.direccion.length < 5 || d.direccion.length > 200))
      return { ok: false, error: "Escribe tu dirección y una referencia", campo: "direccion" };
    if (d.tipo === "recojo") d.direccion = "";
    if (d.nota.length > 300) return { ok: false, error: "La nota es muy larga (máx. 300)", campo: "nota" };
    if (!negocio.metodos_pago.includes(d.pago)) return { ok: false, error: "Elige un método de pago", campo: "pago" };
    return { ok: true, datos: d };
  }

  function mensajeError(err) {
    const m = String(err?.message || err || "");
    if (m.startsWith("AGOTADO:")) return `"${m.slice(8)}" se acaba de agotar. Lo quitamos de tu pedido.`;
    const map = {
      TIENDA_CERRADA: "En este momento no estamos recibiendo pedidos.",
      NEGOCIO_SUSPENDIDO: "Esta carta no está disponible por ahora.",
      NEGOCIO_NO_EXISTE: "No encontramos este negocio.",
      TIPO_INVALIDO: "Elige delivery o recojo.",
      NOMBRE_INVALIDO: "Revisa tu nombre.",
      TELEFONO_INVALIDO: "Revisa tu número de celular.",
      DIRECCION_INVALIDA: "Revisa tu dirección.",
      NOTA_LARGA: "La nota es muy larga.",
      PAGO_INVALIDO: "Elige un método de pago.",
      ITEMS_INVALIDOS: "Tu pedido tiene productos inválidos. Revísalo.",
      PRODUCTO_NO_EXISTE: "Un producto ya no existe en la carta. Revisa tu pedido.",
      DEMASIADOS_PEDIDOS: "Ya enviaste varios pedidos. Espera unos minutos o escríbenos por WhatsApp.",
      LIMITE_PRODUCTOS: "Llegaste al máximo de 300 platos.",
      LIMITE_CATEGORIAS: "Llegaste al máximo de 40 categorías.",
      SLUG_INVALIDO: "El enlace solo puede tener minúsculas, números y guiones (3 a 40).",
      SLUG_EN_USO: "Ese enlace ya está en uso.",
      USUARIO_NO_EXISTE: "Ese correo no tiene usuario. Créalo primero en Supabase → Authentication.",
      FOREIGN_KEY: "No se puede borrar: la categoría todavía tiene platos.",
      IMAGEN: "No se pudo procesar la imagen.",
      RED: "Sin conexión con el servidor. Intenta de nuevo.",
      SESION: "Tu sesión expiró. Vuelve a ingresar.",
      PERMISO: "No tienes permiso para esta acción."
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

  /** Enlace de WhatsApp. numero: 9 dígitos peruanos (se antepone 51). */
  const wspLink = (msg, numero) => {
    const n = cleanPhone(numero);
    return `https://wa.me/${/^9\d{8}$/.test(n) ? "51" + n : ""}?text=${encodeURIComponent(msg)}`;
  };

  /** Negocio de la URL: ?n=slug  ó  /slug (vía 404.html)  ó  el de config. */
  function slugActual() {
    const q = new URLSearchParams(location.search).get("n");
    const s = String(q || "").trim().toLowerCase();
    if (SLUG_RE.test(s)) return s;
    const d = String(APP_CONFIG.negocioPorDefecto || "").toLowerCase();
    return SLUG_RE.test(d) ? d : "";
  }

  /** Aplica los colores del negocio (con texto legible sobre ellos). */
  function aplicarTema(c1, c2) {
    const r = document.documentElement.style;
    const lum = hex => {
      const [R, G, B] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    };
    if (HEX_RE.test(c1)) { r.setProperty("--yellow", c1); r.setProperty("--on-yellow", lum(c1) > 0.4 ? "#1a0f00" : "#ffffff"); }
    if (HEX_RE.test(c2)) { r.setProperty("--red", c2); r.setProperty("--on-red", lum(c2) > 0.5 ? "#1a0f00" : "#ffffff"); }
  }

  /* ---------- Toast ---------- */
  let tt;
  function toast(t, ms = 2400, icon = "") {
    const el = document.getElementById("toast");
    if (!el) return;
    el.innerHTML = (icon ? ICON(icon) : "") + `<span>${esc(t)}</span>`;
    el.classList.add("show");
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove("show"), ms);
  }

  /* Si una foto no carga, se muestra el icono SVG del plato. */
  document.addEventListener("error", e => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.icon) return;
    const span = document.createElement("span");
    span.className = img.dataset.fallbackClass || "ph-icon";
    span.innerHTML = ICON(img.dataset.icon);
    img.replaceWith(span);
  }, true);

  window.U = Object.freeze({
    MONEDA, esc, toCents, money, moneyCorto, normalize, safePath, SLUG_RE, ICONO_RE, HEX_RE, CODIGO_RE,
    TAGS, PAGOS, cleanProduct, cleanNegocio, ESTADOS, FLUJO, FINALES, cleanPhone, validarCliente,
    mensajeError, fmtHora, fmtFecha, wspLink, slugActual, aplicarTema, toast
  });
})();
