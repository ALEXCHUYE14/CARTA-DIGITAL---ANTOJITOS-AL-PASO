/* ===== Antojitos al Paso · Seguimiento del pedido ===== */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const { esc, money, toCents, ESTADOS, FLUJO, FINALES, fmtHora, fmtFecha, wspLink, CODIGO_RE, toast } = U;
  const POLL_MS = 15000;
  const POSICION = { recibido: 4, confirmado: 18, preparando: 34, listo: 60, en_camino: 60, entregado: 96 };

  let codigo = "";
  let timer = null;
  let fallos = 0;
  let ultimoEstado = "";

  const limpiarCodigo = s => String(s || "").replace(/[^0-9a-f]/gi, "").toUpperCase().slice(0, 10);

  function misPedidos() {
    try {
      const a = JSON.parse(localStorage.getItem("antojitos_mis_pedidos_v1"));
      return Array.isArray(a) ? a.filter(x => CODIGO_RE.test(x?.codigo)).slice(0, 5) : [];
    } catch { return []; }
  }
  function pintarMisPedidos() {
    const a = misPedidos();
    $("#myOrders").innerHTML = a.length
      ? `<span class="muted small">Tus pedidos recientes:</span> ` +
        a.map(x => `<button type="button" class="chip" data-code="${esc(x.codigo)}">${esc(x.codigo)}</button>`).join("")
      : "";
  }
  $("#myOrders").addEventListener("click", e => {
    const b = e.target.closest("[data-code]");
    if (b) buscar(b.dataset.code);
  });

  $("#trackForm").addEventListener("submit", e => {
    e.preventDefault();
    const c = limpiarCodigo($("#codeInput").value);
    if (!CODIGO_RE.test(c)) { toast("El código tiene 10 caracteres (0-9 y A-F)"); $("#codeInput").focus(); return; }
    buscar(c);
  });

  function buscar(c) {
    codigo = c;
    $("#codeInput").value = c;
    ultimoEstado = "";
    fallos = 0;
    try { history.replaceState(null, "", `?c=${encodeURIComponent(c)}`); } catch {}
    consultar(true);
  }

  function programar(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => consultar(false), ms);
  }

  async function consultar(primera) {
    clearTimeout(timer);
    if (!codigo) return;
    if (document.hidden && !primera) return;  // se reanuda al volver a la pestaña
    if (primera) { $("#trackMsg").hidden = false; $("#trackMsg").textContent = "Buscando tu pedido…"; }
    let p;
    try {
      p = await Store.verPedido(codigo);
      fallos = 0;
    } catch {
      fallos++;
      if (primera) { $("#trackMsg").textContent = "📶 No pudimos conectar. Reintentando…"; }
      programar(Math.min(POLL_MS * 2 ** fallos, 120000));
      return;
    }
    if (!p || typeof p !== "object") {
      $("#trackCard").hidden = true;
      $("#trackMsg").hidden = false;
      $("#trackMsg").textContent = "No encontramos un pedido con ese código. Revísalo e intenta de nuevo.";
      return;
    }
    $("#trackMsg").hidden = true;
    pintar(p);
    if (!FINALES.has(p.estado)) programar(POLL_MS);
  }

  function pintar(p) {
    const tipo = p.tipo === "recojo" ? "recojo" : "delivery";
    const estado = ESTADOS[p.estado] ? p.estado : "recibido";
    const info = ESTADOS[estado];
    const card = $("#trackCard");
    card.hidden = false;
    card.dataset.estado = estado;

    if (ultimoEstado && ultimoEstado !== estado) {
      toast(`${info.icon} ${info.label}`, 3500);
      if (navigator.vibrate) { try { navigator.vibrate(200); } catch {} }
    }
    ultimoEstado = estado;

    $("#tCode").textContent = `#${p.codigo || codigo}`;
    $("#tEstado").textContent = estado === "entregado" && tipo === "recojo" ? "Pedido recogido" : info.label;
    $("#tIcon").textContent = info.icon;
    const nombre = p.nombre ? `Hola ${p.nombre} · ` : "";
    $("#tSub").textContent = `${nombre}${tipo === "delivery" ? "🛵 Delivery" : "🏪 Recojo en local"} · ${fmtFecha(p.creado)}`;

    // Camino del repartidor
    const road = $("#road");
    road.hidden = tipo !== "delivery" || estado === "cancelado";
    road.dataset.estado = estado;
    road.style.setProperty("--pos", `${POSICION[estado] ?? 4}%`);

    // Repartidor
    const rider = $("#rider");
    const rn = String(p.repartidor_nombre || "").trim();
    const rt = String(p.repartidor_telefono || "").replace(/\D/g, "");
    rider.hidden = !(tipo === "delivery" && rn && (estado === "en_camino" || estado === "entregado"));
    $("#riderName").textContent = rn;
    const call = $("#riderCall");
    call.hidden = !/^9\d{8}$/.test(rt) || estado !== "en_camino";
    if (!call.hidden) call.href = `tel:+51${rt}`;

    // Línea de tiempo
    const historial = Array.isArray(p.historial) ? p.historial : [];
    const horaDe = e => { const h = historial.filter(x => x?.estado === e).pop(); return h ? fmtHora(h.at) : ""; };
    const pasos = FLUJO[tipo];
    let idx = pasos.indexOf(estado);
    if (estado === "cancelado") {
      const alcanzados = historial.map(h => pasos.indexOf(h?.estado)).filter(i => i >= 0);
      idx = alcanzados.length ? Math.max(...alcanzados) : 0;
    }
    const items = pasos.map((e, i) => {
      const done = i <= idx;
      const actual = i === idx && estado !== "cancelado" && !FINALES.has(estado);
      const lbl = e === "entregado" && tipo === "recojo" ? "Recogido" : ESTADOS[e].label;
      return `<li class="${done ? "done" : ""} ${actual ? "current" : ""}">
        <span class="dot">${done ? ESTADOS[e].icon : ""}</span>
        <span class="lbl">${esc(lbl)}</span><span class="time">${done ? esc(horaDe(e)) : ""}</span></li>`;
    });
    if (estado === "cancelado") {
      items.push(`<li class="done cancel"><span class="dot">❌</span><span class="lbl">Pedido cancelado</span><span class="time">${esc(horaDe("cancelado"))}</span></li>`);
    }
    $("#timeline").innerHTML = items.join("");

    // Detalle
    const lineas = (Array.isArray(p.items) ? p.items : []).map(it =>
      `<div class="ti"><span>${esc(it.qty)} × ${esc(it.nombre)}</span><span>${money(toCents(it.precio) * Number(it.qty || 0))}</span></div>`).join("");
    $("#tItems").innerHTML = `${lineas}
      <div class="ti sub"><span>Subtotal</span><span>${money(toCents(p.subtotal))}</span></div>
      ${tipo === "delivery" ? `<div class="ti sub"><span>🛵 Delivery</span><span>${money(toCents(p.costo_delivery))}</span></div>` : ""}
      <div class="ti total"><span>Total${p.pago ? ` · ${esc(p.pago)}` : ""}</span><b>${money(toCents(p.total))}</b></div>`;

    $("#tWsp").href = wspLink(`Hola 👋, consulto por mi pedido #${p.codigo || codigo}`);
    $("#tUpdated").textContent = FINALES.has(estado) ? "" : `Actualizado ${fmtHora(new Date().toISOString())} · se actualiza solo`;
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && codigo && !FINALES.has(ultimoEstado)) consultar(false);
  });

  // Modo demo: el admin actualiza en otra pestaña → se refleja al instante
  addEventListener("storage", e => {
    if (Store.demoKeys.includes(e.key) && codigo && !FINALES.has(ultimoEstado)) consultar(false);
  });

  /* ---------- Inicio ---------- */
  pintarMisPedidos();
  const inicial = limpiarCodigo(new URLSearchParams(location.search).get("c"));
  if (CODIGO_RE.test(inicial)) buscar(inicial);
  else if (misPedidos()[0]) buscar(misPedidos()[0].codigo);
})();
