/* ===== Seguimiento del pedido (multi-negocio) ===== */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const { esc, money, toCents, ESTADOS, FLUJO, FINALES, fmtHora, fmtFecha, wspLink, CODIGO_RE, toast } = U;
  const POLL_MS = 20000;
  const POSICION = { recibido: 4, confirmado: 18, preparando: 34, listo: 60, en_camino: 60, entregado: 96 };

  let codigo = "";
  let timer = null;
  let fallos = 0;
  let ultimo = null;         // último pedido recibido
  let pollsSinCambio = 0;

  $("#footCredit").textContent = APP_CONFIG.credito || APP_CONFIG.plataforma || "";
  const limpiarCodigo = s => String(s || "").replace(/[^0-9a-f]/gi, "").toUpperCase().slice(0, 10);

  function misPedidos() {
    try {
      const a = JSON.parse(localStorage.getItem("cd_mis_pedidos_v1"));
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
  $("#myOrders").addEventListener("click", e => { const b = e.target.closest("[data-code]"); if (b) buscar(b.dataset.code); });
  $("#trackForm").addEventListener("submit", e => {
    e.preventDefault();
    const c = limpiarCodigo($("#codeInput").value);
    if (!CODIGO_RE.test(c)) { toast("El código tiene 10 caracteres (0-9 y A-F)", 2600, "warning"); $("#codeInput").focus(); return; }
    buscar(c);
  });

  function buscar(c) {
    codigo = c; ultimo = null; fallos = 0; pollsSinCambio = 0;
    $("#codeInput").value = c;
    try { history.replaceState(null, "", `?c=${encodeURIComponent(c)}`); } catch {}
    consultar(true);
  }
  const programar = ms => { clearTimeout(timer); timer = setTimeout(() => consultar(false), ms); };

  async function consultar(primera) {
    clearTimeout(timer);
    if (!codigo || (document.hidden && !primera)) return;   // se reanuda al volver a la pestaña
    if (primera) { $("#trackMsg").hidden = false; $("#trackMsg").textContent = "Buscando tu pedido…"; }
    let p;
    try {
      // Con "desde", si nada cambió el servidor responde unos pocos bytes
      p = await Store.verPedido(codigo, ultimo?.actualizado || null);
      fallos = 0;
    } catch {
      fallos++;
      if (primera) $("#trackMsg").textContent = "No pudimos conectar. Reintentando…";
      programar(Math.min(POLL_MS * 2 ** fallos, 180000));
      return;
    }
    if (p && p.sin_cambios && ultimo) {
      pollsSinCambio++;
      $("#tUpdated").textContent = `Revisado ${fmtHora(new Date().toISOString())} · se actualiza solo`;
      // Si pasa mucho tiempo sin cambios, consulta con menos frecuencia
      programar(pollsSinCambio > 30 ? POLL_MS * 3 : POLL_MS);
      return;
    }
    if (!p || typeof p !== "object" || p.sin_cambios) {
      $("#trackCard").hidden = true;
      $("#trackMsg").hidden = false;
      $("#trackMsg").textContent = "No encontramos un pedido con ese código. Revísalo e intenta de nuevo.";
      return;
    }
    pollsSinCambio = 0;
    $("#trackMsg").hidden = true;
    pintar(p);
    ultimo = p;
    if (!FINALES.has(p.estado)) programar(POLL_MS);
  }

  function pintarNegocio(n) {
    if (!n) return;
    U.aplicarTema(n.color1, n.color2);
    const logo = Store.mediaUrl(n.logo);
    $("#brand").innerHTML = logo ? `<img src="${esc(logo)}" alt="${esc(n.nombre)}" class="brand-logo">`
      : `<span class="brand-text">${esc(n.nombre || "")}</span>`;
    if (U.SLUG_RE.test(n.slug)) {
      const href = `./?n=${encodeURIComponent(n.slug)}`;
      $("#brand").href = href; $("#backLink").href = href;
    }
    document.title = `Seguimiento · ${n.nombre || "Pedido"}`;
  }

  function pintar(p) {
    const tipo = p.tipo === "recojo" ? "recojo" : "delivery";
    const estado = ESTADOS[p.estado] ? p.estado : "recibido";
    const info = ESTADOS[estado];
    const card = $("#trackCard");
    card.hidden = false;
    card.dataset.estado = estado;
    if (!ultimo || ultimo.negocio?.slug !== p.negocio?.slug) pintarNegocio(p.negocio);

    if (ultimo && ultimo.estado !== estado) {
      toast(info.label, 3500, info.icon);
      if (navigator.vibrate) { try { navigator.vibrate(200); } catch {} }
    }

    $("#tCode").textContent = `#${p.codigo || codigo}`;
    $("#tEstado").textContent = estado === "entregado" && tipo === "recojo" ? "Pedido recogido" : info.label;
    $("#tIcon").innerHTML = ICON(info.icon);
    $("#tSub").textContent = `${p.nombre ? `Hola ${p.nombre} · ` : ""}${tipo === "delivery" ? "Delivery" : "Recojo en local"} · ${fmtFecha(p.creado)}`;

    const road = $("#road");
    road.hidden = tipo !== "delivery" || estado === "cancelado";
    road.dataset.estado = estado;
    road.style.setProperty("--pos", `${POSICION[estado] ?? 4}%`);

    const rn = String(p.repartidor_nombre || "").trim();
    const rt = String(p.repartidor_telefono || "").replace(/\D/g, "");
    $("#rider").hidden = !(tipo === "delivery" && rn && (estado === "en_camino" || estado === "entregado"));
    $("#riderName").textContent = rn;
    const call = $("#riderCall");
    call.hidden = !/^9\d{8}$/.test(rt) || estado !== "en_camino";
    if (!call.hidden) call.href = `tel:+51${rt}`;

    const historial = Array.isArray(p.historial) ? p.historial : [];
    const horaDe = e => { const h = historial.filter(x => x?.estado === e).pop(); return h ? fmtHora(h.at) : ""; };
    const pasos = FLUJO[tipo];
    let idx = pasos.indexOf(estado);
    if (estado === "cancelado") {
      const alc = historial.map(h => pasos.indexOf(h?.estado)).filter(i => i >= 0);
      idx = alc.length ? Math.max(...alc) : 0;
    }
    const items = pasos.map((e, i) => {
      const done = i <= idx;
      const actual = i === idx && !FINALES.has(estado);
      const lbl = e === "entregado" && tipo === "recojo" ? "Recogido" : ESTADOS[e].label;
      return `<li class="${done ? "done" : ""} ${actual ? "current" : ""}">
        <span class="dot">${ICON(ESTADOS[e].icon)}</span>
        <span class="lbl">${esc(lbl)}</span><span class="time">${done ? esc(horaDe(e)) : ""}</span></li>`;
    });
    if (estado === "cancelado")
      items.push(`<li class="done cancel"><span class="dot">${ICON("x-circle")}</span><span class="lbl">Pedido cancelado</span><span class="time">${esc(horaDe("cancelado"))}</span></li>`);
    $("#timeline").innerHTML = items.join("");

    const lineas = (Array.isArray(p.items) ? p.items : []).map(it => {
      const det = [...(Array.isArray(it.opciones) ? it.opciones.filter(o => typeof o === "string") : []),
                   ...(typeof it.nota === "string" && it.nota ? [`Nota: ${it.nota}`] : [])];
      return `<div class="ti"><span>${esc(it.qty)} × ${esc(it.nombre)}${det.length ? `<small class="it-det">${esc(det.join(" · "))}</small>` : ""}</span><span>${money(toCents(it.precio) * Number(it.qty || 0))}</span></div>`;
    }).join("");
    $("#tItems").innerHTML = `${lineas}
      <div class="ti sub"><span>Subtotal</span><span>${money(toCents(p.subtotal))}</span></div>
      ${tipo === "delivery" ? `<div class="ti sub"><span>Delivery</span><span>${money(toCents(p.costo_delivery))}</span></div>` : ""}
      <div class="ti total"><span>Total${p.pago ? ` · ${esc(p.pago)}` : ""}</span><b>${money(toCents(p.total))}</b></div>`;

    const wsp = p.negocio?.whatsapp;
    $("#tWsp").hidden = !wsp;
    if (wsp) $("#tWsp").href = wspLink(`Hola, consulto por mi pedido #${p.codigo || codigo}`, wsp);
    $("#tUpdated").textContent = FINALES.has(estado) ? "" : `Actualizado ${fmtHora(new Date().toISOString())} · se actualiza solo`;
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && codigo && !FINALES.has(ultimo?.estado)) consultar(false);
  });

  pintarMisPedidos();
  if (!Store.configurado) { $("#trackMsg").hidden = false; $("#trackMsg").textContent = "Servidor sin configurar."; return; }
  const inicial = limpiarCodigo(new URLSearchParams(location.search).get("c"));
  if (CODIGO_RE.test(inicial)) buscar(inicial);
  else if (misPedidos()[0]) buscar(misPedidos()[0].codigo);
})();
