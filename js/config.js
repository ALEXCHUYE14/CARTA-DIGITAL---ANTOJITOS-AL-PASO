/* =========================================================
   CONFIGURACIÓN DEL BACKEND (Supabase)
   ---------------------------------------------------------
   - Si dejas estos valores vacíos, la carta funciona en
     "MODO DEMO": stock, pedidos y seguimiento se guardan solo
     en el navegador (sirve para mostrar el producto).
   - Para producción, crea un proyecto en https://supabase.com,
     ejecuta supabase/schema.sql y pega aquí la URL y la
     "anon / publishable key" (es pública por diseño; la
     seguridad la dan las políticas RLS del schema).
   - NUNCA pegues aquí la "service_role key".
   ========================================================= */
window.APP_CONFIG = Object.freeze({
  supabaseUrl: "https://fdgbbdagbgpnjmdjuqtj.supabase.co",
  supabaseAnonKey: "sb_publishable_RyyNkDnPNmtYt52vfky5zg_tZXv27m_"
});
