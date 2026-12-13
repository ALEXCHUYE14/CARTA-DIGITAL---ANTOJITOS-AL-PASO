/* ===== Carta pública (multi-negocio) ===== */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const { esc, money, moneyCorto, toCents, normalize, TAGS, PAGOS, validarCliente, mensajeError, wspLink, toast, CODIGO_RE } = U;

  const SLUG = U.slugActual();
  const CART_KEY = `cd_cart_${SLUG}`;
  const MIS_PEDIDOS_KEY = "cd_mis_pedidos_v1";
  const CLIENTE_KEY = "cd_cliente_v1";
  const MAX_QTY = 50;
  const REFRESH_MS = 180000;   // revisa si la carta cambió cada 3 min (solo la versión: pocos bytes)

  let negocio = U.cleanNegocio({});
  let categorias = [];
  let productos = [];
  let filtro = "todos";
  let texto = "";
  let enviando = false;
  let listo = false;

  /* ---------- Estados de pantalla ---------- */
  function pantalla(icon, titulo, textoP, reintentar) {
    $("#site").hidden = true;
    $("#stateScreen").hidden = false;
    $("#stateIcon").innerHTML = ICON(icon);
    $("#stateTitle").textContent = titulo;
    $("#stateText").textContent = textoP;
    $("#stateRetry").hidden = !reintentar;
    document.body.classList.remove("is-loading");
  }
  $("#stateRetry").addEventListener("click", () => location.reload());

  if (!Store.configurado) { pantalla("warning", "Carta sin configurar", "Falta configurar el servidor en js/config.js.", false); return; }
  if (!SLUG) { pantalla("search", "Carta no encontrada", "Revisa el enlace que te compartieron.", false); return; }

  /* ---------- Carrito (validado al cargar) ----------
     Cada línea: { id, qty, op: [[grupo, opción]...], nota, et: [etiquetas al elegir] }
     La clave une plato + opciones + nota: el mismo plato con otras opciones es otra línea. */
  const MAX_LINEAS = 30;
  const normOp = op => {
    const vistos = new Set();
    return (Array.isArray(op) ? op : [])
      .filter(par => Array.isArray(par) && par.length === 2 && par.every(n => Number.isInteger(n) && n >= 0 && n < 100))
      .map(([g, i]) => [g, i])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .filter(([g, i]) => { const k = g * 100 + i; if (vistos.has(k)) return false; vistos.add(k); return true; })
      .slice(0, 72);
  };
  const limpiarNota = t => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const claveLinea = (id, op, nota) => `${Number(id)}|${op.map(p => p.join(".")).join(",")}|${nota.toLowerCase()}`;
  let cart = {};
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        if (Object.keys(cart).length >= MAX_LINEAS) break;
        let l = null;
        if (typeof v === "number") {   // formato anterior { id: cantidad }
          if (/^\d{1,15}$/.test(k)) l = { id: Number(k), qty: v, op: [], nota: "", et: [] };
        } else if (v && typeof v === "object") {
          l = { id: Number(v.id), qty: Number(v.qty), op: normOp(v.op), nota: limpiarNota(v.nota),
                et: Array.isArray(v.et) ? v.et.filter(x => typeof x === "string").map(x => x.slice(0, 90)).slice(0, 72) : [] };
        }
        if (l && Number.isSafeInteger(l.id) && l.id > 0 && Number.isInteger(l.qty) && l.qty > 0) {
          l.qty = Math.min(l.qty, MAX_QTY);
          cart[claveLinea(l.id, l.op, l.nota)] = l;
        }
      }
    }
  } catch { cart = {}; }
  const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} };
  const lineas = () => Object.entries(cart);
  const etiquetas = (p, op) => op.map(([g, i]) => `${p.op[g].nombre}: ${p.op[g].items[i].nombre}`);
  /** ¿Las opciones guardadas siguen existiendo y significan lo mismo? (el negocio pudo editarlas) */
  function lineaValida(p, l) {
    if (!p || !p.disponible) return false;
    if (l.op.some(([g, i]) => !p.op[g] || !p.op[g].items[i])) return false;
    if (p.op.some((g, gi) => { const n = l.op.filter(x => x[0] === gi).length; return n < g.min || n > g.max; })) return false;
    return etiquetas(p, l.op).join("\n") === l.et.join("\n");
  }
  const centsLinea = (p, l) => p.cents + l.op.reduce((s, [g, i]) => s + (p.op[g]?.items[i]?.cents || 0), 0);
  const qtyDe = id => lineas().reduce((s, [, l]) => s + (l.id === Number(id) ? l.qty : 0), 0);
  const byId = id => productos.find(p => p.id === Number(id));
  const catById = id => categorias.find(c => c.id === Number(id));
  const enlaceCarta = () => new URL(`./?n=${encodeURIComponent(SLUG)}`, location.href).href;

  /* ---------- Mis pedidos ---------- */
  function misPedidos() {
    try {
      const a = JSON.parse(localStorage.getItem(MIS_PEDIDOS_KEY));
      return Array.isArray(a) ? a.filter(x => CODIGO_RE.test(x?.codigo)) : [];
    } catch { return []; }
  }
  function guardarMiPedido(codigo) {
    const a = [{ codigo, slug: SLUG, at: Date.now() }, ...misPedidos().filter(x => x.codigo !== codigo)].slice(0, 10);
    try { localStorage.setItem(MIS_PEDIDOS_KEY, JSON.stringify(a)); } catch {}
    pintarTrackChip();
  }
  const trackUrl = codigo => new URL(`seguimiento.html?c=${encodeURIComponent(codigo)}`, location.href).href;
  function pintarTrackChip() {
    const ultimo = misPedidos().find(x => x.slug === SLUG);
    const chip = $("#trackChip");
    if (ultimo && Date.now() - ultimo.at < 6 * 3600 * 1000) {
      chip.href = trackUrl(ultimo.codigo);
      chip.innerHTML = `${ICON("moto")}<span>Seguir mi pedido</span>`;
      chip.hidden = false;
      $("#navTrack").href = chip.href;
    } else chip.hidden = true;
  }

  /* ---------- Pintar datos del negocio ---------- */
  function pintarNegocio() {
    const n = negocio;
    U.aplicarTema(n.color1, n.color2);
    document.title = `${n.nombre} · Carta Digital`;

    const logo = Store.mediaUrl(n.logo);
    $("#brand").innerHTML = logo
      ? `<img src="${esc(logo)}" alt="${esc(n.nombre)}" class="brand-logo">`
      : `<span class="brand-mark">${esc(n.nombre.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase())}</span><span class="brand-text">${esc(n.nombre)}</span>`;

    $("#heroKicker").innerHTML = `${ICON("flame")}<span>${esc(n.ciudad || "Carta digital")}</span>`;
    const palabras = n.nombre.split(/\s+/);
    const script = palabras.length > 1 ? palabras[0] : "";
    const resto = palabras.length > 1 ? palabras.slice(1).join(" ") : n.nombre;
    $("#heroTitle").innerHTML = `${script ? `<span class="script">${esc(script)}</span>` : ""}<span class="big">${esc(resto.toUpperCase())}</span>${n.eslogan ? `<span class="amp">${esc(n.eslogan)}</span>` : ""}`;

    const conWsp = !!n.whatsapp;
    const telVisible = conWsp ? n.whatsapp.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : "";
    $$(".js-wsp-direct").forEach(a => {
      a.hidden = !conWsp;
      if (conWsp) { a.href = wspLink(`Hola ${n.nombre}, quiero hacer una consulta.`, n.whatsapp); a.target = "_blank"; a.rel = "noopener noreferrer"; }
    });
    $("#heroWsp").innerHTML = `${ICON("whatsapp")} WhatsApp ${esc(telVisible)}`;
    $("#locWsp").innerHTML = `${ICON("whatsapp")} Escríbenos`;

    const portada = Store.mediaUrl(n.portada) || Store.mediaUrl(productos.find(p => p.img)?.img);
    const plate = $("#plate");
    $$(".plate-photo, .plate-emoji", plate).forEach(e => e.remove());
    plate.insertAdjacentHTML("afterbegin", portada
      ? `<img class="plate-photo" src="${esc(portada)}" alt="" data-icon="plato" data-fallback-class="plate-emoji">`
      : `<span class="plate-emoji">${ICON("plato")}</span>`);

    $("#locDir").textContent = n.direccion || n.nombre;
    $("#locCiudad").textContent = n.ciudad;
    $("#horario").innerHTML = n.horario ? `${ICON("clock")}<span>${esc(n.horario)}</span>` : "";
    const mapsQ = [n.direccion, n.ciudad].filter(Boolean).join(", ");
    $("#mapsBtn").hidden = !mapsQ;
    $("#mapsBtn").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQ)}`;
    $("#mapsBtn").innerHTML = `${ICON("pin")} Cómo llegar`;
    $("#ubicacion").hidden = !n.direccion && !n.ciudad && !n.horario;

    $("#footLogo").hidden = !logo;
    if (logo) $("#footLogo").src = logo;
    $("#footName").textContent = n.nombre;
    $("#footPhone").textContent = telVisible ? `· WhatsApp ${telVisible}` : "";
    $("#footCredit").textContent = APP_CONFIG.credito || APP_CONFIG.plataforma || "";

    // Tipo de pedido y pagos (solo lo que el negocio ofrece)
    const tipos = [n.delivery_activo && ["delivery", "moto", "Delivery"], n.recojo_activo && ["recojo", "store", "Recojo"]].filter(Boolean);
    const tipoPrevio = tipoActual();
    $("#orderType").innerHTML = tipos.map(([v, ic, l], i) =>
      `<label><input type="radio" name="tipo" value="${v}" ${(tipoPrevio === v || (!tipos.some(t => t[0] === tipoPrevio) && i === 0)) ? "checked" : ""}> ${ICON(ic)} ${l}</label>`).join("");
    const pagoPrevio = $('input[name="pago"]:checked')?.value || leerCliente().pago;
    $("#payOpts").innerHTML = n.metodos_pago.map(m =>
      `<label><input type="radio" name="pago" value="${esc(m)}" ${m === pagoPrevio ? "checked" : ""}> ${ICON(PAGOS[m] || "wallet")} ${esc(m)}</label>`).join("");
    $("#cliDireccion").hidden = tipoActual() !== "delivery";
    pintarBanner();
  }

  function pintarHero() {
    const disp = productos.filter(p => p.disponible);
    const stats = [];
    if (disp.length) stats.push(`<div><b>${moneyCorto(Math.min(...disp.map(p => p.cents)))}</b><span>platos desde</span></div>`);
    if (negocio.delivery_activo) stats.push(`<div><b>${negocio.costo_delivery ? moneyCorto(toCents(negocio.costo_delivery)) : "Gratis"}</b><span>costo de delivery</span></div>`);
    stats.push(`<div><b class="stat-ic">${ICON("moto")}</b><span>seguimiento en vivo</span></div>`);
    $("#heroStats").innerHTML = stats.join("");

    const estrella = productos.find(p => p.tag === "top" && p.disponible) || disp[0];
    const chip = $("#priceChip");
    chip.hidden = !estrella;
    if (estrella) chip.innerHTML = `${esc(estrella.nombre)}<br><b>${moneyCorto(estrella.cents)}</b>`;

    const top = productos.filter(p => p.tag === "top").concat(productos.filter(p => p.tag !== "top")).slice(0, 6).map(p => p.nombre.toUpperCase());
    const linea = top.map(t => `<span>${esc(t)}</span>${ICON("star", "mq-star")}`).join("");
    $("#marquee").innerHTML = linea + linea;
  }

  function pintarBanner() {
    const b = $("#storeBanner");
    const msgs = [];
    if (!negocio.manual) msgs.push("Por ahora no estamos recibiendo pedidos en línea.");
    else if (!negocio.tienda_abierta) msgs.push(negocio.proxima ? `Estamos cerrados · abrimos ${negocio.proxima}` : "Estamos fuera de nuestro horario de atención.");
    if (negocio.mensaje) msgs.push(negocio.mensaje);
    b.innerHTML = msgs.length ? `${ICON(negocio.tienda_abierta ? "megaphone" : "lock")}<span>${esc(msgs.join(" · "))}</span>` : "";
    b.hidden = !msgs.length;
    document.body.classList.toggle("has-banner", msgs.length > 0);
  }

  /* ---------- Tabs y búsqueda ---------- */
  function pintarTabs() {
    const ids = new Set(["todos", ...categorias.map(c => String(c.id))]);
    if (!ids.has(filtro)) filtro = "todos";
    const tabs = [{ id: "todos", nombre: "Todo", icono: "flame" }, ...categorias];
    $("#tabs").innerHTML = tabs.map(c =>
      `<button class="tab ${String(c.id) === filtro ? "active" : ""}" type="button" role="tab" aria-selected="${String(c.id) === filtro}" data-cat="${esc(c.id)}">${ICON(c.icono)}<span>${esc(c.nombre)}</span></button>`).join("");
  }
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest(".tab"); if (!b) return;
    filtro = b.dataset.cat;
    $$(".tab", $("#tabs")).forEach(t => { t.classList.toggle("active", t === b); t.setAttribute("aria-selected", t === b); });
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
    if (p.fuera) return `<span class="sold-out soon">${ICON("clock")} ${esc(p.fuera)}</span>`;
    const cerrado = negocio.tienda_abierta ? "" : "disabled";
    if (p.op.length) {
      const q = qtyDe(p.id);
      return `<button class="add" type="button" data-act="ver" data-id="${p.id}" ${cerrado}>${ICON("plus")} ${q ? `Agregar <b class="add-n">${q}</b>` : "Elegir"}</button>`;
    }
    const k = claveLinea(p.id, [], "");
    const q = cart[k]?.qty || 0;
    return q
      ? `<div class="qty"><button type="button" data-act="minus" data-key="${esc(k)}" aria-label="Quitar uno de ${esc(p.nombre)}">${ICON("minus")}</button><span>${q}</span><button type="button" data-act="plus" data-key="${esc(k)}" data-id="${p.id}" aria-label="Agregar otro ${esc(p.nombre)}">${ICON("plus")}</button></div>`
      : `<button class="add" type="button" data-act="plus" data-id="${p.id}" ${cerrado}>${ICON("plus")} Agregar</button>`;
  }
  const pintarControles = id => { const p = byId(id), c = $(`[data-ctrl="${Number(id)}"]`); if (p && c) c.innerHTML = cardControls(p); };

  function render() {
    const list = productos.filter(p =>
      (filtro === "todos" || String(p.cat) === filtro) &&
      (!texto || normalize(`${p.nombre} ${p.desc}`).includes(texto)));
    $("#empty").hidden = list.length > 0 || !listo;
    $("#grid").innerHTML = list.map((p, i) => {
      const src = Store.mediaUrl(p.img);
      const tag = !p.disponible ? `<span class="badge out">${ICON("lock")} Agotado</span>`
        : p.fuera ? `<span class="badge out">${ICON("clock")} ${esc(franjaTxt(p))}</span>`
        : p.tag ? `<span class="badge ${p.tag}">${ICON(TAGS[p.tag].icon)} ${TAGS[p.tag].label}</span>` : "";
      return `
      <article class="card ${p.disponible && !p.fuera ? "" : "is-out"}" style="animation-delay:${Math.min(i, 12) * 40}ms">
        <div class="card-media" data-act="ver" data-id="${p.id}" role="button" tabindex="0" aria-label="Ver ${esc(p.nombre)}">
          ${src ? `<img src="${esc(src)}" alt="${esc(p.nombre)}" loading="lazy" decoding="async" width="640" height="480" data-icon="${esc(p.icono)}" data-fallback-class="ph-icon">`
                : `<span class="ph-icon">${ICON(p.icono)}</span>`}
          ${tag}
        </div>
        <div class="card-body">
          <span class="card-cat">${ICON(catById(p.cat)?.icono || "plato")}${esc(catById(p.cat)?.nombre || "")}</span>
          <h3>${esc(p.nombre)}</h3>
          <p>${esc(p.desc)}</p>
          ${p.op.length ? `<span class="card-opts">${ICON("sliders")} ${esc(p.op.map(g => g.nombre).join(" · "))}</span>` : ""}
          <div class="card-foot">
            <span class="price">${p.op.some(g => g.items.some(it => it.cents > 0)) ? `<em>desde</em>` : ""}<small>${U.MONEDA}</small>${(p.cents / 100).toFixed(2)}</span>
            <div class="ctrl" data-ctrl="${p.id}">${cardControls(p)}</div>
          </div>
        </div>
      </article>`;
    }).join("");
  }

  /* ---------- Carrito ---------- */
  /* ---------- Efectos: sonido sintetizado (0 descargas) + plato que vuela al carrito ---------- */
  const Fx = (() => {
    const KEY = "cd_sonido_v1";
    let activo = true;
    try { activo = localStorage.getItem(KEY) !== "0"; } catch {}
    let ctx = null;
    let volando = 0;
    const menosMovimiento = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    function audio() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }
    function tono(a, f1, f2, dur, retraso, vol, tipo) {
      const t = a.currentTime + retraso;
      const o = a.createOscillator(), g = a.createGain();
      o.type = tipo;
      o.frequency.setValueAtTime(f1, t);
      o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(a.destination);
      o.start(t); o.stop(t + dur + 0.02);
    }
    const SONIDOS = {
      agregar: a => { tono(a, 520, 880, 0.09, 0, 0.16, "triangle"); tono(a, 880, 1320, 0.12, 0.07, 0.10, "sine"); },
      quitar:  a => tono(a, 600, 340, 0.11, 0, 0.11, "triangle"),
      caer:    a => tono(a, 1500, 1100, 0.06, 0, 0.07, "sine"),
      listo:   a => { [660, 830, 990, 1320].forEach((f, i) => tono(a, f, f * 1.01, 0.16, i * 0.09, 0.12, "sine")); }
    };
    function sonar(nombre) {
      if (!activo || !SONIDOS[nombre]) return;
      try { const a = audio(); if (a) SONIDOS[nombre](a); } catch {}
    }
    function bump() {
      const b = $("#cartBtn"); if (!b) return;
      b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
    }
    /** Miniatura del plato que viaja en arco hasta el carrito. Devuelve false si no se pudo animar. */
    function volar(origen, p) {
      const destino = $("#cartBtn");
      if (!origen || !destino || menosMovimiento?.matches || volando >= 4 || typeof Element.prototype.animate !== "function") return false;
      const o = origen.getBoundingClientRect(), d = destino.getBoundingClientRect();
      if (!o.width || !d.width || o.bottom < 0 || o.top > innerHeight) return false;
      const n = document.createElement("div");
      n.className = "fly";
      n.setAttribute("aria-hidden", "true");
      const img = origen.tagName === "IMG" && origen.complete && origen.naturalWidth ? origen.currentSrc || origen.src : "";
      if (img) { const i = new Image(); i.src = img; i.alt = ""; n.appendChild(i); }
      else n.innerHTML = ICON(p.icono);   // nombre validado por ICON(): seguro
      const T = 72;
      const x0 = o.left + o.width / 2 - T / 2, y0 = o.top + o.height / 2 - T / 2;
      const dx = d.left + d.width / 2 - T / 2 - x0, dy = d.top + d.height / 2 - T / 2 - y0;
      n.style.left = x0 + "px"; n.style.top = y0 + "px";
      document.body.appendChild(n);
      volando++;
      let fin = false;
      const terminar = () => { if (fin) return; fin = true; volando--; n.remove(); bump(); sonar("caer"); };
      const alto = Math.min(140, Math.abs(dx) * 0.35 + 60);
      const anim = n.animate([
        { transform: "translate(0,0) scale(.6) rotate(0)", opacity: 0 },
        { transform: "translate(0,0) scale(1.15) rotate(-8deg)", opacity: 1, offset: 0.12 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - alto}px) scale(.8) rotate(8deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(.22) rotate(0)`, opacity: 0.85 }
      ], { duration: 720, easing: "cubic-bezier(.45,.05,.4,1)", fill: "forwards" });
      anim.onfinish = terminar;
      anim.oncancel = terminar;
      setTimeout(terminar, 1200);   // respaldo si la animación no termina (pestaña oculta)
      return true;
    }
    function pintarBoton() {
      const b = $("#soundBtn"); if (!b) return;
      b.innerHTML = ICON(activo ? "volume" : "volume-off");
      b.setAttribute("aria-pressed", String(activo));
      b.setAttribute("aria-label", activo ? "Sonidos activados" : "Sonidos desactivados");
      b.classList.toggle("off", !activo);
    }
    function alternar() {
      activo = !activo;
      try { localStorage.setItem(KEY, activo ? "1" : "0"); } catch {}
      pintarBoton();
      if (activo) sonar("agregar");
    }
    return { sonar, volar, bump, pintarBoton, alternar };
  })();
  Fx.pintarBoton();
  $("#soundBtn")?.addEventListener("click", Fx.alternar);

  function puedePedir(p) {
    if (p && p.disponible && !p.fuera && negocio.tienda_abierta) return true;
    toast(!negocio.tienda_abierta ? textoCerrado() : p?.fuera ? `${p.nombre}: ${p.fuera.toLowerCase()}` : `${p?.nombre || "El plato"} está agotado`, 2600, "lock");
    return false;
  }
  function celebrar(p, origen, qty = 1) {
    toast(`${qty > 1 ? `${qty} × ` : ""}${p.nombre} agregado`, 1800, "check-circle");
    Fx.sonar("agregar");
    if (!Fx.volar(origen, p)) Fx.bump();
  }
  /** Agrega una línea nueva (o suma a la misma combinación). origen: elemento desde donde vuela la foto. */
  function agregar(p, op, nota, qty, origen) {
    if (!puedePedir(p)) return false;
    op = normOp(op); nota = limpiarNota(nota);
    const k = claveLinea(p.id, op, nota);
    const actual = cart[k]?.qty || 0;
    if (!cart[k] && Object.keys(cart).length >= MAX_LINEAS) { toast(`Máximo ${MAX_LINEAS} platos distintos por pedido`, 2600, "warning"); return false; }
    if (actual >= MAX_QTY) { toast(`Máximo ${MAX_QTY} unidades por plato`); return false; }
    cart[k] = { id: p.id, qty: Math.min(actual + qty, MAX_QTY), op, nota, et: etiquetas(p, op) };
    saveCart(); pintarControles(p.id); renderCart();
    celebrar(p, origen, qty);
    return true;
  }
  function cambiar(k, delta, origenBtn) {
    const l = cart[k]; if (!l) return;
    const p = byId(l.id);
    if (delta > 0) {
      if (!puedePedir(p)) return;
      if (l.qty >= MAX_QTY) { toast(`Máximo ${MAX_QTY} unidades por plato`); return; }
    }
    // La foto se toma ANTES de re-pintar los controles de la tarjeta
    const card = origenBtn?.closest(".card");
    const foto = card ? card.querySelector(".card-media img, .card-media .ph-icon") : null;
    l.qty += delta;
    if (l.qty <= 0) delete cart[k];
    saveCart(); pintarControles(l.id); renderCart();
    if (delta > 0) celebrar(p, foto); else Fx.sonar("quitar");
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b || b.disabled || b.closest("#platoModal")) return;
    const act = b.dataset.act;
    if (act === "ver") { abrirPlato(byId(b.dataset.id), b); return; }
    if (act !== "plus" && act !== "minus") return;
    if (b.dataset.key && cart[b.dataset.key]) { cambiar(b.dataset.key, act === "plus" ? 1 : -1, b); return; }
    const p = byId(b.dataset.id);
    if (act === "plus" && p) {
      if (p.op.length) { abrirPlato(p, b); return; }
      const card = b.closest(".card");
      agregar(p, [], "", 1, card ? card.querySelector(".card-media img, .card-media .ph-icon") : null);
    }
  });
  document.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('.card-media[data-act="ver"]')) { e.preventDefault(); e.target.click(); }
  });

  /* ---------- Ficha del plato: opciones, cantidad y nota ---------- */
  const plModal = $("#platoModal");
  let plP = null, plQty = 1, plOrigen = null, plFoco = null;
  function abrirPlato(p, origen) {
    if (!p) return;
    plP = p; plQty = 1; plFoco = document.activeElement;
    const card = origen?.closest?.(".card");
    plOrigen = card ? card.querySelector(".card-media img, .card-media .ph-icon") : null;
    const src = Store.mediaUrl(p.img);
    $("#plMedia").innerHTML = src ? `<img src="${esc(src)}" alt="" data-icon="${esc(p.icono)}" data-fallback-class="ph-icon">` : `<span class="ph-icon">${ICON(p.icono)}</span>`;
    $("#plTitle").textContent = p.nombre;
    $("#plDesc").textContent = p.desc;
    $("#plDesc").hidden = !p.desc;
    $("#plGrupos").innerHTML = p.op.map((g, gi) => {
      const uno = g.max === 1;
      const regla = g.min === 0 ? (uno ? "Opcional" : `Opcional · hasta ${g.max}`)
        : g.min === g.max ? `Obligatorio · elige ${g.min}` : `Obligatorio · elige de ${g.min} a ${g.max}`;
      return `<fieldset class="pl-grupo" data-g="${gi}">
        <legend><b>${esc(g.nombre)}</b><span class="pl-regla ${g.min ? "req" : ""}">${esc(regla)}</span></legend>
        ${g.items.map((it, ii) => `<label class="pl-op"><input type="${uno ? "radio" : "checkbox"}" name="pl-g${gi}" value="${ii}"><span>${esc(it.nombre)}</span>${it.cents ? `<em>+ ${money(it.cents)}</em>` : ""}</label>`).join("")}
      </fieldset>`;
    }).join("");
    $("#plNota").value = "";
    pintarPlato();
    plModal.hidden = false;
    document.body.classList.add("no-scroll");
    setTimeout(() => $("[data-pl-cerrar]", plModal).focus(), 50);
  }
  function cerrarPlato() {
    if (plModal.hidden) return;
    plModal.hidden = true;
    if ($("#drawer").classList.contains("open") === false) document.body.classList.remove("no-scroll");
    if (plFoco && plFoco.isConnected && plFoco.focus) plFoco.focus();
  }
  const opElegidas = () => $$("#plGrupos input:checked").map(i => [Number(i.closest("[data-g]").dataset.g), Number(i.value)]);
  function pintarPlato() {
    if (!plP) return;
    const unit = centsLinea(plP, { op: opElegidas() });
    $("#plQty").textContent = plQty;
    const b = $("#plAdd");
    b.disabled = !plP.disponible || !!plP.fuera || !negocio.tienda_abierta;
    b.textContent = !negocio.tienda_abierta ? textoCerrado() : !plP.disponible ? "Agotado" : plP.fuera ? plP.fuera
      : `Agregar ${plQty > 1 ? `${plQty} ` : ""}· ${money(unit * plQty)}`;
  }
  $("#plGrupos").addEventListener("change", e => {
    const fs = e.target.closest("[data-g]"); if (!fs || !plP) return;
    const g = plP.op[Number(fs.dataset.g)];
    if (e.target.type === "checkbox" && e.target.checked && $$("input:checked", fs).length > g.max) {
      e.target.checked = false;
      toast(`Máximo ${g.max} en ${g.nombre}`, 2000, "warning");
    }
    fs.classList.remove("invalid");
    pintarPlato();
  });
  plModal.addEventListener("click", e => {
    if (e.target === plModal || e.target.closest("[data-pl-cerrar]")) { cerrarPlato(); return; }
    const b = e.target.closest("[data-pl]"); if (!b) return;
    plQty = Math.max(1, Math.min(MAX_QTY, plQty + (b.dataset.pl === "+" ? 1 : -1)));
    pintarPlato();
  });
  $("#platoForm").addEventListener("submit", e => {
    e.preventDefault();
    if (!plP) return;
    const op = opElegidas();
    for (let gi = 0; gi < plP.op.length; gi++) {
      const g = plP.op[gi], n = op.filter(x => x[0] === gi).length;
      if (n < g.min) {
        const fs = $(`#plGrupos [data-g="${gi}"]`);
        fs.classList.add("invalid"); fs.scrollIntoView({ block: "center", behavior: "smooth" });
        toast(g.min === 1 ? `Elige ${g.nombre.toLowerCase()}` : `Elige al menos ${g.min} en ${g.nombre}`, 2400, "warning");
        return;
      }
    }
    const p = plP, nota = $("#plNota").value, qty = plQty, origen = plOrigen;
    cerrarPlato();
    agregar(p, op, nota, qty, origen);
  });

  function sanearCarrito() {
    const quitados = new Set();
    for (const [k, l] of lineas()) {
      const p = byId(l.id);
      if (!lineaValida(p, l)) { if (p) quitados.add(p.nombre); delete cart[k]; }
    }
    if (quitados.size) saveCart();
    return [...quitados];
  }

  function tipoActual() {
    const v = $('input[name="tipo"]:checked')?.value;
    return v === "recojo" || v === "delivery" ? v : negocio.delivery_activo ? "delivery" : "recojo";
  }

  function totals() {
    let items = 0, sub = 0;
    for (const [, l] of lineas()) {
      const p = byId(l.id);
      if (p && p.disponible) { items += l.qty; sub += centsLinea(p, l) * l.qty; }
    }
    const envio = items > 0 && tipoActual() === "delivery" ? toCents(negocio.costo_delivery) : 0;
    return { items, sub, envio, total: sub + envio };
  }

  function renderCart() {
    const { items, sub, envio, total } = totals();
    $("#cartCount").textContent = items;
    $("#cartSubtotal").textContent = money(sub);
    $("#cartDelivery").textContent = money(envio);
    $("#rowDelivery").hidden = tipoActual() !== "delivery";
    $("#cartTotal").textContent = money(total);
    const btn = $("#sendOrder");
    btn.disabled = items === 0 || enviando || !negocio.tienda_abierta || !listo;
    btn.textContent = !negocio.tienda_abierta ? textoCerrado()
      : enviando ? "Enviando pedido…" : !listo ? "Cargando carta…" : `Confirmar pedido · ${money(total)}`;
    const ls = lineas().filter(([, l]) => byId(l.id));
    $("#cartItems").innerHTML = ls.length
      ? ls.map(([k, l]) => {
          const p = byId(l.id);
          const src = Store.mediaUrl(p.img);
          const extra = [...l.et.map(t => t.replace(/^[^:]*:\s*/, "")), ...(l.nota ? [`“${l.nota}”`] : [])];
          return `
          <div class="ci">
            <div class="ci-thumb">${src ? `<img src="${esc(src)}" alt="" loading="lazy" data-icon="${esc(p.icono)}">` : `<span class="ph-icon">${ICON(p.icono)}</span>`}</div>
            <div class="ci-info"><b>${esc(p.nombre)}</b>${extra.length ? `<small class="ci-ops">${esc(extra.join(" · "))}</small>` : ""}<span>${money(centsLinea(p, l) * l.qty)}</span></div>
            <div class="qty"><button type="button" data-act="minus" data-key="${esc(k)}" aria-label="Quitar uno de ${esc(p.nombre)}">${ICON("minus")}</button><span>${l.qty}</span><button type="button" data-act="plus" data-key="${esc(k)}" aria-label="Agregar otro ${esc(p.nombre)}">${ICON("plus")}</button></div>
          </div>`;
        }).join("")
      : `<div class="cart-empty">${ICON("bag")}<p>Tu pedido está vacío.<br>¡Agrega algo rico de la carta!</p></div>`;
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
    if (!$("#okModal").hidden) cerrarModal(); else if (!plModal.hidden) cerrarPlato(); else closeCart();
  });
  $("#clearCart").addEventListener("click", () => {
    if (!Object.keys(cart).length || !confirm("¿Vaciar tu pedido?")) return;
    cart = {}; saveCart(); renderCart(); render();
  });
  $("#orderType").addEventListener("change", () => { $("#cliDireccion").hidden = tipoActual() !== "delivery"; renderCart(); });

  function leerCliente() {
    try { const c = JSON.parse(localStorage.getItem(CLIENTE_KEY)); return c && typeof c === "object" ? c : {}; }
    catch { return {}; }
  }
  (() => {
    const c = leerCliente();
    if (typeof c.nombre === "string") $("#cliNombre").value = c.nombre.slice(0, 60);
    if (typeof c.telefono === "string") $("#cliTelefono").value = c.telefono.slice(0, 15);
    if (typeof c.direccion === "string") $("#cliDireccion").value = c.direccion.slice(0, 200);
  })();

  /* ---------- Enviar pedido ---------- */
  function mensajeWhatsApp(r, codigo) {
    const filas = (r.items || []).flatMap(it => [
      `• ${it.qty} x ${it.nombre} — ${money(toCents(it.precio) * it.qty)}`,
      ...(Array.isArray(it.opciones) ? it.opciones.map(o => `   ↳ ${o}`) : []),
      ...(it.nota ? [`   ↳ Nota: ${it.nota}`] : [])
    ]);
    return [
      `*NUEVO PEDIDO${codigo ? ` #${codigo}` : ""} · ${negocio.nombre.toUpperCase()}*`, "",
      ...filas, "",
      `Subtotal: ${money(toCents(r.subtotal))}`,
      r.tipo === "delivery" ? `Delivery: ${money(toCents(r.costo_delivery))}` : null,
      `*TOTAL: ${money(toCents(r.total))}*`, "",
      `Tipo: ${r.tipo === "delivery" ? "Delivery" : "Recojo en local"}`,
      `Pago: ${r.pago}`,
      `Nombre: ${r.nombre}`,
      `Celular: ${r.telefono}`,
      r.tipo === "delivery" && r.direccion ? `Dirección: ${r.direccion}` : null,
      r.nota ? `Nota: ${r.nota}` : null,
      codigo ? "" : null, codigo ? `Seguimiento: ${trackUrl(codigo)}` : null
    ].filter(x => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  const modal = $("#okModal");
  function abrirModal({ icon, titulo, codigo, totalTxt, wspMsg, track }) {
    $("#okIcon").innerHTML = ICON(icon);
    $("#okTitle").textContent = titulo;
    $("#okCode").textContent = codigo || "";
    $("#okCode").hidden = !codigo;
    $("#okCodeLbl").hidden = !codigo;
    $("#okTotal").textContent = totalTxt || "";
    $("#okWsp").hidden = !negocio.whatsapp;
    $("#okWsp").href = wspLink(wspMsg, negocio.whatsapp);
    $("#okTrack").hidden = !track;
    if (track) $("#okTrack").href = track;
    modal.hidden = false;
    document.body.classList.add("no-scroll");
    if (codigo) Fx.sonar("listo");
    setTimeout(() => (negocio.whatsapp ? $("#okWsp") : $("#okClose")).focus(), 50);
  }
  function cerrarModal() { modal.hidden = true; document.body.classList.remove("no-scroll"); }
  $("#okClose").addEventListener("click", cerrarModal);
  modal.addEventListener("click", e => { if (e.target === modal) cerrarModal(); });

  function marcarCampo(campo) {
    const map = { nombre: "#cliNombre", telefono: "#cliTelefono", direccion: "#cliDireccion", nota: "#cliNota", pago: "#payOpts" };
    const el = map[campo] && $(map[campo]);
    if (el) { el.classList.add("invalid"); (el.matches("input,textarea") ? el : $("input", el))?.focus(); }
  }
  $("#orderForm").addEventListener("input", e => { e.target.closest(".field, .pay-opts")?.classList.remove("invalid"); });
  $("#payOpts").addEventListener("change", () => $("#payOpts").classList.remove("invalid"));

  $("#orderForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (enviando || !listo) return;
    if (evaluarHorario()) refrescarVista();
    if (!negocio.tienda_abierta) { toast(textoCerrado(), 2600, "lock"); return; }
    const fueraHora = [...new Set(lineas().map(([, l]) => byId(l.id)).filter(p => p && p.fuera).map(p => `${p.nombre} (${p.fuera.toLowerCase()})`))];
    if (fueraHora.length) { toast(`No disponible a esta hora: ${fueraHora.join(", ")}. Quítalo para continuar.`, 4500, "clock"); return; }
    const quitados = sanearCarrito();
    if (quitados.length) { render(); renderCart(); toast(`Agotado: ${quitados.join(", ")}`, 3500, "warning"); return; }
    if (!totals().items) return;

    const v = validarCliente({
      tipo: tipoActual(), nombre: $("#cliNombre").value, telefono: $("#cliTelefono").value,
      direccion: $("#cliDireccion").value, nota: $("#cliNota").value, pago: $('input[name="pago"]:checked')?.value
    }, negocio);
    if (!v.ok) { toast(v.error, 3000, "warning"); marcarCampo(v.campo); return; }

    const lista = lineas().map(([, l]) => ({ id: l.id, qty: l.qty, ...(l.op.length ? { op: l.op } : {}), ...(l.nota ? { nota: l.nota } : {}) }));
    try { localStorage.setItem(CLIENTE_KEY, JSON.stringify({ nombre: v.datos.nombre, telefono: v.datos.telefono, direccion: v.datos.direccion, pago: v.datos.pago })); } catch {}

    enviando = true; renderCart();
    try {
      const r = await Store.crearPedido(SLUG, lista, v.datos);
      if (!r || !CODIGO_RE.test(r.codigo)) throw new Store.AppError("RESPUESTA");
      guardarMiPedido(r.codigo);
      cart = {}; saveCart();
      $("#cliNota").value = "";
      render(); renderCart(); closeCart();
      abrirModal({
        icon: "check-circle", titulo: "¡Pedido recibido!", codigo: r.codigo,
        totalTxt: `Total ${money(toCents(r.total))} · ${r.tipo === "delivery" ? "Delivery" : "Recojo en local"}`,
        wspMsg: mensajeWhatsApp(r, r.codigo), track: trackUrl(r.codigo)
      });
    } catch (err) {
      const code = String(err?.code || err?.message || "");
      if (code.startsWith("AGOTADO:") || code.includes("PRODUCTO_NO_EXISTE") || code.startsWith("OPCIONES_INVALIDAS:")) {
        toast(mensajeError(err), 4000, "warning");
        await cargar(true);
      } else if (code === "RED" || code === "RESPUESTA" || code.startsWith("HTTP_5")) {
        const { sub, envio, total } = totals();
        const r = {
          items: lineas().map(([, l]) => ({ p: byId(l.id), l })).filter(x => x.p && x.p.disponible)
            .map(({ p, l }) => ({ nombre: p.nombre, precio: centsLinea(p, l) / 100, qty: l.qty, opciones: l.et, nota: l.nota })),
          subtotal: sub / 100, costo_delivery: envio / 100, total: total / 100, ...v.datos
        };
        closeCart();
        abrirModal({
          icon: "warning", titulo: "Sin conexión con el sistema",
          totalTxt: negocio.whatsapp ? "No pudimos registrar tu pedido en línea. Envíalo por WhatsApp y te atendemos igual."
                                     : "No pudimos registrar tu pedido. Revisa tu conexión e intenta de nuevo.",
          wspMsg: mensajeWhatsApp(r, ""), track: ""
        });
      } else if (code.includes("TIENDA_CERRADA") || code.includes("NEGOCIO_SUSPENDIDO") || code.includes("FUERA_DE_HORARIO")) {
        toast(mensajeError(err), 4000, "lock");
        await cargar(true);
      } else {
        toast(mensajeError(err), 4000, "warning");
      }
    } finally {
      enviando = false; renderCart();
    }
  });

  /* ---------- Horario: se evalúa en el teléfono (0 consultas); el servidor lo vuelve a validar ---------- */
  const franjaTxt = p => { const c = catById(p.cat); return c?.desde ? `${U.hora12(c.desde)} – ${U.hora12(c.hasta)}` : ""; };
  const textoCerrado = () => !negocio.manual ? "Pedidos cerrados por ahora"
    : negocio.proxima ? `Cerrado · abrimos ${negocio.proxima}` : "Fuera de horario";
  /** Recalcula si el local está abierto y qué categorías están en su franja. Devuelve true si algo cambió. */
  function evaluarHorario() {
    const ahora = U.ahoraLima();
    const antes = `${negocio.tienda_abierta}|${productos.map(p => p.fuera || "").join(",")}`;
    const enHora = U.abiertoAhora(negocio.horarios, ahora);
    negocio.tienda_abierta = negocio.manual !== false && enHora;
    negocio.proxima = enHora ? "" : U.proximaApertura(negocio.horarios, ahora);
    for (const p of productos) {
      const c = catById(p.cat);
      p.fuera = c?.desde && !U.enRango(ahora.min, c.desde, c.hasta) ? `Disponible de ${U.hora12(c.desde)} a ${U.hora12(c.hasta)}` : "";
    }
    return antes !== `${negocio.tienda_abierta}|${productos.map(p => p.fuera || "").join(",")}`;
  }
  function refrescarVista() { pintarBanner(); render(); renderCart(); if (!plModal.hidden) pintarPlato(); }
  setInterval(() => { if (listo && !document.hidden && evaluarHorario()) refrescarVista(); }, 30000);

  /* ---------- Carga (caché primero → versión → descarga solo si cambió) ---------- */
  function aplicarCarta(data) {
    negocio = U.cleanNegocio(data.negocio);
    categorias = (Array.isArray(data.categorias) ? data.categorias : [])
      .filter(c => Number.isSafeInteger(Number(c.id)))
      .map(c => ({ id: Number(c.id), nombre: String(c.nombre || "").slice(0, 40), icono: U.ICONO_RE.test(c.icono) ? c.icono : "plato",
                   ...(U.HHMM_RE.test(c.desde) && U.HHMM_RE.test(c.hasta) && c.desde !== c.hasta ? { desde: c.desde, hasta: c.hasta } : {}) }));
    const catIds = new Set(categorias.map(c => c.id));
    productos = (Array.isArray(data.productos) ? data.productos : []).map(U.cleanProduct).filter(p => p && catIds.has(p.cat));
    negocio.manual = negocio.tienda_abierta;
    evaluarHorario();
    listo = true;
    $("#stateScreen").hidden = true;
    $("#site").hidden = false;
    document.body.classList.remove("is-loading");
    pintarNegocio(); pintarHero(); pintarTabs(); render();
    const quitados = sanearCarrito();
    if (quitados.length) toast(`Se agotó: ${quitados.join(", ")}. Lo quitamos de tu pedido.`, 4000, "warning");
    renderCart();
  }

  let cargando = null;
  function cargar(forzar = false) {
    if (cargando) return cargando;
    cargando = (async () => {
      try {
        const data = await Store.carta(SLUG, { forzar });
        if (data === null) { pantalla("search", "Carta no encontrada", "Revisa el enlace que te compartieron.", false); return; }
        if (data.suspendido) { pantalla("lock", data.nombre || "Carta no disponible", "Esta carta no está disponible por ahora.", false); return; }
        aplicarCarta(data);
      } catch {
        if (!listo) pantalla("warning", "Sin conexión", "No pudimos cargar la carta. Revisa tu internet.", true);
      } finally { cargando = null; }
    })();
    return cargando;
  }

  setInterval(() => { if (!document.hidden && !enviando) cargar(); }, REFRESH_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !listo) return;
    if (evaluarHorario()) refrescarVista();
    if (!enviando) cargar();
  });

  /* ---------- Nav + reveal ---------- */
  const nav = $("#nav");
  addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 30), { passive: true });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { threshold: .15 });
    $$(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 6) * 80}ms`; io.observe(el); });
  } else $$(".reveal").forEach(el => el.classList.add("in"));

  /* ---------- Partículas de brasa (se pausan con la pestaña oculta) ---------- */
  const cv = $("#embers"), ctx = cv.getContext && cv.getContext("2d");
  if (ctx && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let W, H, parts = [];
    const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    const spawn = () => ({ x: Math.random() * W, y: H + 10, r: Math.random() * 2.2 + .6, vy: Math.random() * .8 + .3,
      vx: (Math.random() - .5) * .4, life: 1, hue: 20 + Math.random() * 30 });
    const tick = () => {
      ctx.clearRect(0, 0, W, H);
      if (parts.length < 40) parts.push(spawn());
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

  /* ---------- Inicio: pinta la caché al instante y luego verifica ---------- */
  pintarTrackChip();
  const cache = Store.cartaCache(SLUG);
  if (cache && !cache.suspendido) aplicarCarta(cache);
  cargar();
})();
