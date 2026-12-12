/* ===== Antojitos al Paso · Panel de administración ===== */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const { esc, money, toCents, ESTADOS, FLUJO, FINALES, fmtHora, fmtFecha, wspLink, mensajeError, toast, TAGS } = U;
  const A = Store.admin;
  const POLL_MS = 10000;

  let pedidos = [];
  let productos = [];
  let ajustes = null;
  let filtro = "activos";
  let vista = "pedidos";
  let conocidos = null;        // ids ya vistos (para avisar pedidos nuevos)
  let pollTimer = null;
  let renderPendiente = false;
  const ocupados = new Set();  // ids de pedidos con una acción en curso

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
      if (!(await A.esAdmin())) {
        await A.logout();
        mostrarLogin("Esta cuenta no tiene permisos de administrador.");
        return;
      }
    } catch (e) {
      if (e.code === "RED") { mostrarLogin("📶 Sin conexión con el servidor. Intenta de nuevo."); return; }
      await A.logout();
      mostrarLogin(e.code === "SESION" ? "Tu sesión expiró. Vuelve a ingresar." : "No se pudo verificar tu cuenta.");
      return;
    }
    $("#loginView").hidden = true;
    $("#appView").hidden = false;
    $("#demoBanner").hidden = Store.modo !== "demo";
    $("#userEmail").textContent = A.user()?.email || "";
    await Promise.all([cargarCatalogo(), cargarPedidos(true)]);
    iniciarPoll();
  }

  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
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
      $("#loginMsg").textContent = err.code === "RED" ? "📶 Sin conexión. Intenta de nuevo." : "Correo o contraseña incorrectos.";
    } finally {
      btn.disabled = false; btn.textContent = "Ingresar";
    }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    if (Store.modo === "demo") { toast("En modo demo no hay sesión"); return; }
    await A.logout();
    pedidos = []; conocidos = null;
    $("#orders").innerHTML = "";
    mostrarLogin("Sesión cerrada.");
  });

  /** Manejo común de errores en acciones del panel. */
  function manejarError(e) {
    if (e?.code === "SESION") { A.logout(); mostrarLogin("Tu sesión expiró. Vuelve a ingresar."); return; }
    if (e?.code === "PERMISO") { toast("⛔ No tienes permiso para esta acción", 3500); return; }
    if (e?.code === "ALMACENAMIENTO") { toast("No se pudo guardar en este navegador", 3500); return; }
    toast(mensajeError(e), 3500);
  }

  /* =================== NAVEGACIÓN =================== */
  $(".admin-tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-view]"); if (!b) return;
    vista = b.dataset.view;
    $$(".admin-tabs .tab").forEach(t => { t.classList.toggle("active", t === b); t.setAttribute("aria-selected", t === b); });
    $$(".admin-view").forEach(v => { v.hidden = v.id !== `view-${vista}`; });
    if (vista === "carta" || vista === "ajustes") cargarCatalogo();
  });

  $("#orderFilters").addEventListener("click", e => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    filtro = b.dataset.f;
    $$("#orderFilters .tab").forEach(t => t.classList.toggle("active", t === b));
    renderPedidos(true);
  });
  $("#rango").addEventListener("change", () => cargarPedidos(false));

  /* =================== PEDIDOS =================== */
  const inicioHoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  function desdeISO() {
    if ($("#rango").value === "7") return new Date(Date.now() - 7 * 864e5).toISOString();
    return inicioHoy().toISOString();
  }

  let cargandoPedidos = false;
  async function cargarPedidos(primera) {
    if (cargandoPedidos) return;
    cargandoPedidos = true;
    try {
      const data = await A.pedidos(desdeISO());
      pedidos = (Array.isArray(data) ? data : []).filter(p => p && Number.isInteger(Number(p.id)));
      detectarNuevos(primera);
      renderPedidos(false);
      $("#syncInfo").textContent = `Actualizado ${fmtHora(new Date().toISOString())}`;
    } catch (e) {
      if (e.code === "RED") $("#syncInfo").textContent = "📶 Sin conexión, reintentando…";
      else manejarError(e);
    } finally {
      cargandoPedidos = false;
    }
  }

  function detectarNuevos(primera) {
    const ids = new Set(pedidos.map(p => p.id));
    if (conocidos && !primera) {
      const nuevos = pedidos.filter(p => !conocidos.has(p.id) && p.estado === "recibido");
      if (nuevos.length) {
        toast(`🔔 ${nuevos.length === 1 ? "Nuevo pedido" : `${nuevos.length} pedidos nuevos`}`, 4000);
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
  // El audio necesita una interacción previa del usuario
  document.addEventListener("click", () => { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch {} }, { once: true });

  const hace = iso => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : fmtFecha(iso);
  };
  const siguiente = p => {
    const flujo = FLUJO[p.tipo] || FLUJO.delivery;
    const i = flujo.indexOf(p.estado);
    return i >= 0 && i < flujo.length - 1 ? flujo[i + 1] : null;
  };
  const textoBoton = {
    confirmado: "✅ Confirmar", preparando: "👨‍🍳 A preparación", listo: "🛍️ Listo para recoger",
    en_camino: "🛵 Enviar con repartidor", entregado: "🎉 Marcar entregado"
  };

  function kpis() {
    const hoy = inicioHoy().getTime();
    const deHoy = pedidos.filter(p => Date.parse(p.creado) >= hoy && p.estado !== "cancelado");
    const activos = pedidos.filter(p => !FINALES.has(p.estado));
    $("#kpiPedidos").textContent = deHoy.length;
    $("#kpiVentas").textContent = money(deHoy.reduce((s, p) => s + toCents(p.total), 0));
    $("#kpiDelivery").textContent = money(deHoy.reduce((s, p) => s + toCents(p.costo_delivery), 0));
    $("#kpiActivos").textContent = activos.length;
    const pill = $("#pillActivos");
    pill.textContent = activos.length; pill.hidden = activos.length === 0;
    const nuevos = pedidos.filter(p => p.estado === "recibido").length;
    document.title = `${nuevos ? `(${nuevos}) ` : ""}Panel Admin · Antojitos al Paso`;
  }

  function tarjetaPedido(p) {
    const est = ESTADOS[p.estado] || ESTADOS.recibido;
    const sig = siguiente(p);
    const esDelivery = p.tipo === "delivery";
    const ocupado = ocupados.has(p.id);
    const tel = String(p.telefono || "").replace(/\D/g, "");
    const items = (Array.isArray(p.items) ? p.items : []).map(it =>
      `<li><b>${esc(it.qty)}×</b> ${esc(it.nombre)} <span>${money(toCents(it.precio) * Number(it.qty || 0))}</span></li>`).join("");
    const trackLink = new URL(`seguimiento.html?c=${encodeURIComponent(p.codigo)}`, location.href).href;
    const msgCliente = `Hola ${p.nombre} 👋, te escribimos de ${NEGOCIO.nombre} por tu pedido #${p.codigo}. Síguelo aquí: ${trackLink}`;
    const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.direccion}, Catacaos, Piura`)}`;
    const final = FINALES.has(p.estado);

    return `
    <article class="order st-${esc(p.estado)}" data-id="${Number(p.id)}">
      <header class="order-head">
        <div>
          <b class="order-num">#${esc(p.codigo)}</b>
          <span class="muted small">${esc(hace(p.creado))}</span>
        </div>
        <span class="status st-${esc(p.estado)}">${est.icon} ${esc(est.corto)}</span>
      </header>
      <div class="order-meta">
        <span class="tag-type">${esDelivery ? "🛵 Delivery" : "🏪 Recojo"}</span>
        <span>💳 ${esc(p.pago)}</span>
      </div>
      <div class="order-client">
        <b>👤 ${esc(p.nombre)}</b>
        ${/^9\d{8}$/.test(tel) ? `<span class="contact"><a href="tel:+51${tel}">📞 ${esc(tel)}</a> · <a href="${esc(wspLink(msgCliente, "51" + tel))}" target="_blank" rel="noopener noreferrer">💬 WhatsApp</a></span>` : ""}
        ${esDelivery && p.direccion ? `<a class="addr" href="${esc(mapa)}" target="_blank" rel="noopener noreferrer">📍 ${esc(p.direccion)}</a>` : ""}
        ${p.nota ? `<p class="note">📝 ${esc(p.nota)}</p>` : ""}
      </div>
      <ul class="order-items">${items}</ul>
      <div class="order-total">
        ${esDelivery ? `<span class="muted small">Subtotal ${money(toCents(p.subtotal))} + delivery ${money(toCents(p.costo_delivery))}</span>` : ""}
        <b>${money(toCents(p.total))}</b>
      </div>
      ${esDelivery && !final ? `
      <div class="rider-form">
        <input class="field field-sm" data-rider="nombre" maxlength="60" placeholder="Repartidor" value="${esc(p.repartidor_nombre || "")}" aria-label="Nombre del repartidor" />
        <input class="field field-sm" data-rider="telefono" maxlength="9" inputmode="numeric" placeholder="Celular" value="${esc(p.repartidor_telefono || "")}" aria-label="Celular del repartidor" />
        <button class="btn btn-ghost btn-sm" type="button" data-accion="rider" ${ocupado ? "disabled" : ""}>Guardar</button>
      </div>` : esDelivery && p.repartidor_nombre ? `<p class="muted small">🛵 Repartidor: ${esc(p.repartidor_nombre)}</p>` : ""}
      ${!final ? `
      <div class="order-actions">
        ${sig ? `<button class="btn btn-primary btn-sm" type="button" data-accion="estado" data-estado="${esc(sig)}" ${ocupado ? "disabled" : ""}>${esc(textoBoton[sig] || sig)}</button>` : ""}
        <button class="btn btn-danger btn-sm" type="button" data-accion="cancelar" ${ocupado ? "disabled" : ""}>Cancelar</button>
      </div>` : ""}
    </article>`;
  }

  function renderPedidos(forzar) {
    kpis();
    const cont = $("#orders");
    // No re-pintar mientras el admin escribe (no perder lo que tipea)
    if (!forzar && cont.contains(document.activeElement) && document.activeElement.matches("input")) {
      renderPendiente = true;
      return;
    }
    renderPendiente = false;
    const lista = pedidos.filter(p =>
      filtro === "todos" ? true : filtro === "activos" ? !FINALES.has(p.estado) : p.estado === filtro);
    // Activos: los más antiguos primero (orden de atención)
    if (filtro === "activos") lista.sort((a, b) => Date.parse(a.creado) - Date.parse(b.creado));
    cont.innerHTML = lista.map(tarjetaPedido).join("");
    $("#ordersEmpty").hidden = lista.length > 0;
  }
  $("#orders").addEventListener("focusout", () => {
    setTimeout(() => { if (renderPendiente && !$("#orders").contains(document.activeElement)) renderPedidos(true); }, 150);
  });

  async function actualizarPedido(id, patch, okMsg) {
    if (ocupados.has(id)) return;
    ocupados.add(id);
    renderPedidos(true);
    try {
      const r = await A.actualizarPedido(id, patch);
      const i = pedidos.findIndex(p => p.id === id);
      if (i >= 0 && r) pedidos[i] = { ...pedidos[i], ...r };
      if (okMsg) toast(okMsg);
    } catch (e) {
      manejarError(e);
    } finally {
      ocupados.delete(id);
      renderPedidos(true);
    }
  }

  function leerRider(card) {
    const nombre = $('[data-rider="nombre"]', card)?.value.replace(/\s+/g, " ").trim() ?? "";
    const tel = ($('[data-rider="telefono"]', card)?.value ?? "").replace(/\D/g, "");
    return { nombre, tel };
  }

  $("#orders").addEventListener("click", e => {
    const b = e.target.closest("[data-accion]"); if (!b || b.disabled) return;
    const card = b.closest("[data-id]");
    const id = Number(card?.dataset.id);
    const p = pedidos.find(x => x.id === id);
    if (!p) return;
    const accion = b.dataset.accion;

    if (accion === "cancelar") {
      if (!confirm(`¿Cancelar el pedido #${p.codigo} de ${p.nombre}?`)) return;
      actualizarPedido(id, { estado: "cancelado" }, "Pedido cancelado");
      return;
    }

    if (accion === "rider" || (accion === "estado" && b.dataset.estado === "en_camino")) {
      if (accion === "estado" && siguiente(p) !== "en_camino") return;
      const { nombre, tel } = leerRider(card);
      if (nombre.length < 2 || nombre.length > 60) { toast("Escribe el nombre del repartidor"); $('[data-rider="nombre"]', card)?.focus(); return; }
      if (tel && !/^9\d{8}$/.test(tel)) { toast("Celular del repartidor inválido (9 dígitos)"); $('[data-rider="telefono"]', card)?.focus(); return; }
      const patch = { repartidor_nombre: nombre, repartidor_telefono: tel };
      if (accion === "estado") patch.estado = "en_camino";
      actualizarPedido(id, patch, accion === "rider" ? "Repartidor guardado" : "🛵 Pedido en camino");
      return;
    }

    if (accion === "estado") {
      const nuevo = b.dataset.estado;
      if (!ESTADOS[nuevo] || nuevo !== siguiente(p)) return;   // solo el siguiente paso válido
      actualizarPedido(id, { estado: nuevo }, `${ESTADOS[nuevo].icon} ${ESTADOS[nuevo].corto}`);
    }
  });

  /* =================== POLLING =================== */
  function iniciarPoll() {
    detenerPoll();
    pollTimer = setInterval(() => {
      if (document.hidden || $("#appView").hidden) return;
      cargarPedidos(false);
    }, POLL_MS);
  }
  function detenerPoll() { clearInterval(pollTimer); pollTimer = null; }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !$("#appView").hidden) cargarPedidos(false);
  });
  addEventListener("storage", e => {
    if (Store.modo === "demo" && Store.demoKeys.includes(e.key) && !$("#appView").hidden) { cargarPedidos(false); cargarCatalogo(); }
  });

  /* =================== CARTA Y STOCK =================== */
  async function cargarCatalogo() {
    try {
      const c = await Store.catalogo();
      productos = c.productos;
      ajustes = c.ajustes;
      renderProductos();
      renderAjustes();
    } catch (e) { manejarError(e); }
  }

  function renderProductos() {
    const cont = $("#adminProducts");
    if (cont.contains(document.activeElement) && document.activeElement.matches("input")) return;
    cont.innerHTML = CATEGORIAS.filter(c => c.id !== "todos").map(c => {
      const ps = productos.filter(p => p.cat === c.id);
      if (!ps.length) return "";
      const agot = ps.filter(p => !p.disponible).length;
      return `<h3 class="admin-cat">${esc(c.icono)} ${esc(c.nombre)} ${agot ? `<span class="pill red">${agot} agotado${agot > 1 ? "s" : ""}</span>` : ""}</h3>
      ${ps.map(p => `
        <div class="prod-row ${p.disponible ? "" : "is-out"}" data-pid="${p.id}">
          <div class="prod-thumb">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" data-emoji="${esc(p.emoji)}" data-fallback-class="ci-emoji-txt">` : `<span class="ci-emoji-txt">${esc(p.emoji)}</span>`}</div>
          <div class="prod-name"><b>${esc(p.nombre)}</b><span class="muted small">${p.disponible ? "Disponible" : "Agotado"}</span></div>
          <label class="price-edit"><span>S/</span><input class="field field-sm" type="number" min="0" max="9999" step="0.10" inputmode="decimal" value="${(p.cents / 100).toFixed(2)}" data-campo="precio" aria-label="Precio de ${esc(p.nombre)}"></label>
          <select class="field field-sm" data-campo="tag" aria-label="Etiqueta de ${esc(p.nombre)}">
            <option value="" ${p.tag === "" ? "selected" : ""}>Sin etiqueta</option>
            ${Object.entries(TAGS).map(([k, v]) => `<option value="${k}" ${p.tag === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
          </select>
          <label class="stock-toggle" title="Disponible / Agotado"><input type="checkbox" class="toggle" data-campo="disponible" ${p.disponible ? "checked" : ""} aria-label="${esc(p.nombre)} disponible"></label>
        </div>`).join("")}`;
    }).join("");
  }

  const guardandoProd = new Set();
  $("#adminProducts").addEventListener("change", async e => {
    const el = e.target.closest("[data-campo]"); if (!el) return;
    const row = el.closest("[data-pid]");
    const id = Number(row?.dataset.pid);
    const p = productos.find(x => x.id === id);
    if (!p) return;
    const campo = el.dataset.campo;
    let patch;
    if (campo === "disponible") patch = { disponible: el.checked };
    else if (campo === "tag") { if (!(el.value === "" || TAGS[el.value])) return; patch = { tag: el.value }; }
    else if (campo === "precio") {
      const v = Number(el.value);
      if (!Number.isFinite(v) || v < 0 || v > 9999) { toast("Precio inválido (0 a 9999)"); el.value = (p.cents / 100).toFixed(2); return; }
      const precio = Math.round(v * 100) / 100;
      if (toCents(precio) === p.cents) { el.value = precio.toFixed(2); return; }
      if (precio === 0 && !confirm(`¿Poner ${p.nombre} a S/ 0.00?`)) { el.value = (p.cents / 100).toFixed(2); return; }
      patch = { precio };
    } else return;

    if (guardandoProd.has(id)) { toast("Espera, guardando…"); renderProductos(); return; }
    guardandoProd.add(id);
    el.disabled = true;
    try {
      const r = await A.actualizarProducto(id, patch);
      const np = U.cleanProduct({ ...p, ...(r || patch), desc: p.desc });
      if (np) productos[productos.indexOf(p)] = np;
      toast(campo === "disponible" ? (patch.disponible ? `✅ ${p.nombre} disponible` : `⛔ ${p.nombre} agotado`) : "Guardado");
    } catch (err) {
      manejarError(err);
    } finally {
      guardandoProd.delete(id);
      el.disabled = false;
      if (document.activeElement === el) el.blur();
      renderProductos();
    }
  });

  /* =================== AJUSTES =================== */
  function renderAjustes() {
    if (!ajustes || $("#settingsForm").contains(document.activeElement)) return;
    $("#setAbierta").checked = ajustes.tienda_abierta;
    $("#setDelivery").value = Number(ajustes.costo_delivery).toFixed(2);
    $("#setMensaje").value = ajustes.mensaje;
  }

  $("#settingsForm").addEventListener("submit", async e => {
    e.preventDefault();
    const costo = Number($("#setDelivery").value);
    if (!Number.isFinite(costo) || costo < 0 || costo > 100) { toast("Costo de delivery inválido (0 a 100)"); $("#setDelivery").focus(); return; }
    const patch = {
      tienda_abierta: $("#setAbierta").checked,
      costo_delivery: Math.round(costo * 100) / 100,
      mensaje: $("#setMensaje").value.trim().slice(0, 200)
    };
    const btn = $("#saveSettings");
    btn.disabled = true;
    try {
      await A.actualizarAjustes(patch);
      ajustes = { ...ajustes, ...patch };
      if (document.activeElement) document.activeElement.blur();
      renderAjustes();
      toast("✅ Ajustes guardados");
    } catch (err) { manejarError(err); }
    finally { btn.disabled = false; }
  });

  /* =================== INICIO =================== */
  if (Store.modo === "demo" || A.hasSession()) entrar();
  else mostrarLogin();
})();
