/* =========================================================
   Capa de datos (Supabase REST, sin librerías externas)
   Diseñada para gastar lo mínimo del plan gratis:
   - la carta se guarda en caché y solo se re-descarga si cambia
   - el admin pide solo los pedidos que cambiaron
   ========================================================= */
(() => {
  "use strict";
  const CFG = window.APP_CONFIG || {};
  const URL_BASE = String(CFG.supabaseUrl || "").trim().replace(/\/+$/, "");
  const KEY = String(CFG.supabaseAnonKey || "").trim();
  const CONFIGURADO = !!KEY && (/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(URL_BASE) ||
                                /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[a-z0-9_-]+)?$/i.test(URL_BASE));
  const TIMEOUT_MS = 15000;
  const SESSION_KEY = "cd_session_v2";
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  class AppError extends Error {
    constructor(code, extra) { super(code); this.code = code; this.extra = extra; }
  }

  async function http(url, { method = "GET", body, raw, token, headers = {} } = {}) {
    if (!CONFIGURADO) throw new AppError("SIN_CONFIGURAR");
    const h = { apikey: KEY, ...headers };
    if (!raw) h.Accept = "application/json";
    if (body !== undefined && !raw) h["Content-Type"] = "application/json";
    if (token) h.Authorization = `Bearer ${token}`;
    else if (KEY.startsWith("eyJ")) h.Authorization = `Bearer ${KEY}`;  // clave anon antigua (JWT)

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(url, {
        method, headers: h, signal: ctrl.signal, cache: "no-store",
        body: raw ? raw : body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new AppError("RED");
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { data = null; } }
    if (!res.ok) {
      const code = String(data?.code || "");
      if (res.status === 401 && token && code !== "42501") throw new AppError("SESION");
      if (code === "42501" || res.status === 401 || res.status === 403) throw new AppError("PERMISO");
      if (code === "23503") throw new AppError("FOREIGN_KEY");
      if (code === "23505") throw new AppError("DUPLICADO");
      if (code === "23514") throw new AppError("DATOS_INVALIDOS");
      const msg = data?.message || data?.msg || data?.error_description || data?.error || `HTTP_${res.status}`;
      throw new AppError(String(msg));
    }
    return data;
  }
  const rpc = (fn, args, token) => http(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: "POST", body: args || {}, token });

  /* ---------- Sesión (solo personal del negocio: los clientes NO inician sesión) ---------- */
  const Auth = (() => {
    let session = null, refreshing = null;
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { session = null; }
    if (!session || typeof session.access_token !== "string") session = null;
    const save = s => {
      session = s;
      try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch {}
    };
    const fromResponse = d => {
      if (!d?.access_token || !d?.refresh_token) throw new AppError("SESION");
      const exp = Number(d.expires_at) || Math.floor(Date.now() / 1000) + (Number(d.expires_in) || 3600);
      return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: exp,
               user: { id: d.user?.id || "", email: d.user?.email || "" } };
    };
    async function login(email, password) {
      let d;
      try { d = await http(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", body: { email, password } }); }
      catch (e) { if (e.code === "RED") throw e; throw new AppError("CREDENCIALES"); }
      save(fromResponse(d));
      return session.user;
    }
    function refresh() {
      if (!session) return Promise.reject(new AppError("SESION"));
      if (!refreshing) {
        refreshing = http(`${URL_BASE}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST", body: { refresh_token: session.refresh_token }
        }).then(d => { save(fromResponse(d)); return session.access_token; })
          .catch(e => { if (e.code !== "RED") save(null); throw e.code === "RED" ? e : new AppError("SESION"); })
          .finally(() => { refreshing = null; });
      }
      return refreshing;
    }
    async function token() {
      if (!session) throw new AppError("SESION");
      if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
      return refresh();
    }
    async function logout() {
      const t = session?.access_token;
      save(null);
      if (t) { try { await http(`${URL_BASE}/auth/v1/logout`, { method: "POST", token: t }); } catch {} }
    }
    return { login, logout, token, refresh, user: () => session?.user || null, hasSession: () => !!session };
  })();

  /** Petición autenticada: si el token fue rechazado (401) lo refresca y reintenta UNA vez. */
  async function ah(url, opts = {}) {
    try { return await http(url, { ...opts, token: await Auth.token() }); }
    catch (e) {
      if (e.code !== "SESION" || !Auth.hasSession()) throw e;
      return http(url, { ...opts, token: await Auth.refresh() });
    }
  }
  const arpc = (fn, args) => ah(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: "POST", body: args || {} });

  const idOk = id => UUID_RE.test(String(id)) || /^\d{1,15}$/.test(String(id));
  const filtroId = id => { if (!idOk(id)) throw new AppError("ID_INVALIDO"); return `id=eq.${encodeURIComponent(id)}`; };
  const filtroNeg = id => { if (!UUID_RE.test(String(id))) throw new AppError("ID_INVALIDO"); return `negocio_id=eq.${id}`; };
  const REP = { Prefer: "return=representation" };

  async function uno(promesa) {
    const rows = await promesa;
    if (!Array.isArray(rows) || rows.length !== 1) throw new AppError("PERMISO");   // RLS bloqueó la fila
    return rows[0];
  }
  const T = t => `${URL_BASE}/rest/v1/${t}`;

  /* ---------- Caché de la carta ---------- */
  const cacheKey = slug => `cd_carta_v2_${slug}`;
  const leerCache = slug => {
    try {
      const c = JSON.parse(localStorage.getItem(cacheKey(slug)));
      return c && typeof c.version === "string" && c.data ? c : null;
    } catch { return null; }
  };
  const guardarCache = (slug, data) => {
    try { localStorage.setItem(cacheKey(slug), JSON.stringify({ version: data.version, data })); } catch {}
  };

  const Store = {
    configurado: CONFIGURADO,
    AppError,

    /** URL pública de una imagen (local img/... o del bucket "media"). */
    mediaUrl(path) {
      const p = U.safePath(path);
      if (!p) return "";
      return p.startsWith("img/") ? p : `${URL_BASE}/storage/v1/object/public/media/${p}`;
    },

    /** Carta guardada en este dispositivo (pintado instantáneo, 0 consumo). */
    cartaCache: slug => leerCache(slug)?.data || null,

    /**
     * Carta del negocio. Primero consulta solo la versión (pocos bytes);
     * descarga todo únicamente si cambió.  Devuelve null si no existe.
     */
    async carta(slug, { forzar = false } = {}) {
      if (!U.SLUG_RE.test(slug)) return null;
      const c = leerCache(slug);
      if (c && !forzar) {
        const v = await rpc("carta_version", { p_slug: slug });
        if (v === null) { try { localStorage.removeItem(cacheKey(slug)); } catch {} return null; }
        if (v === "suspendido") return { suspendido: true, nombre: c.data?.negocio?.nombre || "" };
        if (v === c.version) return c.data;
      }
      const data = await rpc("carta_publica", { p_slug: slug });
      if (data && !data.suspendido && typeof data.version === "string") guardarCache(slug, data);
      return data;
    },

    crearPedido: (slug, items, d) => rpc("crear_pedido", {
      p_slug: slug, p_items: items, p_tipo: d.tipo, p_nombre: d.nombre, p_telefono: d.telefono,
      p_direccion: d.direccion, p_nota: d.nota, p_pago: d.pago
    }),

    /** Con "desde" (ISO) el servidor responde {sin_cambios:true} si nada cambió. */
    verPedido: (codigo, desde) => rpc("ver_pedido", desde ? { p_codigo: codigo, p_desde: desde } : { p_codigo: codigo }),

    /* =================== PANEL =================== */
    admin: {
      login: (e, p) => Auth.login(e, p),
      logout: () => Auth.logout(),
      user: () => Auth.user(),
      hasSession: () => Auth.hasSession(),
      esPlataforma: async () => (await arpc("es_plataforma")) === true,
      misNegocios: async () => { const r = await arpc("mis_negocios"); return Array.isArray(r) ? r : []; },

      negocio: id => uno(ah(`${T("negocios")}?select=*&${filtroId(id)}`)),
      actualizarNegocio: (id, patch) => uno(ah(`${T("negocios")}?${filtroId(id)}`, { method: "PATCH", body: patch, headers: REP })),

      categorias: negId => ah(`${T("categorias")}?select=*&${filtroNeg(negId)}&order=orden.asc,id.asc`),
      crearCategoria: (negId, c) => uno(ah(T("categorias"), { method: "POST", body: { ...c, negocio_id: negId }, headers: REP })),
      actualizarCategoria: (id, patch) => uno(ah(`${T("categorias")}?${filtroId(id)}`, { method: "PATCH", body: patch, headers: REP })),
      borrarCategoria: id => uno(ah(`${T("categorias")}?${filtroId(id)}`, { method: "DELETE", headers: REP })),

      productos: negId => ah(`${T("productos")}?select=*&${filtroNeg(negId)}&order=orden.asc,id.asc`),
      crearProducto: (negId, p) => uno(ah(T("productos"), { method: "POST", body: { ...p, negocio_id: negId }, headers: REP })),
      actualizarProducto: (id, patch) => uno(ah(`${T("productos")}?${filtroId(id)}`, { method: "PATCH", body: patch, headers: REP })),
      borrarProducto: id => uno(ah(`${T("productos")}?${filtroId(id)}`, { method: "DELETE", headers: REP })),

      pedidos: (negId, desdeISO) =>
        ah(`${T("pedidos")}?select=*&${filtroNeg(negId)}&creado=gte.${encodeURIComponent(desdeISO)}&order=creado.desc&limit=300`),
      /** Solo los pedidos nuevos o modificados después de "desde" (ahorra transferencia). */
      pedidosCambios: (negId, desdeISO) =>
        ah(`${T("pedidos")}?select=*&${filtroNeg(negId)}&actualizado=gt.${encodeURIComponent(desdeISO)}&order=actualizado.asc&limit=100`),
      bloqueados: negId => ah(`${T("bloqueados")}?select=telefono,creado&${filtroNeg(negId)}&order=creado.desc&limit=500`),
      bloquear: (negId, tel) => {
        if (!/^9\d{8}$/.test(String(tel))) throw new AppError("TELEFONO_INVALIDO");
        return ah(T("bloqueados"), { method: "POST", body: { negocio_id: negId, telefono: String(tel) },
                                     headers: { Prefer: "return=minimal,resolution=ignore-duplicates" } });
      },
      desbloquear: (negId, tel) => {
        if (!/^9\d{8}$/.test(String(tel))) throw new AppError("TELEFONO_INVALIDO");
        return ah(`${T("bloqueados")}?${filtroNeg(negId)}&telefono=eq.${tel}`, { method: "DELETE" });
      },
      actualizarPedido: (id, patch) => uno(ah(`${T("pedidos")}?${filtroId(id)}`, { method: "PATCH", body: patch, headers: REP })),

      /** Sube una imagen ya comprimida a media/<negocio>/<nombre>.webp con caché de 1 año. */
      async subirImagen(negId, blob, prefijo) {
        const EXT = { "image/webp": "webp", "image/jpeg": "jpg" };
        if (!UUID_RE.test(negId) || !(blob instanceof Blob) || !EXT[blob.type] || blob.size > 300 * 1024) throw new AppError("IMAGEN");
        const rnd = [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, "0")).join("");
        const pref = String(prefijo || "img").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 12) || "img";
        const path = `${negId}/${pref}-${Date.now().toString(36)}-${rnd}.${EXT[blob.type]}`;
        await ah(`${URL_BASE}/storage/v1/object/media/${path}`, {
          method: "POST", raw: blob,
          headers: { "Content-Type": blob.type, "cache-control": "31536000", "x-upsert": "false" }
        });
        return path;
      },
      async borrarImagen(path) {
        const p = U.safePath(path);
        if (!p || p.startsWith("img/")) return;
        try { await ah(`${URL_BASE}/storage/v1/object/media/${p}`, { method: "DELETE" }); } catch {}
      },

      /* ---- Solo dueño de la plataforma ---- */
      plataformaNegocios: async () => { const r = await arpc("plataforma_negocios"); return Array.isArray(r) ? r : []; },
      crearNegocio: (slug, nombre, email) => arpc("crear_negocio", { p_slug: slug, p_nombre: nombre, p_email: email }),
      estadoNegocio: (id, activo, vence) => arpc("estado_negocio", { p_id: id, p_activo: activo, p_vence: vence || null }),
      asignarMiembro: (negId, email, rol) => arpc("asignar_miembro", { p_negocio: negId, p_email: email, p_rol: rol })
    }
  };

  window.Store = Object.freeze(Store);
})();
