/* /mi-negocio  →  /?n=mi-negocio  (enlaces cortos para cada carta) */
(() => {
  "use strict";
  const RESERVADOS = new Set(["admin", "api", "plataforma", "seguimiento", "img", "js", "css", "www", "index"]);
  const partes = location.pathname.split("/").filter(Boolean);
  if (partes.length !== 1) return;
  let slug = "";
  try { slug = decodeURIComponent(partes[0]).toLowerCase().replace(/\.html?$/, ""); } catch { return; }
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug) || RESERVADOS.has(slug)) return;
  location.replace(`/?n=${encodeURIComponent(slug)}`);
})();
