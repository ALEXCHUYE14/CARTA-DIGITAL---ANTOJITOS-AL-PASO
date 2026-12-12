/* =========================================================
   Capa de datos: Supabase (producción) o modo DEMO (localStorage)
   La carta, el seguimiento y el admin usan SOLO esta interfaz.
   ========================================================= */
(() => {
  "use strict";
  const CFG = window.APP_CONFIG || {};
  const URL_BASE = String(CFG.supabaseUrl || "").trim().replace(/\/+$/, "");
  const KEY = String(CFG.supabaseAnonKey || "").trim();
  const MODO = /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(URL_BASE) && KEY ? "supabase" : "demo";
  const TIMEOUT_MS = 12000;

  class AppError extends Error {
    constructor(code, extra) { super(code); this.code = code; this.extra = extra; }
  }

  const defaultsAjustes = () => ({
    tienda_abierta: true,
    costo_delivery: Number(NEGOCIO.costoDeliveryDefault) || 0,
    mensaje: ""
  });
  const cleanAjustes = a => {
    const d = defaultsAjustes();
    const costo = Number(a?.costo_delivery);
    return {
      tienda_abierta: a?.tienda_abierta !== false,
      costo_delivery: Number.isFinite(costo) && costo >= 0 && costo <= 100 ? costo : d.costo_delivery,
      mensaje: String(a?.mensaje ?? "").slice(0, 200)
    };
  };
  const sortProds = arr => arr.filter(Boolean).sort((a, b) => a.orden - b.orden || a.id - b.id);

  /* =====================================================
     SUPABASE (REST, sin dependencias externas)
     ===================================================== */
  const SESSION_KEY = "ap_admin_session_v1";

  async function http(url, { method = "GET", body, token, headers = {} } = {}) {
    const h = { apikey: KEY, Accept: "application/json", ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (token) h.Authorization = `Bearer ${token}`;
    else if (KEY.startsWith("eyJ")) h.Authorization = `Bearer ${KEY}`; // anon key legacy (JWT)

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(url, {
        method, headers: h, signal: ctrl.signal, cache: "no-store",
        body: body === undefined ? undefined : JSON.stringify(body)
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
      if (res.status === 401) throw new AppError(token ? "SESION" : "PERMISO");
      if (res.status === 403) throw new AppError("PERMISO");
      const msg = data?.message || data?.msg || data?.error_description || data?.error || `HTTP_${res.status}`;
      throw new AppError(String(msg));
    }
    return data;
  }

  const Auth = (() => {
    let session = null;
    let refreshing = null;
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
      try {
        d = await http(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", body: { email, password } });
      } catch (e) {
        if (e.code === "RED") throw e;
        throw new AppError("CREDENCIALES");
      }
      save(fromResponse(d));
      return session.user;
    }
    async function refresh() {
      if (!session) return null;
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

  /** Petición autenticada; si el servidor rechaza el token (401), lo refresca y reintenta UNA vez. */
  async function authHttp(url, opts = {}) {
    try {
      return await http(url, { ...opts, token: await Auth.token() });
    } catch (e) {
      if (e.code !== "SESION" || !Auth.hasSession()) throw e;
      const t = await Auth.refresh();
      if (!t) throw new AppError("SESION");
      return http(url, { ...opts, token: t });
    }
  }

  const supa = {
    async catalogo() {
      const [prods, aj] = await Promise.all([
        http(`${URL_BASE}/rest/v1/productos?select=*&order=orden.asc,id.asc`),
        http(`${URL_BASE}/rest/v1/ajustes?select=*&id=eq.1`)
      ]);
      return { productos: sortProds((prods || []).map(U.cleanProduct)), ajustes: cleanAjustes(aj?.[0]) };
    },
    async crearPedido(items, datos) {
      return http(`${URL_BASE}/rest/v1/rpc/crear_pedido`, {
        method: "POST",
        body: { p_items: items, p_tipo: datos.tipo, p_nombre: datos.nombre, p_telefono: datos.telefono,
                p_direccion: datos.direccion, p_nota: datos.nota, p_pago: datos.pago }
      });
    },
    async verPedido(codigo) {
      return http(`${URL_BASE}/rest/v1/rpc/ver_pedido`, { method: "POST", body: { p_codigo: codigo } });
    },
    admin: {
      login: (e, p) => Auth.login(e, p),
      logout: () => Auth.logout(),
      user: () => Auth.user(),
      hasSession: () => Auth.hasSession(),
      async esAdmin() {
        const r = await authHttp(`${URL_BASE}/rest/v1/rpc/es_admin`, { method: "POST", body: {} });
        return r === true;
      },
      async pedidos(desdeISO) {
        const q = `select=*&order=creado.desc&limit=300&creado=gte.${encodeURIComponent(desdeISO)}`;
        return (await authHttp(`${URL_BASE}/rest/v1/pedidos?${q}`)) || [];
      },
      async actualizarPedido(id, patch) { return patchUno("pedidos", id, patch); },
      async actualizarProducto(id, patch) { return patchUno("productos", id, patch); },
      async actualizarAjustes(patch) { return patchUno("ajustes", 1, patch); }
    }
  };

  /** PATCH de una sola fila; si RLS la bloquea PostgREST devuelve [] → lo tratamos como error. */
  async function patchUno(tabla, id, patch) {
    if (!Number.isInteger(Number(id))) throw new AppError("ID_INVALIDO");
    const rows = await authHttp(`${URL_BASE}/rest/v1/${tabla}?id=eq.${Number(id)}`, {
      method: "PATCH", body: patch, headers: { Prefer: "return=representation" }
    });
    if (!Array.isArray(rows) || rows.length !== 1) throw new AppError("PERMISO");
    return rows[0];
  }

  /* =====================================================
     MODO DEMO (todo en este navegador)
     ===================================================== */
  const K = { prod: "ap_demo_productos_v1", aj: "ap_demo_ajustes_v1", ped: "ap_demo_pedidos_v1" };
  const read = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };
  const write = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch { throw new AppError("ALMACENAMIENTO"); }
  };
  const demoProductos = () => {
    const ov = read(K.prod, {});
    return sortProds(PRODUCTOS_BASE.map(p => U.cleanProduct({ ...p, ...(ov && typeof ov === "object" ? ov[p.id] : null) })));
  };
  const demoPedidos = () => { const a = read(K.ped, []); return Array.isArray(a) ? a : []; };
  const nuevoCodigo = () => {
    const b = new Uint8Array(5);
    crypto.getRandomValues(b);
    return [...b].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const demo = {
    async catalogo() {
      return { productos: demoProductos(), ajustes: cleanAjustes(read(K.aj, null)) };
    },
    async crearPedido(items, datos) {
      await sleep(350);
      const aj = cleanAjustes(read(K.aj, null));
      if (!aj.tienda_abierta) throw new AppError("TIENDA_CERRADA");
      const v = U.validarCliente(datos);
      if (!v.ok) throw new AppError("ITEMS_INVALIDOS");
      if (!Array.isArray(items) || items.length < 1 || items.length > 30) throw new AppError("ITEMS_INVALIDOS");
      const prods = new Map(demoProductos().map(p => [p.id, p]));
      const vistos = new Set();
      let sub = 0, unid = 0;
      const lineas = items.map(it => {
        const id = Number(it?.id), qty = Number(it?.qty);
        if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 50 || vistos.has(id)) throw new AppError("ITEMS_INVALIDOS");
        vistos.add(id);
        const p = prods.get(id);
        if (!p) throw new AppError("PRODUCTO_NO_EXISTE");
        if (!p.disponible) throw new AppError(`AGOTADO:${p.nombre}`);
        sub += p.cents * qty; unid += qty;
        return { id, nombre: p.nombre, emoji: p.emoji, precio: p.precio, qty };
      });
      if (unid > 100) throw new AppError("ITEMS_INVALIDOS");
      const pedidos = demoPedidos();
      const d = v.datos;
      const hace10 = Date.now() - 10 * 60 * 1000;
      if (pedidos.filter(p => p.telefono === d.telefono && Date.parse(p.creado) > hace10).length >= 3)
        throw new AppError("DEMASIADOS_PEDIDOS");
      const envio = d.tipo === "delivery" ? U.toCents(aj.costo_delivery) : 0;
      const ahora = new Date().toISOString();
      let codigo; do { codigo = nuevoCodigo(); } while (pedidos.some(p => p.codigo === codigo));
      const ped = {
        id: (pedidos.reduce((m, p) => Math.max(m, p.id || 0), 0) || 0) + 1,
        codigo, creado: ahora, actualizado: ahora, ...d, items: lineas,
        subtotal: sub / 100, costo_delivery: envio / 100, total: (sub + envio) / 100,
        estado: "recibido", repartidor_nombre: "", repartidor_telefono: "",
        historial: [{ estado: "recibido", at: ahora }]
      };
      pedidos.unshift(ped);
      write(K.ped, pedidos.slice(0, 300));
      return { codigo, items: lineas, subtotal: ped.subtotal, costo_delivery: ped.costo_delivery, total: ped.total, ...d };
    },
    async verPedido(codigo) {
      const c = String(codigo || "").trim().toUpperCase();
      if (!U.CODIGO_RE.test(c)) return null;
      const p = demoPedidos().find(x => x.codigo === c);
      if (!p) return null;
      const { telefono, direccion, nota, ...pub } = p;
      return { ...pub, nombre: String(p.nombre).split(" ")[0] };
    },
    admin: {
      async login() { return { id: "demo", email: "demo" }; },
      async logout() {},
      user: () => ({ id: "demo", email: "modo demo" }),
      hasSession: () => true,
      async esAdmin() { return true; },
      async pedidos(desdeISO) {
        const desde = Date.parse(desdeISO) || 0;
        return demoPedidos().filter(p => Date.parse(p.creado) >= desde);
      },
      async actualizarPedido(id, patch) {
        const pedidos = demoPedidos();
        const p = pedidos.find(x => x.id === Number(id));
        if (!p) throw new AppError("PERMISO");
        const ahora = new Date().toISOString();
        if (patch.estado && patch.estado !== p.estado) {
          if (!U.ESTADOS[patch.estado]) throw new AppError("ESTADO_INVALIDO");
          p.historial = [...(p.historial || []), { estado: patch.estado, at: ahora }];
          p.estado = patch.estado;
        }
        if ("repartidor_nombre" in patch) p.repartidor_nombre = String(patch.repartidor_nombre).slice(0, 60);
        if ("repartidor_telefono" in patch) p.repartidor_telefono = String(patch.repartidor_telefono).replace(/\D/g, "").slice(0, 9);
        p.actualizado = ahora;
        write(K.ped, pedidos);
        return p;
      },
      async actualizarProducto(id, patch) {
        const ov = read(K.prod, {}) || {};
        const pid = Number(id);
        if (!PRODUCTOS_BASE.some(p => p.id === pid)) throw new AppError("PERMISO");
        const cur = ov[pid] || {};
        if ("precio" in patch) cur.precio = Number(patch.precio);
        if ("disponible" in patch) cur.disponible = !!patch.disponible;
        if ("tag" in patch) cur.tag = patch.tag;
        ov[pid] = cur;
        write(K.prod, ov);
        return demoProductos().find(p => p.id === pid);
      },
      async actualizarAjustes(patch) {
        const a = { ...cleanAjustes(read(K.aj, null)), ...patch };
        write(K.aj, cleanAjustes(a));
        return cleanAjustes(a);
      }
    }
  };

  const impl = MODO === "supabase" ? supa : demo;
  window.Store = Object.freeze({
    modo: MODO,
    AppError,
    catalogo: () => impl.catalogo(),
    crearPedido: (items, datos) => impl.crearPedido(items, datos),
    verPedido: c => impl.verPedido(c),
    admin: impl.admin,
    /** Claves de localStorage del modo demo (para sincronizar pestañas). */
    demoKeys: Object.values(K)
  });
})();
