/* ===== Panel de plataforma (solo el dueño del software) ===== */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const { esc, fmtFecha, mensajeError, toast, SLUG_RE } = U;
  const A = Store.admin;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const DIA = 864e5;
  let negocios = [];
  const ocupados = new Set();

  $("#loginPlat").textContent = APP_CONFIG.plataforma || "";
  $("#platNombre").textContent = APP_CONFIG.plataforma || "Plataforma";

  const urlCarta = slug => new URL(`./?n=${encodeURIComponent(slug)}`, location.href).href;

  function mostrarLogin(msg = "") {
    $("#appView").hidden = true;
    $("#loginView").hidden = false;
    $("#loginMsg").textContent = msg;
    $("#loginPass").value = "";
  }

  async function entrar() {
    let ok = false;
    try { ok = await A.esPlataforma(); }
    catch (e) {
      if (e.code === "RED") { mostrarLogin("Sin conexión con el servidor."); return; }
      await A.logout(); mostrarLogin(mensajeError(e)); return;
    }
    if (!ok) { location.href = "admin.html"; return; }
    $("#loginView").hidden = true;
    $("#appView").hidden = false;
    await cargar();
  }

  async function cargar() {
    try {
      negocios = await A.plataformaNegocios();
      render();
      $("#syncInfo").textContent = `Actualizado ${U.fmtHora(new Date().toISOString())}`;
    } catch (e) { manejarError(e); }
  }

  function manejarError(e) {
    if (e?.code === "SESION") { A.logout(); mostrarLogin("Tu sesión expiró. Vuelve a ingresar."); return; }
    toast(mensajeError(e), 3800, "warning");
  }

  const diasPara = vence => vence ? Math.ceil((Date.parse(`${vence}T23:59:59`) - Date.now()) / DIA) : null;

  function render() {
    const q = U.normalize($("#buscar").value.trim());
    const lista = negocios.filter(n => !q || U.normalize(`${n.nombre} ${n.slug} ${(n.miembros || []).map(m => m.email).join(" ")}`).includes(q));
    $("#kTotal").textContent = negocios.length;
    $("#kActivos").textContent = negocios.filter(n => n.activo).length;
    $("#kVencen").textContent = negocios.filter(n => { const d = diasPara(n.vence); return n.activo && d !== null && d <= 7; }).length;
    $("#kPedidos").textContent = negocios.reduce((s, n) => s + (Number(n.pedidos_30d) || 0), 0);
    $("#vacio").hidden = lista.length > 0;
    $("#lista").innerHTML = lista.map(n => {
      const d = diasPara(n.vence);
      const vencido = d !== null && d < 0;
      const estado = !n.activo ? `<span class="pill red">Suspendido</span>`
        : vencido ? `<span class="pill red">Vencido</span>`
        : d !== null && d <= 7 ? `<span class="pill">Vence en ${d} día${d === 1 ? "" : "s"}</span>`
        : `<span class="pill ok">Activo</span>`;
      const ocu = ocupados.has(n.id) ? "disabled" : "";
      const miembros = (n.miembros || []).map(m => `<li class="icon-line">${ICON("user")} ${esc(m.email)} <span class="muted small">${m.rol === "owner" ? "dueño" : "personal"}</span></li>`).join("");
      return `
      <article class="biz" data-id="${esc(n.id)}">
        <header class="order-head">
          <div><b>${esc(n.nombre)}</b> <a class="muted small" href="${esc(urlCarta(n.slug))}" target="_blank" rel="noopener">/${esc(n.slug)} ${ICON("external")}</a></div>
          ${estado}
        </header>
        <div class="order-meta">
          <span class="icon-line">${ICON("grid")} ${Number(n.productos) || 0} platos</span>
          <span class="icon-line">${ICON("receipt")} ${Number(n.pedidos_30d) || 0} pedidos (30 d)</span>
          <span class="icon-line">${ICON("calendar")} Alta ${esc(fmtFecha(n.creado))}</span>
        </div>
        <ul class="biz-members">${miembros || `<li class="muted small">Sin usuarios</li>`}</ul>
        <div class="biz-actions">
          <label class="lbl-inline">Vence <input class="field field-sm" type="date" data-vence value="${esc(n.vence || "")}"></label>
          <button class="btn btn-ghost btn-sm" type="button" data-accion="vence" ${ocu}>${ICON("check")} Guardar fecha</button>
          <button class="btn ${n.activo ? "btn-danger" : "btn-primary"} btn-sm" type="button" data-accion="activo" ${ocu}>${ICON("power")} ${n.activo ? "Suspender" : "Activar"}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-accion="miembro" ${ocu}>${ICON("users")} Agregar usuario</button>
          <a class="btn btn-ghost btn-sm" href="admin.html?negocio=${encodeURIComponent(n.id)}">${ICON("sliders")} Administrar</a>
        </div>
      </article>`;
    }).join("");
  }

  async function accion(id, fn, okMsg) {
    if (ocupados.has(id)) return;
    ocupados.add(id); render();
    try { await fn(); toast(okMsg, 2200, "check-circle"); await cargar(); }
    catch (e) { manejarError(e); }
    finally { ocupados.delete(id); render(); }
  }

  $("#lista").addEventListener("click", e => {
    const b = e.target.closest("[data-accion]"); if (!b || b.disabled) return;
    const card = b.closest("[data-id]");
    const n = negocios.find(x => x.id === card?.dataset.id); if (!n) return;
    const tipo = b.dataset.accion;
    if (tipo === "activo") {
      if (n.activo && !confirm(`¿Suspender "${n.nombre}"? Su carta dejará de mostrarse y no recibirá pedidos.`)) return;
      accion(n.id, () => A.estadoNegocio(n.id, !n.activo, n.vence), n.activo ? "Negocio suspendido" : "Negocio activado");
    } else if (tipo === "vence") {
      const v = card.querySelector("[data-vence]").value;
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { toast("Fecha inválida", 2400, "warning"); return; }
      accion(n.id, () => A.estadoNegocio(n.id, n.activo, v || null), v ? "Fecha de vencimiento guardada" : "Sin fecha de vencimiento");
    } else if (tipo === "miembro") {
      const email = (prompt(`Correo del usuario para "${n.nombre}" (debe existir en Supabase → Authentication):`) || "").trim();
      if (!email) return;
      if (!EMAIL_RE.test(email) || email.length > 120) { toast("Correo inválido", 2400, "warning"); return; }
      const rol = confirm("¿Es dueño? Aceptar = dueño · Cancelar = personal") ? "owner" : "staff";
      accion(n.id, () => A.asignarMiembro(n.id, email, rol), "Usuario agregado");
    }
  });

  $("#buscar").addEventListener("input", render);

  /* ---------- Alta de negocio ---------- */
  const slugDe = t => U.normalize(t).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  let slugTocado = false;
  $("#nNombre").addEventListener("input", () => { if (!slugTocado) { $("#nSlug").value = slugDe($("#nNombre").value); previa(); } });
  $("#nSlug").addEventListener("input", () => { slugTocado = true; previa(); });
  function previa() {
    const s = $("#nSlug").value.trim();
    $("#nPreview").textContent = s ? (SLUG_RE.test(s) ? `Enlace: ${urlCarta(s)}` : "Solo minúsculas, números y guiones (3 a 40 caracteres).") : "";
  }

  let creando = false;
  $("#nuevoForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (creando) return;
    const nombre = $("#nNombre").value.replace(/\s+/g, " ").trim();
    const slug = $("#nSlug").value.trim().toLowerCase();
    const email = $("#nEmail").value.trim();
    if (nombre.length < 2 || nombre.length > 60) { toast("Nombre: 2 a 60 caracteres", 2400, "warning"); $("#nNombre").focus(); return; }
    if (!SLUG_RE.test(slug)) { toast(mensajeError("SLUG_INVALIDO"), 3000, "warning"); $("#nSlug").focus(); return; }
    if (!EMAIL_RE.test(email)) { toast("Correo inválido", 2400, "warning"); $("#nEmail").focus(); return; }
    creando = true; $("#nCrear").disabled = true;
    try {
      await A.crearNegocio(slug, nombre, email);
      toast("Negocio creado", 2400, "check-circle");
      $("#nuevoForm").reset(); slugTocado = false; previa();
      await cargar();
    } catch (err) { manejarError(err); }
    finally { creando = false; $("#nCrear").disabled = false; }
  });

  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#loginEmail").value.trim(), pass = $("#loginPass").value;
    if (!EMAIL_RE.test(email) || !pass) { $("#loginMsg").textContent = "Escribe tu correo y contraseña."; return; }
    const btn = $("#loginBtn"); btn.disabled = true; btn.textContent = "Ingresando…";
    try { await A.login(email, pass); $("#loginPass").value = ""; await entrar(); }
    catch (err) { $("#loginMsg").textContent = err.code === "RED" ? "Sin conexión. Intenta de nuevo." : "Correo o contraseña incorrectos."; }
    finally { btn.disabled = false; btn.textContent = "Ingresar"; }
  });
  $("#logoutBtn").addEventListener("click", async () => { await A.logout(); mostrarLogin("Sesión cerrada."); });

  if (!Store.configurado) mostrarLogin("Servidor sin configurar (js/config.js).");
  else if (A.hasSession()) entrar();
  else mostrarLogin();
})();
