/* =========================================================
   CONFIGURACIÓN DE LA PLATAFORMA
   - supabaseAnonKey es la clave PÚBLICA (publishable/anon): es
     segura en el navegador; la protección la dan las políticas
     RLS de supabase/schema.sql.
   - NUNCA pegues aquí la "service_role" / "secret" key.
   ========================================================= */
window.APP_CONFIG = Object.freeze({
  supabaseUrl: "https://fdgbbdagbgpnjmdjuqtj.supabase.co",
  supabaseAnonKey: "sb_publishable_RyyNkDnPNmtYt52vfky5zg_tZXv27m_",

  // Negocio que se muestra si el enlace no indica ninguno (ej: tudominio.com/)
  negocioPorDefecto: "antojitos",

  // Marca de la plataforma (pie de página y panel)
  plataforma: "MAFC Carta Digital",
  credito: "MAFC SOFTWARE EIRL"
});
