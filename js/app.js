/* ===== Antojitos al Paso · Carta pública ===== */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const { esc, money, toCents, normalize, TAGS, validarCliente, mensajeError, wspLink, toast, CODIGO_RE } = U;

  const CART_KEY = "antojitos_cart_v2";
  const MIS_PEDIDOS_KEY = "antojitos_mis_pedidos_v1";
  const MAX_QTY = 50;
  const REFRESH_MS = 60000;

  let productos = PRODUCTOS_BASE.map(U.cleanProduct).filter(Boolean);
  let ajustes = { tienda_abierta: true, costo_delivery: NEGOCIO.costoDeliveryDefault, mensaje: "" };
  let filtro = "todos";
  let texto = "";
  let enviando = false;
  let cargado = false;

  /* ---------- Carrito (validado al cargar) ---------- */
  let cart = {};
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [id, q] of Object.entries(raw)) {
        const n = Number(q);
        if (/^\d{1,6}$/.test(id) && Number.isInteger(n) && n > 0) cart[id] = Math.min(n, MAX_QTY);
      }
    }
  } catch { cart = {}; }
  const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} };
  const byId = id => productos.find(p => p.id === Number(id));
  const catName = id => (CATEGORIAS.find(c => c.id === id) || {}).nombre || "";

  /* ---------- Datos fijos del negocio ---------- */
  $$(".js-wsp-direct").forEach(a => {
    a.href = wspLink(`Hola ${NEGOCIO.nombre} 👋, quiero hacer una consulta.`);
    a.target = "_blank"; a.rel = "noopener noreferrer";
  });
  $("#mapsBtn").href = NEGOCIO.mapsUrl;
  $("#footPhone").textContent = NEGOCIO.telefonoVisible;
  $("#horario").textContent = NEGOCIO.horario;
  $("#cliPago").innerHTML = `<option value="">💳 Método de pago *</option>` +
    NEGOCIO.metodosPago.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("");

  /* ---------- Mis pedidos (acceso al seguimiento) ---------- */
  function misPedidos() {
    try {
      const a = JSON.parse(localStorage.getItem(MIS_PEDIDOS_KEY));
      return Array.isArray(a) ? a.filter(x => CODIGO_RE.test(x?.codigo)) : [];
    } catch { return []; }
  }
  function guardarMiPedido(codigo) {
    const a = [{ codigo, at: Date.now() }, ...misPedidos().filter(x => x.codigo !== codigo)].slice(0, 10);
    try { localStorage.setItem(MIS_PEDIDOS_KEY, JSON.stringify(a)); } catch {}
    pintarTrackChip();
  }
  const trackUrl = codigo => new URL(`seguimiento.html?c=${encodeURIComponent(codigo)}`, location.href).href;
  function pintarTrackChip() {
    const ultimo = misPedidos()[0];
    const chip = $("#trackChip");
    // Se muestra durante 6 horas tras el último pedido
    if (ultimo && Date.now() - ultimo.at < 6 * 3600 * 1000) {
      chip.href = trackUrl(ultimo.codigo);
      chip.hidden = false;
      $("#navTrack").href = chip.href;
    } else chip.hidden = true;
  }

  /* ---------- Tabs y búsqueda ---------- */
  const tabs = $("#tabs");
  tabs.innerHTML = CATEGORIAS.map(c =>
    `<button class="tab ${c.id === filtro ? "active" : ""}" type="button" role="tab" aria-selected="${c.id === filtro}" data-cat="${esc(c.id)}">${esc(c.icono)} ${esc(c.nombre)}</button>`
  ).join("");
  tabs.addEventListener("click", e => {
    const b = e.target.closest(".tab"); if (!b) return;
    filtro = b.dataset.cat;
    $$(".tab", tabs).forEach(t => { t.classList.toggle("active", t === b); t.setAttribute("aria-selected", t === b); });
    render();
  });
  let searchT;
  $("#search").addEventListener("input", e => {
    clearTimeout(searchT);
    searchT = setTimeout(() => { texto = normalize(e.target.value.trim()); render(); }, 120);
  });

  /* ---------- Render de la carta ---------- */
  function cardControls(p) {
    if (!p.disponible) return `<span class="sold-out">Agotado</span>`;
    const q = cart[p.id] || 0;
    return q
      ? `<div class="qty"><button type="button" data-act="minus" data-id="${p.id}" aria-label="Quitar uno de ${esc(p.nombre)}">−</button><span>${q}</span><button type="button" data-act="plus" data-id="${p.id}" aria-label="Agregar otro ${esc(p.nombre)}">+</button></div>`
      : `<button class="add" type="button" data-act="plus" data-id="${p.id}" ${ajustes.tienda_abierta ? "" : "disabled"}>+ Agregar</button>`;
  }

  function media(p) {
    return p.img
      ? `<img src="${esc(p.img)}" alt="${esc(p.nombre)}" loading="lazy" decoding="async" width="800" height="600" data-emoji="${esc(p.emoji)}">`
      : `<span class="emoji">${esc(p.emoji)}</span>`;
  }

  function render() {
    const list = productos.filter(p =>
      (filtro === "todos" || p.cat === filtro) &&
      (!texto || normalize(`${p.nombre} ${p.desc}`).includes(texto))
    );
    $("#empty").hidden = list.length > 0;
    $("#grid").innerHTML = list.map((p, i) => `
      <article class="card ${p.disponible ? "" : "is-out"}" style="animation-delay:${Math.min(i, 12) * 40}ms">
        <div class="card-media">
          ${media(p)}
          ${!p.disponible ? `<span class="badge out">Agotado</span>` : p.tag ? `<span class="badge ${p.tag}">${TAGS[p.tag]}</span>` : ""}
        </div>
        <div class="card-body">
          <span class="card-cat">${esc(catName(p.cat))}</span>
          <h3>${esc(p.nombre)}</h3>
          <p>${esc(p.desc)}</p>
          <div class="card-foot">
            <span class="price"><small>${esc(NEGOCIO.moneda)}</small>${(p.cents / 100).toFixed(2)}</span>
            <div class="ctrl" data-ctrl="${p.id}">${cardControls(p)}</div>
          </div>
        </div>
      </article>`).join("");
  }

  function pintarHero() {
    const brasa = productos.filter(p => p.cat === "brasa" && p.disponible);
    if (brasa.length) $("#statDesde").textContent = money(Math.min(...brasa.map(p => p.cents))).replace(".00", "");
    const entero = byId(1);
    if (entero) $("#chipPrecio").textContent = money(entero.cents).replace(".00", "");
    $("#statDelivery").textContent = money(toCents(ajustes.costo_delivery)).replace(".00", "");
  }

  function pintarBanner() {
    const b = $("#storeBanner");
    const msgs = [];
    if (!ajustes.tienda_abierta) msgs.push("🔒 Por ahora no estamos recibiendo pedidos en línea.");
    if (ajustes.mensaje) msgs.push(ajustes.mensaje);
    if (Store.modo === "demo") msgs.push("🧪 Modo demostración");
    b.textContent = msgs.join(" · ");
    b.hidden = msgs.length === 0;
    document.body.classList.toggle("has-banner", msgs.length > 0);
  }

  /* ---------- Carrito ---------- */
  function change(id, delta) {
    const p = byId(id);
    if (!p) return;
    if (delta > 0 && (!p.disponible || !ajustes.tienda_abierta)) {
      toast(!ajustes.tienda_abierta ? "🔒 No estamos recibiendo pedidos ahora" : `😕 ${p.nombre} está agotado`);
      return;
    }
    const actual = cart[p.id] || 0;
    if (delta > 0 && actual >= MAX_QTY) { toast(`Máximo ${MAX_QTY} unidades por plato`); return; }
    const q = actual + delta;
    if (q <= 0) delete cart[p.id]; else cart[p.id] = q;
    saveCart();
    const ctrl = $(`[data-ctrl="${p.id}"]`);
    if (ctrl) ctrl.innerHTML = cardControls(p);
    renderCart();
    if (delta > 0) {
      toast(`${p.emoji} ${p.nombre} agregado`);
      const b = $("#cartBtn"); b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
    }
  }

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
    change(b.dataset.id, b.dataset.act === "plus" ? 1 : -1);
  });

  /** Quita del carrito lo que ya no existe o está agotado. Devuelve nombres quitados. */
  function sanearCarrito() {
    const quitados = [];
    for (const id of Object.keys(cart)) {
      const p = byId(id);
      if (!p || !p.disponible) { if (p) quitados.push(p.nombre); delete cart[id]; }
    }
    if (quitados.length) saveCart();
    return quitados;
  }

  const tipoActual = () => ($('input[name="tipo"]:checked')?.value === "recojo" ? "recojo" : "delivery");

  function totals() {
    let items = 0, sub = 0;
    for (const [id, q] of Object.entries(cart)) {
      const p = byId(id);
      if (p && p.disponible) { items += q; sub += p.cents * q; }
    }
    const envio = items > 0 && tipoActual() === "delivery" ? toCents(ajustes.costo_delivery) : 0;
    return { items, sub, envio, total: sub + envio };
  }

  function renderCart() {
    const { items, sub, envio, total } = totals();
    $("#cartCount").textContent = items;
    $("#cartSubtotal").textContent = money(sub);
    $("#cartDelivery").textContent = money(envio);
    $("#rowDelivery").hidden = tipoActual() !== "delivery";
    $("#cartTotal").textContent = money(total);
    $("#sendOrder").disabled = items === 0 || enviando || !ajustes.tienda_abierta || !cargado;
    $("#sendOrder").textContent = !ajustes.tienda_abierta ? "🔒 Pedidos cerrados por ahora"
      : enviando ? "Enviando pedido…" : !cargado ? "Cargando carta…" : `Confirmar pedido · ${money(total)}`;
    const ids = Object.keys(cart).filter(id => byId(id));
    $("#cartItems").innerHTML = ids.length
      ? ids.map(id => {
          const p = byId(id);
          const thumb = p.img
            ? `<img src="${esc(p.img)}" alt="" loading="lazy" data-emoji="${esc(p.emoji)}" data-fallback-class="ci-emoji-txt">`
            : `<span class="ci-emoji-txt">${esc(p.emoji)}</span>`;
          return `
          <div class="ci ${p.disponible ? "" : "is-out"}">
            <div class="ci-emoji">${thumb}</div>
            <div class="ci-info"><b>${esc(p.nombre)}</b><span>${money(p.cents * cart[id])}</span></div>
            <div class="qty"><button type="button" data-act="minus" data-id="${p.id}" aria-label="Quitar">−</button><span>${cart[id]}</span><button type="button" data-act="plus" data-id="${p.id}" aria-label="Agregar">+</button></div>
          </div>`;
        }).join("")
      : `<div class="cart-empty"><div>🍗</div>Tu pedido está vacío.<br>¡Agrega algo rico de la carta!</div>`;
  }

  /* ---------- Drawer ---------- */
  const drawer = $("#drawer"), overlay = $("#overlay");
  let lastFocus = null;
  const openCart = () => {
    lastFocus = document.activeElement;
    drawer.classList.add("open"); overlay.classList.add("show");
    drawer.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
    setTimeout(() => $("#closeCart").focus(), 50);
  };
  const closeCart = () => {
    drawer.classList.remove("open"); overlay.classList.remove("show");
    drawer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("no-scroll");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  $("#cartBtn").addEventListener("click", openCart);
  $("#closeCart").addEventListener("click", closeCart);
  overlay.addEventListener("click", closeCart);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!$("#okModal").hidden) cerrarModal(); else closeCart();
  });

  $("#clearCart").addEventListener("click", () => {
    if (!Object.keys(cart).length) return;
    if (!confirm("¿Vaciar tu pedido?")) return;
    cart = {}; saveCart(); renderCart(); render();
  });

  $$('input[name="tipo"]').forEach(r => r.addEventListener("change", () => {
    $("#cliDireccion").hidden = tipoActual() !== "delivery";
    renderCart();
  }));

  // Guarda los datos del cliente para el próximo pedido (solo en su dispositivo)
  const CLIENTE_KEY = "antojitos_cliente_v1";
  try {
    const c = JSON.parse(localStorage.getItem(CLIENTE_KEY)) || {};
    if (typeof c.nombre === "string") $("#cliNombre").value = c.nombre.slice(0, 60);
    if (typeof c.telefono === "string") $("#cliTelefono").value = c.telefono.slice(0, 15);
    if (typeof c.direccion === "string") $("#cliDireccion").value = c.direccion.slice(0, 200);
    if (NEGOCIO.metodosPago.includes(c.pago)) $("#cliPago").value = c.pago;
  } catch {}

  /* ---------- Enviar pedido ---------- */
  function mensajeWhatsApp(r, codigo) {
    const lineas = (r.items || []).map(it => `• ${it.qty} x ${it.nombre} — ${money(toCents(it.precio) * it.qty)}`);
    return [
      `🔥 *NUEVO PEDIDO${codigo ? ` #${codigo}` : ""} · ${NEGOCIO.nombre.toUpperCase()}*`, "",
      ...lineas, "",
      `Subtotal: ${money(toCents(r.subtotal))}`,
      r.tipo === "delivery" && `🛵 Delivery: ${money(toCents(r.costo_delivery))}`,
      `*TOTAL: ${money(toCents(r.total))}*`, "",
      `🧾 Tipo: ${r.tipo === "delivery" ? "Delivery" : "Recojo en local"}`,
      `💳 Pago: ${r.pago}`,
      `👤 Nombre: ${r.nombre}`,
      `📞 Celular: ${r.telefono}`,
      r.tipo === "delivery" && r.direccion && `📍 Dirección: ${r.direccion}`,
      r.nota && `📝 Nota: ${r.nota}`,
      codigo ? "" : null, codigo ? `🔎 Seguimiento: ${trackUrl(codigo)}` : null
    ].filter(x => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  const modal = $("#okModal");
  function abrirModal({ titulo, codigo, totalTxt, wspMsg, track }) {
    $("#okTitle").textContent = titulo;
    $("#okCode").textContent = codigo || "";
    $("#okCode").hidden = !codigo;
    modal.querySelector(".muted").hidden = !codigo;
    $("#okTotal").textContent = totalTxt || "";
    $("#okWsp").href = wspLink(wspMsg);
    $("#okTrack").hidden = !track;
    if (track) $("#okTrack").href = track;
    modal.hidden = false;
    document.body.classList.add("no-scroll");
    setTimeout(() => $("#okWsp").focus(), 50);
  }
  function cerrarModal() {
    modal.hidden = true;
    document.body.classList.remove("no-scroll");
  }
  $("#okClose").addEventListener("click", cerrarModal);
  modal.addEventListener("click", e => { if (e.target === modal) cerrarModal(); });

  function marcarCampo(campo) {
    const map = { nombre: "#cliNombre", telefono: "#cliTelefono", direccion: "#cliDireccion", pago: "#cliPago", nota: "#cliNota" };
    const el = map[campo] && $(map[campo]);
    if (el) { el.classList.add("invalid"); el.focus(); }
  }
  $$("#orderForm .field").forEach(f => f.addEventListener("input", () => f.classList.remove("invalid")));

  $("#orderForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (enviando) return;
    if (!ajustes.tienda_abierta) { toast("🔒 No estamos recibiendo pedidos ahora"); return; }
    const quitados = sanearCarrito();
    if (quitados.length) { render(); renderCart(); toast(`😕 Agotado: ${quitados.join(", ")}`, 3500); return; }
    const { items } = totals();
    if (!items) return;

    const v = validarCliente({
      tipo: tipoActual(), nombre: $("#cliNombre").value, telefono: $("#cliTelefono").value,
      direccion: $("#cliDireccion").value, nota: $("#cliNota").value, pago: $("#cliPago").value
    });
    if (!v.ok) { toast(v.error, 3000); marcarCampo(v.campo); return; }

    const lista = Object.entries(cart).map(([id, qty]) => ({ id: Number(id), qty }));
    try { localStorage.setItem(CLIENTE_KEY, JSON.stringify({ nombre: v.datos.nombre, telefono: v.datos.telefono, direccion: v.datos.direccion, pago: v.datos.pago })); } catch {}

    enviando = true; renderCart();
    try {
      const r = await Store.crearPedido(lista, v.datos);
      if (!r || !CODIGO_RE.test(r.codigo)) throw new Store.AppError("RESPUESTA");
      guardarMiPedido(r.codigo);
      cart = {}; saveCart();
      $("#cliNota").value = "";
      render(); renderCart(); closeCart();
      abrirModal({
        titulo: "¡Pedido recibido!",
        codigo: r.codigo,
        totalTxt: `Total ${money(toCents(r.total))} · ${r.tipo === "delivery" ? "Delivery" : "Recojo en local"}`,
        wspMsg: mensajeWhatsApp(r, r.codigo),
        track: trackUrl(r.codigo)
      });
    } catch (err) {
      const code = String(err?.code || err?.message || "");
      if (code.startsWith("AGOTADO:") || code.includes("PRODUCTO_NO_EXISTE")) {
        toast(mensajeError(err), 4000);
        await cargarCatalogo();               // refresca stock real
      } else if (code === "RED" || code === "RESPUESTA" || code.startsWith("HTTP_5")) {
        // Plan B: el servidor no responde → el pedido se puede enviar igual por WhatsApp
        const { sub, envio, total } = totals();
        const r = {
          items: Object.entries(cart).map(([id, qty]) => ({ p: byId(id), qty }))
            .filter(x => x.p && x.p.disponible).map(({ p, qty }) => ({ nombre: p.nombre, precio: p.precio, qty })),
          subtotal: sub / 100, costo_delivery: envio / 100, total: total / 100, ...v.datos
        };
        closeCart();
        abrirModal({
          titulo: "Sin conexión con el sistema",
          totalTxt: "No pudimos registrar tu pedido en línea. Envíalo por WhatsApp y te atendemos igual.",
          wspMsg: mensajeWhatsApp(r, ""),
          track: ""
        });
      } else {
        toast(mensajeError(err), 4000);
      }
    } finally {
      enviando = false; renderCart();
    }
  });

  /* ---------- Carga de la carta (Supabase o demo) ---------- */
  let cargando = null;
  async function cargarCatalogo() {
    if (cargando) return cargando;
    cargando = (async () => {
      try {
        const c = await Store.catalogo();
        if (c.productos.length) productos = c.productos;
        ajustes = c.ajustes;
        cargado = true;
        $("#loadError").hidden = true;
        const quitados = sanearCarrito();
        if (quitados.length) toast(`😕 Se agotó: ${quitados.join(", ")}. Lo quitamos de tu pedido.`, 4000);
      } catch {
        // Si falla, se sigue mostrando la última carta conocida
        $("#loadError").hidden = !!cargado;
        if (!cargado) { cargado = true; ajustes = { ...ajustes }; }
      } finally {
        cargando = null;
        pintarBanner(); pintarHero(); render(); renderCart();
      }
    })();
    return cargando;
  }
  $("#retryLoad").addEventListener("click", cargarCatalogo);

  // Refresca stock periódicamente y al volver a la pestaña
  setInterval(() => { if (!document.hidden && !enviando) cargarCatalogo(); }, REFRESH_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !enviando) cargarCatalogo(); });
  // Modo demo: si el admin cambia algo en otra pestaña, se refleja al instante
  addEventListener("storage", e => { if (Store.demoKeys.includes(e.key)) cargarCatalogo(); });

  /* ---------- Nav + reveal ---------- */
  const nav = $("#nav");
  addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 30), { passive: true });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { threshold: .15 });
    $$(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 6) * 80}ms`; io.observe(el); });
  } else $$(".reveal").forEach(el => el.classList.add("in"));

  /* ---------- Partículas de brasa ---------- */
  const cv = $("#embers"), ctx = cv.getContext && cv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (ctx && !reduce) {
    let W, H, parts = [];
    const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    const spawn = () => ({ x: Math.random() * W, y: H + 10, r: Math.random() * 2.2 + .6, vy: Math.random() * .8 + .3,
      vx: (Math.random() - .5) * .4, life: 1, hue: 20 + Math.random() * 30 });
    const tick = () => {
      ctx.clearRect(0, 0, W, H);
      if (parts.length < 45) parts.push(spawn());
      for (const p of parts) {
        p.y -= p.vy; p.x += p.vx + Math.sin(p.y / 40) * .2; p.life -= .0025;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue},100%,55%,${Math.max(p.life, 0) * .8})`;
        ctx.shadowBlur = 8; ctx.shadowColor = `hsl(${p.hue},100%,50%)`; ctx.fill();
      }
      parts = parts.filter(p => p.life > 0 && p.y > -10);
      requestAnimationFrame(tick);
    };
    resize(); addEventListener("resize", resize); tick();
  }

  /* ---------- Inicio ---------- */
  $("#cliDireccion").hidden = tipoActual() !== "delivery";
  pintarTrackChip();
  pintarBanner(); pintarHero(); render(); renderCart();
  cargarCatalogo();
})();
