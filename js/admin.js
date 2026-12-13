/* ===== Panel del negocio (multi-negocio) ===== */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const { esc, money, toCents, ESTADOS, FLUJO, FINALES, fmtHora, fmtFecha, wspLink, mensajeError, toast, TAGS, PAGOS } = U;
  const A = Store.admin;
  const POLL_MS = 15000;
  const UUID_RE = /^[0-9a-f-]{36}$/i;

  let negocios = [];
  let esPlat = false;
  let negId = "";
  let neg = null;          // fila de negocios
  let cats = [];           // filas de categorias
  let prods = [];          // filas de productos
  let pedidos = [];
  let ultimoAct = "";      // marca de tiempo del servidor para pedir solo cambios
  let conocidos = null;
  let filtro = "activos";
  let pollTimer = null;
  let bloqueados = null;
  /** "+51 987 654 321" → "987654321" (deja el resto tal cual para que la validación lo rechace). */
  const soloCelular = v => String(v || "").replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, "");   // se carga solo al abrir "Negocio" (ahorra transferencia)
  let renderPendiente = false;
  const ocupados = new Set();

  $("#loginPlat").textContent = APP_CONFIG.plataforma || "";

  /* =================== SESIÓN =================== */
  function mostrarLogin(msg = "") {
    detenerPoll();
    $("#appView").hidden = true;
    $("#loginView").hidden = false;
    $("#loginMsg").textContent = msg;
    $("#loginPass").value = "";
    setTimeout(() => $("#loginEmail").focus(), 50);
  }

  async function entrar() {
    try {
      [negocios, esPlat] = await Promise.all([A.misNegocios(), A.esPlataforma()]);
    } catch (e) {
      if (e.code === "RED") { mostrarLogin("Sin conexión con el servidor. Intenta de nuevo."); return; }
      await A.logout();
      mostrarLogin(e.code === "SESION" ? "Tu sesión expiró. Vuelve a ingresar." : "No se pudo verificar tu cuenta.");
      return;
    }
    if (!negocios.length) {
      if (esPlat) { location.href = "plataforma.html"; return; }
      await A.logout();
      mostrarLogin("Tu cuenta no tiene ningún negocio asignado.");
      return;
    }
    const pedido = new URLSearchParams(location.search).get("negocio");
    let guardado = ""; try { guardado = localStorage.getItem("cd_neg_sel") || ""; } catch {}
    const elegido = [pedido, guardado].find(id => UUID_RE.test(id || "") && negocios.some(n => n.id === id)) || negocios[0].id;

    $("#negSelect").innerHTML = negocios.map(n => `<option value="${esc(n.id)}">${esc(n.nombre)}</option>`).join("");
    $("#negSelect").hidden = negocios.length < 2;
    $("#platLink").hidden = !esPlat;
    $("#loginView").hidden = true;
    $("#appView").hidden = false;
    await abrirNegocio(elegido);
  }

  $("#negSelect").addEventListener("change", e => abrirNegocio(e.target.value));

  async function abrirNegocio(id) {
    if (!negocios.some(n => n.id === id)) return;
    detenerPoll();
    negId = id;
    try { localStorage.setItem("cd_neg_sel", id); } catch {}
    $("#negSelect").value = id;
    pedidos = []; conocidos = null; ultimoAct = ""; bloqueados = null;
    $("#orders").innerHTML = "";
    try {
      [neg, cats, prods] = await Promise.all([A.negocio(id), A.categorias(id), A.productos(id)]);
    } catch (e) { manejarError(e); return; }
    pintarCabecera();
    renderCarta();
    llenarFormNegocio();
    await cargarPedidos(true);
    iniciarPoll();
  }

  function pintarCabecera() {
    const n = U.cleanNegocio(neg);
    U.aplicarTema(n.color1, n.color2);
    const logo = Store.mediaUrl(n.logo);
    $("#adminBrand").innerHTML = logo ? `<img src="${esc(logo)}" alt="${esc(n.nombre)}" class="brand-logo">` : `<b>${esc(n.nombre)}</b>`;
    $("#verCarta").href = enlaceCarta();
    document.title = `Panel · ${n.nombre}`;
  }
  const enlaceCarta = () => new URL(`./?n=${encodeURIComponent(neg?.slug || "")}`, location.href).href;

  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!Store.configurado) { $("#loginMsg").textContent = "Servidor sin configurar (js/config.js)."; return; }
    const email = $("#loginEmail").value.trim();
    const pass = $("#loginPass").value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !pass) { $("#loginMsg").textContent = "Escribe tu correo y contraseña."; return; }
    const btn = $("#loginBtn");
    btn.disabled = true; btn.textContent = "Ingresando…";
    try {
      await A.login(email, pass);
      $("#loginPass").value = "";
      await entrar();
    } catch (err) {
      $("#loginMsg").textContent = err.code === "RED" ? "Sin conexión. Intenta de nuevo." : "Correo o contraseña incorrectos.";
    } finally { btn.disabled = false; btn.textContent = "Ingresar"; }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    await A.logout();
    pedidos = []; conocidos = null; neg = null;
    mostrarLogin("Sesión cerrada.");
  });

  function manejarError(e) {
    if (e?.code === "SESION") { A.logout(); mostrarLogin("Tu sesión expiró. Vuelve a ingresar."); return; }
    toast(mensajeError(e), 3800, "warning");
  }

  /* =================== NAVEGACIÓN =================== */
  $(".admin-tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-view]"); if (!b) return;
    $$(".admin-tabs .tab").forEach(t => { t.classList.toggle("active", t === b); t.setAttribute("aria-selected", t === b); });
    $$(".admin-view").forEach(v => { v.hidden = v.id !== `view-${b.dataset.view}`; });
    if (b.dataset.view === "negocio" && bloqueados === null) cargarBloqueados();
  });
  $("#orderFilters").addEventListener("click", e => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    filtro = b.dataset.f;
    $$("#orderFilters .tab").forEach(t => t.classList.toggle("active", t === b));
    renderPedidos(true);
  });
  $("#rango").addEventListener("change", () => cargarPedidos(true));

  /* =================== PEDIDOS =================== */
  const inicioHoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const desdeISO = () => $("#rango").value === "7" ? new Date(Date.now() - 7 * 864e5).toISOString() : inicioHoy().toISOString();
  const maxAct = (lista, base) => lista.reduce((m, p) => (p.actualizado && Date.parse(p.actualizado) > Date.parse(m || 0) ? p.actualizado : m), base);

  let cargandoPed = false;
  async function cargarPedidos(completo) {
    if (cargandoPed || !negId) return;
    cargandoPed = true;
    const id = negId;
    try {
      if (completo || !ultimoAct) {
        const desde = desdeISO();
        const data = await A.pedidos(id, desde);
        if (id !== negId) return;
        pedidos = (Array.isArray(data) ? data : []).filter(p => p && Number.isSafeInteger(Number(p.id)));
        ultimoAct = maxAct(pedidos, desde);
        detectarNuevos(true);
      } else {
        // Solo lo que cambió desde la última consulta (normalmente 0 filas = casi 0 bytes)
        const cambios = await A.pedidosCambios(id, ultimoAct);
        if (id !== negId || !Array.isArray(cambios)) return;
        const desde = Date.parse(desdeISO());
        for (const c of cambios) {
          const i = pedidos.findIndex(p => p.id === c.id);
          if (i >= 0) pedidos[i] = c;
          else if (Date.parse(c.creado) >= desde) pedidos.unshift(c);
        }
        ultimoAct = maxAct(cambios, ultimoAct);
        if (cambios.length) detectarNuevos(false);
      }
      renderPedidos(false);
      $("#syncInfo").textContent = `Actualizado ${fmtHora(new Date().toISOString())}`;
    } catch (e) {
      if (e.code === "RED") $("#syncInfo").textContent = "Sin conexión, reintentando…";
      else manejarError(e);
    } finally { cargandoPed = false; }
  }

  function detectarNuevos(primera) {
    const ids = new Set(pedidos.map(p => p.id));
    if (conocidos && !primera) {
      const nuevos = pedidos.filter(p => !conocidos.has(p.id) && p.estado === "recibido");
      if (nuevos.length) {
        toast(nuevos.length === 1 ? "Nuevo pedido" : `${nuevos.length} pedidos nuevos`, 4000, "bell");
        if ($("#sonido").checked) beep();
      }
    }
    conocidos = conocidos ? new Set([...conocidos, ...ids]) : ids;
  }

  let audioCtx = null;
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      [0, 0.22].forEach((d, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = i ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.3, t + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2);
        o.connect(g).connect(audioCtx.destination);
        o.start(t + d); o.stop(t + d + 0.22);
      });
    } catch {}
  }
  document.addEventListener("click", () => {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch {}
  }, { once: true });

  const hace = iso => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return !Number.isFinite(m) ? "" : m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : fmtFecha(iso);
  };
  const siguiente = p => {
    const flujo = FLUJO[p.tipo] || FLUJO.delivery;
    const i = flujo.indexOf(p.estado);
    return i >= 0 && i < flujo.length - 1 ? flujo[i + 1] : null;
  };
  const textoBoton = {
    confirmado: ["check-circle", "Confirmar"], preparando: ["chef", "A preparación"], listo: ["bag", "Listo para recoger"],
    en_camino: ["moto", "Enviar con repartidor"], entregado: ["house-check", "Marcar entregado"]
  };

  function kpis() {
    const hoy = inicioHoy().getTime();
    const deHoy = pedidos.filter(p => Date.parse(p.creado) >= hoy && p.estado !== "cancelado");
    const activos = pedidos.filter(p => !FINALES.has(p.estado));
    $("#kpiPedidos").textContent = deHoy.length;
    $("#kpiVentas").textContent = money(deHoy.reduce((s, p) => s + toCents(p.total), 0));
    $("#kpiDelivery").textContent = money(deHoy.reduce((s, p) => s + toCents(p.costo_delivery), 0));
    $("#kpiActivos").textContent = activos.length;
    $("#pillActivos").textContent = activos.length;
    $("#pillActivos").hidden = !activos.length;
    const nuevos = pedidos.filter(p => p.estado === "recibido").length;
    document.title = `${nuevos ? `(${nuevos}) ` : ""}Panel · ${neg?.nombre || ""}`;
  }

  function tarjetaPedido(p) {
    const est = ESTADOS[p.estado] || ESTADOS.recibido;
    const sig = siguiente(p);
    const esDel = p.tipo === "delivery";
    const ocu = ocupados.has(p.id) ? "disabled" : "";
    const tel = String(p.telefono || "").replace(/\D/g, "");
    const items = (Array.isArray(p.items) ? p.items : []).map(it => {
      const ops = Array.isArray(it.opciones) ? it.opciones.filter(o => typeof o === "string") : [];
      const det = [...ops.map(o => esc(o)), ...(typeof it.nota === "string" && it.nota ? [`<i>${ICON("note")} ${esc(it.nota)}</i>`] : [])];
      return `<li><b>${esc(it.qty)}×</b> ${esc(it.nombre)} <span>${money(toCents(it.precio) * Number(it.qty || 0))}</span>${det.length ? `<small class="it-det">${det.join("<br>")}</small>` : ""}</li>`;
    }).join("");
    const track = new URL(`seguimiento.html?c=${encodeURIComponent(p.codigo)}`, location.href).href;
    const msg = `Hola ${p.nombre}, te escribimos de ${neg?.nombre || ""} por tu pedido #${p.codigo}. Síguelo aquí: ${track}`;
    const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.direccion, neg?.ciudad].filter(Boolean).join(", "))}`;
    const final = FINALES.has(p.estado);
    return `
    <article class="order st-${esc(p.estado)}" data-id="${Number(p.id)}">
      <header class="order-head">
        <div><b class="order-num">#${esc(p.codigo)}</b><span class="muted small">${esc(hace(p.creado))}</span></div>
        <span class="status st-${esc(p.estado)}">${ICON(est.icon)} ${esc(est.corto)}</span>
      </header>
      <div class="order-meta">
        <span class="tag-type">${ICON(esDel ? "moto" : "store")} ${esDel ? "Delivery" : "Recojo"}</span>
        <span class="icon-line">${ICON(PAGOS[p.pago] || "wallet")} ${esc(p.pago)}</span>
      </div>
      <div class="order-client">
        <b class="icon-line">${ICON("user")} ${esc(p.nombre)}</b>
        ${/^9\d{8}$/.test(tel) ? `<span class="contact"><a href="tel:+51${tel}">${ICON("phone")} ${esc(tel)}</a><a href="${esc(wspLink(msg, tel))}" target="_blank" rel="noopener noreferrer">${ICON("whatsapp")} WhatsApp</a></span>` : ""}
        ${esDel && p.direccion ? `<a class="addr" href="${esc(mapa)}" target="_blank" rel="noopener noreferrer">${ICON("pin")} ${esc(p.direccion)}</a>` : ""}
        ${p.nota ? `<p class="note">${ICON("note")} ${esc(p.nota)}</p>` : ""}
      </div>
      <ul class="order-items">${items}</ul>
      <div class="order-total">
        ${esDel ? `<span class="muted small">Subtotal ${money(toCents(p.subtotal))} + delivery ${money(toCents(p.costo_delivery))}</span>` : ""}
        <b>${money(toCents(p.total))}</b>
      </div>
      ${esDel && !final ? `
      <div class="rider-form">
        <input class="field field-sm" data-rider="nombre" maxlength="60" placeholder="Repartidor" value="${esc(p.repartidor_nombre || "")}" aria-label="Nombre del repartidor">
        <input class="field field-sm" data-rider="telefono" maxlength="16" inputmode="numeric" placeholder="Celular" value="${esc(p.repartidor_telefono || "")}" aria-label="Celular del repartidor">
        <button class="btn btn-ghost btn-sm" type="button" data-accion="rider" ${ocu}>Guardar</button>
      </div>` : esDel && p.repartidor_nombre ? `<p class="muted small icon-line">${ICON("moto")} Repartidor: ${esc(p.repartidor_nombre)}</p>` : ""}
      <button class="link-btn print-btn" type="button" data-accion="imprimir">${ICON("printer")} Imprimir comanda</button>
      ${!final ? `
      <div class="order-actions">
        ${sig ? `<button class="btn btn-primary btn-sm" type="button" data-accion="estado" data-estado="${esc(sig)}" ${ocu}>${ICON(textoBoton[sig][0])} ${esc(textoBoton[sig][1])}</button>` : ""}
        <button class="btn btn-danger btn-sm" type="button" data-accion="cancelar" ${ocu}>Cancelar</button>
      </div>` : ""}
    </article>`;
  }

  function renderPedidos(forzar) {
    kpis();
    const cont = $("#orders");
    if (!forzar && cont.contains(document.activeElement) && document.activeElement.matches("input")) { renderPendiente = true; return; }
    renderPendiente = false;
    const lista = pedidos.filter(p => filtro === "todos" ? true : filtro === "activos" ? !FINALES.has(p.estado) : p.estado === filtro);
    lista.sort((a, b) => filtro === "activos" ? Date.parse(a.creado) - Date.parse(b.creado) : Date.parse(b.creado) - Date.parse(a.creado));
    cont.innerHTML = lista.map(tarjetaPedido).join("");
    $("#ordersEmpty").hidden = lista.length > 0;
  }
  $("#orders").addEventListener("focusout", () => {
    setTimeout(() => { if (renderPendiente && !$("#orders").contains(document.activeElement)) renderPedidos(true); }, 150);
  });

  async function actualizarPedido(id, patch, okMsg, okIcon) {
    if (ocupados.has(id)) return;
    ocupados.add(id); renderPedidos(true);
    try {
      const r = await A.actualizarPedido(id, patch);
      const i = pedidos.findIndex(p => p.id === id);
      if (i >= 0 && r) pedidos[i] = { ...pedidos[i], ...r };
      if (r?.actualizado && Date.parse(r.actualizado) > Date.parse(ultimoAct || 0)) ultimoAct = r.actualizado;
      if (okMsg) toast(okMsg, 2200, okIcon);
      if (patch.estado === "confirmado" && Impresion.auto()) { const act = pedidos.find(p => p.id === id); if (act) imprimir(act); }
    } catch (e) { manejarError(e); }
    finally { ocupados.delete(id); renderPedidos(true); }
  }

  $("#orders").addEventListener("click", e => {
    const b = e.target.closest("[data-accion]"); if (!b || b.disabled) return;
    const card = b.closest("[data-id]");
    const id = Number(card?.dataset.id);
    const p = pedidos.find(x => x.id === id);
    if (!p) return;
    const accion = b.dataset.accion;
    if (accion === "imprimir") { imprimir(p); return; }
    if (accion === "cancelar") {
      if (!confirm(`¿Cancelar el pedido #${p.codigo} de ${p.nombre}?`)) return;
      actualizarPedido(id, { estado: "cancelado" }, "Pedido cancelado", "x-circle");
      const tel = String(p.telefono || "");
      if (/^9\d{8}$/.test(tel) && !(bloqueados || []).some(b => b.telefono === tel) &&
          confirm(`¿Fue un pedido de broma? Pulsa Aceptar para BLOQUEAR el número ${tel} (no podrá volver a pedir). Puedes desbloquearlo en Negocio.`)) {
        bloquearTel(tel);
      }
      return;
    }
    if (accion === "rider" || (accion === "estado" && b.dataset.estado === "en_camino")) {
      if (accion === "estado" && siguiente(p) !== "en_camino") return;
      const nombre = ($('[data-rider="nombre"]', card)?.value || "").replace(/\s+/g, " ").trim();
      const tel = soloCelular($('[data-rider="telefono"]', card)?.value);
      if (nombre.length < 2 || nombre.length > 60) { toast("Escribe el nombre del repartidor", 2400, "warning"); $('[data-rider="nombre"]', card)?.focus(); return; }
      if (tel && !/^9\d{8}$/.test(tel)) { toast("Celular del repartidor inválido (9 dígitos)", 2400, "warning"); $('[data-rider="telefono"]', card)?.focus(); return; }
      const patch = { repartidor_nombre: nombre, repartidor_telefono: tel };
      if (accion === "estado") patch.estado = "en_camino";
      actualizarPedido(id, patch, accion === "rider" ? "Repartidor guardado" : "Pedido en camino", "moto");
      return;
    }
    if (accion === "estado") {
      const nuevo = b.dataset.estado;
      if (!ESTADOS[nuevo] || nuevo !== siguiente(p)) return;
      actualizarPedido(id, { estado: nuevo }, ESTADOS[nuevo].corto, ESTADOS[nuevo].icon);
    }
  });

  function iniciarPoll() {
    detenerPoll();
    pollTimer = setInterval(() => { if (!document.hidden && !$("#appView").hidden) cargarPedidos(false); }, POLL_MS);
  }
  function detenerPoll() { clearInterval(pollTimer); pollTimer = null; }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#appView").hidden && negId) cargarPedidos(false); });

  /* =================== CARTA: CATEGORÍAS =================== */
  const catNombre = id => cats.find(c => c.id === id)?.nombre || "";

  function renderCarta() {
    $("#catList").innerHTML = cats.map((c, i) => `
      <div class="cat-row" data-cid="${Number(c.id)}">
        <button class="icon-pick-btn" type="button" data-cat-icono title="Cambiar icono">${ICON(c.icono)}</button>
        <input class="field field-sm" data-cat-nombre maxlength="40" value="${esc(c.nombre)}" aria-label="Nombre de la categoría">
        <span class="muted small">${prods.filter(p => p.categoria_id === c.id).length} platos</span>
        <button class="btn btn-ghost btn-sm franja-btn ${c.hora_desde ? "on" : ""}" type="button" data-cat-franja title="Horario de esta categoría">${ICON("clock")} ${c.hora_desde ? `${esc(String(c.hora_desde).slice(0, 5))}–${esc(String(c.hora_hasta).slice(0, 5))}` : "Todo el día"}</button>
        <button class="icon-btn" type="button" data-cat-mover="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">${ICON("arrow-up")}</button>
        <button class="icon-btn" type="button" data-cat-mover="1" ${i === cats.length - 1 ? "disabled" : ""} aria-label="Bajar">${ICON("arrow-down")}</button>
        <button class="icon-btn danger" type="button" data-cat-borrar aria-label="Eliminar categoría">${ICON("trash")}</button>
      </div>`).join("") || `<p class="muted small">Crea tu primera categoría (ej: Pollos, Bebidas).</p>`;

    $("#prodCount").textContent = `(${prods.length})`;
    const cont = $("#adminProducts");
    if (cont.contains(document.activeElement) && document.activeElement.matches("input")) return;
    cont.innerHTML = cats.map(c => {
      const ps = prods.filter(p => p.categoria_id === c.id).sort((a, b) => a.orden - b.orden || a.id - b.id);
      const agot = ps.filter(p => !p.disponible).length;
      return `<h3 class="admin-cat">${ICON(c.icono)} ${esc(c.nombre)} ${agot ? `<span class="pill red">${agot} agotado${agot > 1 ? "s" : ""}</span>` : ""}</h3>
      ${ps.map((p, i) => {
        const src = Store.mediaUrl(p.img);
        return `
        <div class="prod-row ${p.disponible ? "" : "is-out"}" data-pid="${Number(p.id)}">
          <div class="prod-thumb">${src ? `<img src="${esc(src)}" alt="" loading="lazy" data-icon="${esc(p.icono)}">` : `<span class="ph-icon">${ICON(p.icono)}</span>`}</div>
          <div class="prod-name"><b>${esc(p.nombre)}</b><span class="muted small">${p.disponible ? "Disponible" : "Agotado"}${p.tag ? ` · ${esc(TAGS[p.tag]?.label || "")}` : ""}</span></div>
          <label class="price-edit"><span>S/</span><input class="field field-sm" type="number" min="0" max="9999" step="0.10" inputmode="decimal" value="${Number(p.precio).toFixed(2)}" data-precio aria-label="Precio de ${esc(p.nombre)}"></label>
          <div class="row-actions">
            <button class="icon-btn" type="button" data-mover="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">${ICON("arrow-up")}</button>
            <button class="icon-btn" type="button" data-mover="1" ${i === ps.length - 1 ? "disabled" : ""} aria-label="Bajar">${ICON("arrow-down")}</button>
            <button class="icon-btn" type="button" data-editar aria-label="Editar ${esc(p.nombre)}">${ICON("note")}</button>
          </div>
          <label class="stock-toggle" title="Disponible / Agotado"><input type="checkbox" class="toggle" data-disp ${p.disponible ? "checked" : ""} aria-label="${esc(p.nombre)} disponible"></label>
        </div>`;
      }).join("") || `<p class="muted small">Sin platos en esta categoría.</p>`}`;
    }).join("");
  }

  async function conGuardado(fn, okMsg) {
    try { const r = await fn(); if (okMsg) toast(okMsg, 1800, "check-circle"); return r; }
    catch (e) { manejarError(e); return null; }
  }

  $("#addCat").addEventListener("click", async () => {
    const nombre = (prompt("Nombre de la nueva categoría:") || "").trim().slice(0, 40);
    if (!nombre) return;
    const orden = cats.reduce((m, c) => Math.max(m, c.orden), 0) + 1;
    const r = await conGuardado(() => A.crearCategoria(negId, { nombre, icono: "plato", orden: Math.min(orden, 9999) }), "Categoría creada");
    if (r) { cats.push(r); renderCarta(); }
  });

  $("#catList").addEventListener("change", async e => {
    const inp = e.target.closest("[data-cat-nombre]"); if (!inp) return;
    const id = Number(inp.closest("[data-cid]").dataset.cid);
    const c = cats.find(x => x.id === id);
    const nombre = inp.value.trim().slice(0, 40);
    if (!c || !nombre) { inp.value = c?.nombre || ""; return; }
    if (nombre === c.nombre) return;
    const r = await conGuardado(() => A.actualizarCategoria(id, { nombre }), "Guardado");
    if (r) Object.assign(c, r);
    inp.blur(); renderCarta();
  });

  $("#catList").addEventListener("click", async e => {
    const row = e.target.closest("[data-cid]"); if (!row) return;
    const id = Number(row.dataset.cid);
    const c = cats.find(x => x.id === id); if (!c) return;
    if (e.target.closest("[data-cat-franja]")) {
      const actual = c.hora_desde ? `${String(c.hora_desde).slice(0, 5)}-${String(c.hora_hasta).slice(0, 5)}` : "";
      const r = prompt(`Horario de "${c.nombre}" (ej.: 07:00-11:00).\nDéjalo vacío para venderla todo el día.`, actual);
      if (r === null) return;
      const t = r.replace(/\s+/g, "");
      let patch;
      if (!t) patch = { hora_desde: null, hora_hasta: null };
      else {
        const m = t.match(/^(\d{1,2}):?(\d{2})[-–a](\d{1,2}):?(\d{2})$/i);
        const hh = (h, mi) => `${String(h).padStart(2, "0")}:${mi}`;
        const a = m && hh(m[1], m[2]), b = m && hh(m[3], m[4]);
        if (!m || !U.HHMM_RE.test(a) || !U.HHMM_RE.test(b) || a === b) { toast("Formato: 07:00-11:00 (24 horas)", 3000, "warning"); return; }
        patch = { hora_desde: a, hora_hasta: b };
      }
      const res = await conGuardado(() => A.actualizarCategoria(id, patch), patch.hora_desde ? `${c.nombre}: ${patch.hora_desde}–${patch.hora_hasta}` : `${c.nombre}: todo el día`);
      if (res) { Object.assign(c, res); renderCarta(); }
    } else if (e.target.closest("[data-cat-icono]")) {
      const ic = await elegirIcono(c.icono);
      if (ic && ic !== c.icono) { const r = await conGuardado(() => A.actualizarCategoria(id, { icono: ic }), "Icono cambiado"); if (r) { Object.assign(c, r); renderCarta(); } }
    } else if (e.target.closest("[data-cat-borrar]")) {
      if (prods.some(p => p.categoria_id === id)) { toast("Primero mueve o elimina los platos de esta categoría", 3500, "warning"); return; }
      if (!confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return;
      const r = await conGuardado(() => A.borrarCategoria(id), "Categoría eliminada");
      if (r) { cats = cats.filter(x => x.id !== id); renderCarta(); }
    } else {
      const b = e.target.closest("[data-cat-mover]"); if (!b || b.disabled) return;
      await intercambiar(cats, cats.indexOf(c), Number(b.dataset.catMover), A.actualizarCategoria);
    }
  });

  /** Intercambia el orden de dos elementos (2 actualizaciones pequeñas). */
  async function intercambiar(lista, i, dir, actualizar) {
    const j = i + dir;
    if (j < 0 || j >= lista.length) return;
    const a = lista[i], b = lista[j];
    let oa = b.orden, ob = a.orden;
    if (oa === ob) { oa = j; ob = i; }
    try {
      const [ra, rb] = await Promise.all([actualizar(a.id, { orden: oa }), actualizar(b.id, { orden: ob })]);
      Object.assign(a, ra); Object.assign(b, rb);
      lista.sort((x, y) => x.orden - y.orden || x.id - y.id);
    } catch (e) { manejarError(e); }
    renderCarta();
  }

  /* =================== CARTA: PLATOS =================== */
  $("#adminProducts").addEventListener("change", async e => {
    const row = e.target.closest("[data-pid]"); if (!row) return;
    const id = Number(row.dataset.pid);
    const p = prods.find(x => x.id === id); if (!p) return;
    const el = e.target;
    let patch;
    if (el.matches("[data-disp]")) patch = { disponible: el.checked };
    else if (el.matches("[data-precio]")) {
      const v = Number(el.value);
      if (!Number.isFinite(v) || v < 0 || v > 9999) { toast("Precio inválido (0 a 9999)", 2400, "warning"); el.value = Number(p.precio).toFixed(2); return; }
      const precio = Math.round(v * 100) / 100;
      if (toCents(precio) === toCents(p.precio)) { el.value = precio.toFixed(2); return; }
      if (precio === 0 && !confirm(`¿Poner ${p.nombre} a S/ 0.00?`)) { el.value = Number(p.precio).toFixed(2); return; }
      patch = { precio };
    } else return;
    el.disabled = true;
    const r = await conGuardado(() => A.actualizarProducto(id, patch),
      "disponible" in patch ? (patch.disponible ? `${p.nombre} disponible` : `${p.nombre} agotado`) : "Precio guardado");
    if (r) Object.assign(p, r);
    el.disabled = false;
    if (document.activeElement === el) el.blur();
    renderCarta();
  });

  $("#adminProducts").addEventListener("click", async e => {
    const row = e.target.closest("[data-pid]"); if (!row) return;
    const p = prods.find(x => x.id === Number(row.dataset.pid)); if (!p) return;
    if (e.target.closest("[data-editar]")) { abrirEditor(p); return; }
    const b = e.target.closest("[data-mover]"); if (!b || b.disabled) return;
    const lista = prods.filter(x => x.categoria_id === p.categoria_id).sort((a, c) => a.orden - c.orden || a.id - c.id);
    await intercambiar(lista, lista.indexOf(p), Number(b.dataset.mover), A.actualizarProducto);
  });

  /* ---------- Editor de plato ---------- */
  const modal = $("#prodModal");
  let editando = null;        // fila o null (nuevo)
  let fotoPendiente = null;   // Blob comprimido
  let fotoQuitar = false;
  let previewUrl = "";
  let iconoSel = "plato";

  $("#pTag").innerHTML = `<option value="">Sin etiqueta</option>` +
    Object.entries(TAGS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("");
  $("#pIconos").innerHTML = ICON.comida.map(n =>
    `<button type="button" class="ip" data-icono="${n}" role="radio" aria-checked="false" title="${n}">${ICON(n)}</button>`).join("");

  function pintarPreview() {
    const prev = $("#pPrev");
    if (previewUrl) prev.innerHTML = `<img src="${esc(previewUrl)}" alt="">`;
    else {
      const src = !fotoQuitar && editando?.img ? Store.mediaUrl(editando.img) : "";
      prev.innerHTML = src ? `<img src="${esc(src)}" alt="" data-icon="${esc(iconoSel)}">` : `<span class="ph-icon">${ICON(iconoSel)}</span>`;
    }
  }
  function marcarIcono(n) {
    iconoSel = ICON.valid(n) ? n : "plato";
    $$("#pIconos .ip").forEach(b => { const on = b.dataset.icono === iconoSel; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    pintarPreview();
  }
  function limpiarPreview() { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ""; }

  function abrirEditor(p) {
    if (!cats.length) { toast("Primero crea una categoría", 2600, "warning"); return; }
    editando = p || null; fotoPendiente = null; fotoQuitar = false; limpiarPreview();
    $("#prodTitle").textContent = p ? "Editar plato" : "Nuevo plato";
    $("#pNombre").value = p?.nombre || "";
    $("#pDesc").value = p?.descripcion || "";
    $("#pPrecio").value = p ? Number(p.precio).toFixed(2) : "";
    $("#pCat").innerHTML = cats.map(c => `<option value="${Number(c.id)}">${esc(c.nombre)}</option>`).join("");
    $("#pCat").value = String(p?.categoria_id || cats[0].id);
    $("#pTag").value = p?.tag || "";
    $("#pDisp").checked = p ? !!p.disponible : true;
    pintarOpciones((U.cleanOpciones(p?.opciones) || []).map(g => ({ ...g, items: g.items.map(it => ({ nombre: it.nombre, precio: it.precio })) })));
    $("#pBorrar").hidden = !p;
    $("#pFile").value = "";
    marcarIcono(p?.icono || cats.find(c => c.id === Number($("#pCat").value))?.icono || "plato");
    modal.hidden = false;
    document.body.classList.add("no-scroll");
    setTimeout(() => { if (!modal.contains(document.activeElement)) $("#pNombre").focus(); }, 50);
  }
  function cerrarEditor() { modal.hidden = true; limpiarPreview(); document.body.classList.remove("no-scroll"); }
  $("#addProd").addEventListener("click", () => abrirEditor(null));
  modal.addEventListener("click", e => { if (e.target === modal || e.target.closest("[data-cerrar]")) cerrarEditor(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) cerrarEditor(); });
  $("#pIconos").addEventListener("click", e => { const b = e.target.closest("[data-icono]"); if (b) marcarIcono(b.dataset.icono); });

  $("#pFile").addEventListener("change", async e => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      toast("Optimizando foto…", 1500, "image");
      fotoPendiente = await Imagen.plato(f);
      fotoQuitar = false;
      limpiarPreview(); previewUrl = URL.createObjectURL(fotoPendiente);
      pintarPreview();
      toast(`Foto lista (${Math.round(fotoPendiente.size / 1024)} KB)`, 2000, "check-circle");
    } catch (err) { manejarError(err); }
  });
  $("#pQuitarFoto").addEventListener("click", () => { fotoPendiente = null; fotoQuitar = true; limpiarPreview(); pintarPreview(); });

  let guardandoProd = false;
  $("#prodForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (guardandoProd) return;
    const nombre = $("#pNombre").value.replace(/\s+/g, " ").trim();
    const descripcion = $("#pDesc").value.trim();
    const precio = Math.round(Number($("#pPrecio").value) * 100) / 100;
    const categoria_id = Number($("#pCat").value);
    const tag = $("#pTag").value;
    if (!nombre || nombre.length > 80) { toast("Escribe el nombre del plato", 2400, "warning"); $("#pNombre").focus(); return; }
    if ($("#pPrecio").value === "" || !Number.isFinite(precio) || precio < 0 || precio > 9999) { toast("Precio inválido", 2400, "warning"); $("#pPrecio").focus(); return; }
    if (!cats.some(c => c.id === categoria_id)) { toast("Elige una categoría", 2400, "warning"); return; }
    if (descripcion.length > 300 || !(tag === "" || TAGS[tag])) return;
    const opciones = opcionesParaGuardar();
    if (!opciones) return;

    guardandoProd = true; $("#pGuardar").disabled = true;
    let subida = "";
    try {
      const anterior = editando?.img || "";
      let img = fotoQuitar ? "" : anterior;
      if (fotoPendiente) { subida = await A.subirImagen(negId, fotoPendiente, "plato"); img = subida; }
      const datos = { nombre, descripcion, precio, categoria_id, tag, icono: iconoSel, img, disponible: $("#pDisp").checked, opciones };
      if (editando) {
        const r = await A.actualizarProducto(editando.id, datos);
        Object.assign(editando, r);
      } else {
        const orden = prods.filter(p => p.categoria_id === categoria_id).reduce((m, p) => Math.max(m, p.orden), 0) + 1;
        prods.push(await A.crearProducto(negId, { ...datos, orden: Math.min(orden, 9999) }));
      }
      subida = "";
      if (anterior && anterior !== img) A.borrarImagen(anterior);   // libera almacenamiento
      toast(editando ? "Plato actualizado" : "Plato creado", 2000, "check-circle");
      cerrarEditor(); renderCarta();
    } catch (err) {
      if (subida) A.borrarImagen(subida);                            // no dejar archivos huérfanos
      manejarError(err);
    } finally { guardandoProd = false; $("#pGuardar").disabled = false; }
  });

  /* ---------- Extras y variantes ---------- */
  const MAX_GRUPOS = 6, MAX_OPS = 12;
  function pintarOpciones(grupos) {
    $("#opGrupos").innerHTML = grupos.map((g, gi) => `
      <div class="op-grupo" data-g="${gi}">
        <div class="op-row">
          <input class="field field-sm" data-f="nombre" maxlength="40" placeholder="Nombre del grupo (ej.: Tamaño)" value="${esc(g.nombre)}" aria-label="Nombre del grupo">
          <button class="icon-btn" type="button" data-op="del-g" aria-label="Quitar grupo">${ICON("trash")}</button>
        </div>
        <div class="op-row op-reglas">
          <label class="chk"><input type="checkbox" data-f="req" ${g.min > 0 ? "checked" : ""}> Obligatorio</label>
          <label class="op-max">Puede elegir hasta <input class="field field-sm" type="number" data-f="max" min="1" max="${MAX_OPS}" value="${Number(g.max) || 1}" aria-label="Máximo a elegir"></label>
        </div>
        <div class="op-items">${g.items.map((it, ii) => `
          <div class="op-item" data-i="${ii}">
            <input class="field field-sm" data-f="inom" maxlength="40" placeholder="Opción (ej.: Familiar)" value="${esc(it.nombre)}" aria-label="Nombre de la opción">
            <label class="op-precio"><span>+ S/</span><input class="field field-sm" type="number" data-f="iprecio" min="0" max="999" step="0.10" inputmode="decimal" value="${it.precio === "" || it.precio == null ? "" : esc(Number(it.precio).toFixed(2))}" placeholder="0.00" aria-label="Precio extra"></label>
            <button class="icon-btn" type="button" data-op="del-i" aria-label="Quitar opción">${ICON("x")}</button>
          </div>`).join("")}
        </div>
        ${g.items.length < MAX_OPS ? `<button class="link-btn" type="button" data-op="add-i">+ Agregar opción</button>` : ""}
      </div>`).join("");
    $("#opAddGrupo").hidden = grupos.length >= MAX_GRUPOS;
  }
  /** Lee lo que el dueño escribió (sin validar) para poder agregar/quitar filas sin perder nada. */
  const leerOpciones = () => $$("#opGrupos .op-grupo").map(g => ({
    nombre: $('[data-f="nombre"]', g).value,
    min: $('[data-f="req"]', g).checked ? 1 : 0,
    max: Number($('[data-f="max"]', g).value) || 1,
    items: $$(".op-item", g).map(it => ({ nombre: $('[data-f="inom"]', it).value, precio: $('[data-f="iprecio"]', it).value }))
  }));
  $("#opAddGrupo").addEventListener("click", () => {
    const gs = leerOpciones(); if (gs.length >= MAX_GRUPOS) return;
    gs.push({ nombre: "", min: 0, max: 1, items: [{ nombre: "", precio: "" }, { nombre: "", precio: "" }] });
    pintarOpciones(gs);
    $(`#opGrupos [data-g="${gs.length - 1}"] [data-f="nombre"]`)?.focus();
  });
  $("#opGrupos").addEventListener("click", e => {
    const b = e.target.closest("[data-op]"); if (!b) return;
    const gs = leerOpciones();
    const gi = Number(b.closest("[data-g]").dataset.g);
    if (b.dataset.op === "del-g") {
      if (gs[gi].items.some(it => it.nombre.trim()) && !confirm(`¿Quitar el grupo "${gs[gi].nombre.trim() || "sin nombre"}"?`)) return;
      gs.splice(gi, 1);
    } else if (b.dataset.op === "add-i" && gs[gi].items.length < MAX_OPS) {
      gs[gi].items.push({ nombre: "", precio: "" });
    } else if (b.dataset.op === "del-i") {
      gs[gi].items.splice(Number(b.closest("[data-i]").dataset.i), 1);
      if (!gs[gi].items.length) gs.splice(gi, 1);
    } else return;
    pintarOpciones(gs);
    if (b.dataset.op === "add-i") { const its = $$(`#opGrupos [data-g="${gi}"] [data-f="inom"]`); its[its.length - 1]?.focus(); }
  });
  /** Valida y devuelve el JSON para el servidor, o null (con aviso) si algo falta. */
  function opcionesParaGuardar() {
    const out = [];
    const marcar = (el, msg) => { toast(msg, 2800, "warning"); el?.focus(); return null; };
    for (const [gi, g] of leerOpciones().entries()) {
      const gEl = $(`#opGrupos [data-g="${gi}"]`);
      const items = [];
      for (const [ii, it] of g.items.entries()) {
        const iEl = $$(".op-item", gEl)[ii];
        const nombre = it.nombre.replace(/\s+/g, " ").trim();
        if (!nombre && it.precio === "") continue;                         // fila vacía: se ignora
        if (!nombre || nombre.length > 40) return marcar($('[data-f="inom"]', iEl), "Escribe el nombre de la opción");
        const precio = it.precio === "" ? 0 : Math.round(Number(it.precio) * 100) / 100;
        if (!Number.isFinite(precio) || precio < 0 || precio > 999) return marcar($('[data-f="iprecio"]', iEl), "Precio de opción inválido (0 a 999)");
        items.push({ nombre, precio });
      }
      const nombre = g.nombre.replace(/\s+/g, " ").trim();
      if (!items.length && !nombre) continue;                              // grupo vacío: se ignora
      if (!nombre || nombre.length > 40) return marcar($('[data-f="nombre"]', gEl), "Escribe el nombre del grupo (ej.: Tamaño)");
      if (!items.length) return marcar($('[data-f="inom"]', gEl), `Agrega al menos una opción en "${nombre}"`);
      const max = Math.min(Math.max(1, Math.round(g.max)), items.length);
      out.push({ nombre, min: Math.min(g.min, max), max, items });
    }
    return out;
  }

  $("#pBorrar").addEventListener("click", async () => {
    if (!editando || !confirm(`¿Eliminar "${editando.nombre}" de la carta?`)) return;
    const p = editando;
    const r = await conGuardado(() => A.borrarProducto(p.id), "Plato eliminado");
    if (r) {
      prods = prods.filter(x => x.id !== p.id);
      if (p.img) A.borrarImagen(p.img);
      cerrarEditor(); renderCarta();
    }
  });

  /* ---------- Selector de icono (categorías) ---------- */
  function elegirIcono(actual) {
    return new Promise(resolve => {
      const wrap = document.createElement("div");
      wrap.className = "modal";
      wrap.innerHTML = `<div class="modal-card"><div class="modal-head"><h3>Elige un icono</h3>
        <button class="icon-btn" type="button" data-x aria-label="Cerrar">${ICON("x")}</button></div>
        <div class="icon-picker">${ICON.comida.map(n => `<button type="button" class="ip ${n === actual ? "on" : ""}" data-icono="${n}" title="${n}">${ICON(n)}</button>`).join("")}</div></div>`;
      const fin = v => { wrap.remove(); resolve(v); };
      wrap.addEventListener("click", e => {
        const b = e.target.closest("[data-icono]");
        if (b) fin(b.dataset.icono); else if (e.target === wrap || e.target.closest("[data-x]")) fin(null);
      });
      document.body.appendChild(wrap);
    });
  }

  /* =================== NEGOCIO =================== */
  const pend = { logo: null, portada: null };
  const quitar = { logo: false, portada: false };
  const prevUrl = { logo: "", portada: "" };

  function pintarImgCampo(campo) {
    const cont = campo === "logo" ? $("#prevLogo") : $("#prevPortada");
    const src = prevUrl[campo] || (!quitar[campo] && neg?.[campo] ? Store.mediaUrl(neg[campo]) : "");
    cont.innerHTML = src ? `<img src="${esc(src)}" alt="">` : `<span class="ph-icon">${ICON("image")}</span>`;
  }
  function resetImgs() {
    for (const k of ["logo", "portada"]) { pend[k] = null; quitar[k] = false; if (prevUrl[k]) URL.revokeObjectURL(prevUrl[k]); prevUrl[k] = ""; pintarImgCampo(k); }
  }

  function llenarFormNegocio() {
    if (!neg) return;
    $("#shareUrl").textContent = enlaceCarta();
    QRC.vista();
    $("#fAbierta").checked = !!neg.tienda_abierta;
    $("#fMensaje").value = neg.mensaje || "";
    pintarHorarios(U.cleanHorarios(neg.horarios));
    $("#fNombre").value = neg.nombre || "";
    $("#fEslogan").value = neg.eslogan || "";
    $("#fWhatsapp").value = neg.whatsapp || "";
    $("#fHorario").value = neg.horario || "";
    $("#fDireccion").value = neg.direccion || "";
    $("#fCiudad").value = neg.ciudad || "";
    $("#fColor1").value = U.HEX_RE.test(neg.color1) ? neg.color1 : "#ffd400";
    $("#fColor2").value = U.HEX_RE.test(neg.color2) ? neg.color2 : "#e3161b";
    $("#fDelivery").checked = !!neg.delivery_activo;
    $("#fCosto").value = Number(neg.costo_delivery || 0).toFixed(2);
    $("#fRecojo").checked = !!neg.recojo_activo;
    const metodos = Array.isArray(neg.metodos_pago) ? neg.metodos_pago : [];
    $("#fPagos").innerHTML = Object.keys(PAGOS).map(m =>
      `<label class="chk">${ICON(PAGOS[m])}<input type="checkbox" value="${esc(m)}" ${metodos.includes(m) ? "checked" : ""}> ${esc(m)}</label>`).join("");
    resetImgs();
  }

  $("#copyLink").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(enlaceCarta()); toast("Enlace copiado", 1800, "copy"); }
    catch { prompt("Copia el enlace:", enlaceCarta()); }
  });

  $("#negForm").addEventListener("change", async e => {
    const inp = e.target.closest("[data-subir]"); if (!inp) return;
    const campo = inp.dataset.subir;
    const f = inp.files?.[0]; inp.value = "";
    if (!f || !(campo in pend)) return;
    try {
      toast("Optimizando imagen…", 1500, "image");
      pend[campo] = campo === "logo" ? await Imagen.logo(f) : await Imagen.portada(f);
      quitar[campo] = false;
      if (prevUrl[campo]) URL.revokeObjectURL(prevUrl[campo]);
      prevUrl[campo] = URL.createObjectURL(pend[campo]);
      pintarImgCampo(campo);
      toast("Imagen lista: pulsa Guardar", 2400, "check-circle");
    } catch (err) { manejarError(err); }
  });
  $("#negForm").addEventListener("click", e => {
    const b = e.target.closest("[data-quitar]"); if (!b) return;
    const campo = b.dataset.quitar;
    pend[campo] = null; quitar[campo] = true;
    if (prevUrl[campo]) URL.revokeObjectURL(prevUrl[campo]); prevUrl[campo] = "";
    pintarImgCampo(campo);
  });

  let guardandoNeg = false;
  $("#negForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (guardandoNeg || !neg) return;
    const nombre = $("#fNombre").value.replace(/\s+/g, " ").trim();
    const whatsapp = soloCelular($("#fWhatsapp").value);
    const costo = Number($("#fCosto").value);
    const metodos = $$("#fPagos input:checked").map(i => i.value).filter(m => PAGOS[m]);
    const del = $("#fDelivery").checked, rec = $("#fRecojo").checked;
    if (nombre.length < 2 || nombre.length > 60) { toast("El nombre debe tener 2 a 60 caracteres", 2600, "warning"); $("#fNombre").focus(); return; }
    if (whatsapp && !/^9\d{8}$/.test(whatsapp)) { toast("WhatsApp: 9 dígitos que empiezan con 9", 2600, "warning"); $("#fWhatsapp").focus(); return; }
    if (!Number.isFinite(costo) || costo < 0 || costo > 100) { toast("Costo de delivery inválido (0 a 100)", 2600, "warning"); $("#fCosto").focus(); return; }
    if (!del && !rec) { toast("Activa delivery o recojo (al menos uno)", 2600, "warning"); return; }
    if (!metodos.length) { toast("Elige al menos un método de pago", 2600, "warning"); return; }
    const horarios = leerHorarios();
    if (!horarios) return;

    guardandoNeg = true; $("#saveNeg").disabled = true;
    const subidas = [];
    try {
      const patch = {
        nombre, eslogan: $("#fEslogan").value.trim().slice(0, 120), whatsapp,
        direccion: $("#fDireccion").value.trim().slice(0, 150), ciudad: $("#fCiudad").value.trim().slice(0, 60),
        horario: $("#fHorario").value.trim().slice(0, 120),
        color1: U.HEX_RE.test($("#fColor1").value) ? $("#fColor1").value : "#ffd400",
        color2: U.HEX_RE.test($("#fColor2").value) ? $("#fColor2").value : "#e3161b",
        costo_delivery: Math.round(costo * 100) / 100, delivery_activo: del, recojo_activo: rec,
        metodos_pago: metodos, tienda_abierta: $("#fAbierta").checked, mensaje: $("#fMensaje").value.trim().slice(0, 200), horarios
      };
      const viejas = [];
      for (const k of ["logo", "portada"]) {
        if (pend[k]) { const path = await A.subirImagen(negId, pend[k], k); subidas.push(path); patch[k] = path; if (neg[k]) viejas.push(neg[k]); }
        else if (quitar[k]) { patch[k] = ""; if (neg[k]) viejas.push(neg[k]); }
      }
      neg = await A.actualizarNegocio(negId, patch);
      subidas.length = 0;
      viejas.forEach(p => A.borrarImagen(p));
      const item = negocios.find(n => n.id === negId); if (item) item.nombre = neg.nombre;
      pintarCabecera(); llenarFormNegocio();
      toast("Cambios guardados", 2000, "check-circle");
    } catch (err) {
      subidas.forEach(p => A.borrarImagen(p));
      manejarError(err);
    } finally { guardandoNeg = false; $("#saveNeg").disabled = false; }
  });

  /* =================== IMPRESIÓN DE COMANDAS =================== */
  const Impresion = (() => {
    const K = "cd_impresion_v1";
    let cfg = { papel: "80", auto: false };
    try { const c = JSON.parse(localStorage.getItem(K)); if (c && ["58", "80", "a4"].includes(c.papel)) cfg = { papel: c.papel, auto: c.auto === true }; } catch {}
    const guardar = () => { try { localStorage.setItem(K, JSON.stringify(cfg)); } catch {} };
    $("#fPapel").value = cfg.papel; $("#fAutoPrint").checked = cfg.auto;
    $("#fPapel").addEventListener("change", e => { if (["58", "80", "a4"].includes(e.target.value)) { cfg.papel = e.target.value; guardar(); } });
    $("#fAutoPrint").addEventListener("change", e => { cfg.auto = e.target.checked; guardar(); });
    return { papel: () => cfg.papel, auto: () => cfg.auto };
  })();
  function imprimir(p) {
    const esDel = p.tipo === "delivery";
    const fila = (a, b, cls = "") => `<div class="tk-row ${cls}"><span>${a}</span><span>${b}</span></div>`;
    const items = (Array.isArray(p.items) ? p.items : []).map(it => {
      const ops = Array.isArray(it.opciones) ? it.opciones.filter(o => typeof o === "string") : [];
      return `<div class="tk-item">${fila(`<b>${esc(it.qty)} x ${esc(it.nombre)}</b>`, money(toCents(it.precio) * Number(it.qty || 0)))}
        ${ops.map(o => `<div class="tk-sub">+ ${esc(o)}</div>`).join("")}
        ${typeof it.nota === "string" && it.nota ? `<div class="tk-sub tk-nota">» ${esc(it.nota)}</div>` : ""}</div>`;
    }).join("");
    const t = $("#ticket");
    t.className = `ticket papel-${Impresion.papel()}`;
    t.innerHTML = `
      <div class="tk-c tk-neg">${esc(neg?.nombre || "")}</div>
      <div class="tk-c">${esc(fmtFecha(p.creado))}</div>
      <div class="tk-c tk-cod">#${esc(p.codigo)}</div>
      <div class="tk-c tk-tipo">${esDel ? "DELIVERY" : "RECOJO EN LOCAL"}</div>
      <hr>
      <div><b>Cliente:</b> ${esc(p.nombre)}</div>
      <div><b>Cel.:</b> ${esc(p.telefono)}</div>
      ${esDel && p.direccion ? `<div><b>Dirección:</b> ${esc(p.direccion)}</div>` : ""}
      ${esDel && p.repartidor_nombre ? `<div><b>Repartidor:</b> ${esc(p.repartidor_nombre)}</div>` : ""}
      <hr>${items}<hr>
      ${fila("Subtotal", money(toCents(p.subtotal)))}
      ${esDel ? fila("Delivery", money(toCents(p.costo_delivery))) : ""}
      ${fila("<b>TOTAL</b>", `<b>${money(toCents(p.total))}</b>`, "tk-total")}
      <div>Pago: <b>${esc(p.pago)}</b></div>
      ${p.nota ? `<hr><div class="tk-nota"><b>Nota:</b> ${esc(p.nota)}</div>` : ""}
      <hr><div class="tk-c">¡Gracias por tu pedido!</div>`;
    document.body.classList.add("imprimiendo");
    const fin = () => { document.body.classList.remove("imprimiendo"); removeEventListener("afterprint", fin); };
    addEventListener("afterprint", fin);
    setTimeout(() => { try { window.print(); } catch {} setTimeout(fin, 1000); }, 30);
  }

  /* =================== CÓDIGO QR =================== */
  const QRC = (() => {
    let logoImg = null, logoDe = "";
    function cargarLogo() {
      const src = Store.mediaUrl(neg?.logo);
      if (src === logoDe) return Promise.resolve(logoImg);
      logoDe = src; logoImg = null;
      if (!src) return Promise.resolve(null);
      return new Promise(res => {
        const i = new Image();
        i.crossOrigin = "anonymous";            // sin esto el canvas no se podría descargar
        i.onload = () => { logoImg = i; res(i); };
        i.onerror = () => res(null);
        i.src = src;
      });
    }
    /** Dibuja el QR (con logo al centro) en un canvas cuadrado. */
    function dibujarQR(ctx, x, y, lado, logo) {
      const q = QR.matriz(enlaceCarta());
      QR.dibujar(ctx, q, x, y, lado, { oscuro: "#111111", claro: "#ffffff" });
      if (!logo) return;
      const total = q.n + 8, mod = lado / total;
      const L = Math.round(mod * Math.floor(q.n * 0.22)), cx = x + lado / 2, cy = y + lado / 2, pad = Math.round(mod * 0.8);
      ctx.fillStyle = "#ffffff";
      const r = Math.round(mod * 1.2), bx = cx - L / 2 - pad, by = cy - L / 2 - pad, bw = L + pad * 2;
      ctx.beginPath(); ctx.moveTo(bx + r, by); ctx.arcTo(bx + bw, by, bx + bw, by + bw, r); ctx.arcTo(bx + bw, by + bw, bx, by + bw, r);
      ctx.arcTo(bx, by + bw, bx, by, r); ctx.arcTo(bx, by, bx + bw, by, r); ctx.closePath(); ctx.fill();
      const k = Math.min(L / logo.naturalWidth, L / logo.naturalHeight);
      const w = logo.naturalWidth * k, h = logo.naturalHeight * k;
      ctx.drawImage(logo, cx - w / 2, cy - h / 2, w, h);
    }
    async function vista() {
      const c = $("#qrPrev"); if (!c || !neg) return;
      try {
        const logo = await cargarLogo();
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, c.width, c.height);
        dibujarQR(ctx, 0, 0, c.width, logo);
      } catch (e) { manejarError(e); }
    }
    function descargar(canvas, nombre) {
      canvas.toBlob(b => {
        if (!b) { toast("No se pudo generar la imagen", 2600, "warning"); return; }
        const url = URL.createObjectURL(b), a = document.createElement("a");
        a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, "image/png");
    }
    const archivo = suf => `${(neg?.slug || "carta").replace(/[^a-z0-9-]/g, "")}-${suf}.png`;
    async function png() {
      const c = document.createElement("canvas"); c.width = c.height = 1200;
      dibujarQR(c.getContext("2d"), 0, 0, 1200, await cargarLogo());
      descargar(c, archivo("qr"));
    }
    /** Cartel A6 vertical (1240×1748 px, ~300 ppp): logo, nombre, llamada a la acción, QR y enlace. */
    async function cartel() {
      const logo = await cargarLogo();
      try { await document.fonts?.ready; } catch {}
      const W = 1240, H = 1748, c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d");
      const c1 = U.HEX_RE.test(neg.color1) ? neg.color1 : "#ffd400", c2 = U.HEX_RE.test(neg.color2) ? neg.color2 : "#e3161b";
      x.fillStyle = "#15110e"; x.fillRect(0, 0, W, H);
      x.fillStyle = c2; x.fillRect(0, 0, W, 28); x.fillRect(0, H - 28, W, 28);
      let y = 110;
      if (logo) {
        const k = Math.min(420 / logo.naturalWidth, 230 / logo.naturalHeight), w = logo.naturalWidth * k, h = logo.naturalHeight * k;
        x.drawImage(logo, (W - w) / 2, y, w, h); y += h + 50;
      }
      x.textAlign = "center"; x.textBaseline = "alphabetic";
      const ajustar = (txt, max, px, fam) => { let s = px; do { x.font = `${s}px ${fam}`; s -= 4; } while (x.measureText(txt).width > max && s > 20); };
      x.fillStyle = "#f4ebdd"; ajustar(neg.nombre.toUpperCase(), W - 160, 110, "'Bebas Neue', Impact, sans-serif");
      y += 90; x.fillText(neg.nombre.toUpperCase(), W / 2, y);
      x.fillStyle = c1; ajustar("ESCANEA Y HAZ TU PEDIDO", W - 160, 64, "'Bebas Neue', Impact, sans-serif");
      y += 90; x.fillText("ESCANEA Y HAZ TU PEDIDO", W / 2, y);
      const lado = 760, qx = (W - lado) / 2, qy = y + 60;
      x.fillStyle = "#ffffff"; x.fillRect(qx - 30, qy - 30, lado + 60, lado + 60);
      dibujarQR(x, qx, qy, lado, logo);
      y = qy + lado + 110;
      x.fillStyle = "#f4ebdd"; ajustar(enlaceCarta().replace(/^https?:\/\//, ""), W - 160, 40, "Poppins, Arial, sans-serif");
      x.fillText(enlaceCarta().replace(/^https?:\/\//, ""), W / 2, y);
      const tipos = [neg.delivery_activo && "Delivery", neg.recojo_activo && "Recojo en local"].filter(Boolean).join("  ·  ");
      x.fillStyle = "#b9ab98"; x.font = "36px Poppins, Arial, sans-serif"; x.fillText(tipos, W / 2, y + 70);
      descargar(c, archivo("cartel"));
    }
    return { vista, png, cartel };
  })();
  $("#qrDescargar").addEventListener("click", () => QRC.png().catch(manejarError));
  $("#qrCartel").addEventListener("click", () => QRC.cartel().catch(manejarError));

  /* =================== HORARIO DE ATENCIÓN =================== */
  const DIAS_CORTOS = ["", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  function pintarHorarios(h) {
    const auto = Object.keys(h).length > 0;
    $("#fHorAuto").checked = auto;
    $("#fHorBox").hidden = !auto;
    const t = (v, campo, d) => `<input class="field field-sm" type="time" data-h="${campo}" value="${esc(v || "")}" aria-label="${esc(U.DIAS[d])} ${campo}">`;
    $("#fHorDias").innerHTML = [1, 2, 3, 4, 5, 6, 7].map(d => {
      const r = h[d] || [], abierto = auto ? r.length > 0 : d <= 6;
      const r1 = r[0] || (auto ? [] : ["11:00", "23:00"]), r2 = r[1] || [];
      return `<div class="hor-dia ${abierto ? "" : "cerrado"}" data-dia="${d}">
        <label class="chk"><input type="checkbox" data-h="on" ${abierto ? "checked" : ""}> ${DIAS_CORTOS[d]}</label>
        <span class="hor-turno">${t(r1[0], "a1", d)}<span>–</span>${t(r1[1], "b1", d)}</span>
        <span class="hor-turno t2">${t(r2[0], "a2", d)}<span>–</span>${t(r2[1], "b2", d)}</span>
        <span class="hor-cerrado muted small">Cerrado</span>
      </div>`;
    }).join("");
  }
  $("#fHorAuto").addEventListener("change", e => {
    $("#fHorBox").hidden = !e.target.checked;
    if (e.target.checked && !$$('#fHorDias [data-h="a1"]').some(i => i.value)) pintarHorarios({ 1: [["11:00", "23:00"]], 2: [["11:00", "23:00"]], 3: [["11:00", "23:00"]], 4: [["11:00", "23:00"]], 5: [["11:00", "23:00"]], 6: [["11:00", "23:00"]] });
  });
  $("#fHorDias").addEventListener("change", e => {
    if (e.target.matches('[data-h="on"]')) e.target.closest(".hor-dia").classList.toggle("cerrado", !e.target.checked);
  });
  $("#fHorCopiar").addEventListener("click", () => {
    const lun = $('#fHorDias [data-dia="1"]');
    $$("#fHorDias .hor-dia").forEach(f => {
      if (f === lun) return;
      for (const k of ["on", "a1", "b1", "a2", "b2"]) {
        const o = $(`[data-h="${k}"]`, lun), dst = $(`[data-h="${k}"]`, f);
        if (k === "on") dst.checked = o.checked; else dst.value = o.value;
      }
      f.classList.toggle("cerrado", !$('[data-h="on"]', f).checked);
    });
    toast("Horario copiado: revisa domingo", 2200, "copy");
  });
  /** {} si está apagado; el objeto validado; o null (con aviso) si hay un error. */
  function leerHorarios() {
    if (!$("#fHorAuto").checked) return {};
    const out = {};
    for (const f of $$("#fHorDias .hor-dia")) {
      const d = f.dataset.dia, nom = U.DIAS[d];
      if (!$('[data-h="on"]', f).checked) continue;
      const v = k => $(`[data-h="${k}"]`, f).value.slice(0, 5);
      const turnos = [];
      for (const [a, b] of [["a1", "b1"], ["a2", "b2"]]) {
        const x = v(a), y = v(b);
        if (!x && !y && a === "a2") continue;
        if (!U.HHMM_RE.test(x) || !U.HHMM_RE.test(y)) { toast(`Completa la hora de apertura y cierre del ${nom}`, 3000, "warning"); $(`[data-h="${x ? b : a}"]`, f).focus(); return null; }
        if (x === y) { toast(`El ${nom}: la hora de apertura y cierre no pueden ser iguales`, 3000, "warning"); $(`[data-h="${b}"]`, f).focus(); return null; }
        turnos.push([x, y]);
      }
      out[d] = turnos;
    }
    if (!Object.keys(out).length) { toast("Marca al menos un día abierto, o apaga el horario automático", 3200, "warning"); return null; }
    return out;
  }

  /* =================== NÚMEROS BLOQUEADOS =================== */
  function renderBloqueados() {
    const lista = bloqueados || [];
    $("#bloqList").innerHTML = lista.map(b =>
      `<li><span class="icon-line">${ICON("phone")} ${esc(b.telefono)}</span><span class="muted small">${esc(fmtFecha(b.creado))}</span>
       <button class="btn btn-ghost btn-sm" type="button" data-desbloquear="${esc(b.telefono)}">Desbloquear</button></li>`).join("");
    $("#bloqVacio").hidden = lista.length > 0;
  }
  async function cargarBloqueados() {
    const id = negId;
    try {
      const r = await A.bloqueados(id);
      if (id !== negId) return;
      bloqueados = Array.isArray(r) ? r : [];
      renderBloqueados();
    } catch (e) { manejarError(e); }
  }
  async function bloquearTel(tel) {
    const id = negId;
    try {
      await A.bloquear(id, tel);
      if (id !== negId) return;
      bloqueados = null; await cargarBloqueados();
      toast(`Número ${tel} bloqueado`, 2400, "ban");
    } catch (e) { manejarError(e); }
  }
  $("#bloqAdd").addEventListener("click", () => {
    const tel = soloCelular($("#bloqTel").value);
    if (!/^9\d{8}$/.test(tel)) { toast("Celular inválido (9 dígitos que empiezan con 9)", 2600, "warning"); $("#bloqTel").focus(); return; }
    $("#bloqTel").value = "";
    bloquearTel(tel);
  });
  $("#bloqTel").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#bloqAdd").click(); } });
  $("#bloqList").addEventListener("click", async e => {
    const b = e.target.closest("[data-desbloquear]"); if (!b || b.disabled) return;
    const tel = b.dataset.desbloquear, id = negId;
    if (!confirm(`¿Desbloquear el número ${tel}?`)) return;
    b.disabled = true;
    try {
      await A.desbloquear(id, tel);
      if (id !== negId) return;
      bloqueados = (bloqueados || []).filter(x => x.telefono !== tel);
      renderBloqueados();
      toast("Número desbloqueado", 2000, "check-circle");
    } catch (err) { b.disabled = false; manejarError(err); }
  });

  /* =================== INICIO =================== */
  if (!Store.configurado) mostrarLogin("Servidor sin configurar (js/config.js).");
  else if (A.hasSession()) entrar();
  else mostrarLogin();
})();
