/* =========================================================
   DATOS DEL NEGOCIO Y CARTA BASE
   ---------------------------------------------------------
   - Con Supabase configurado, precios y disponibilidad se
     manejan desde el panel admin (admin.html) y esta lista
     solo sirve de respaldo / datos iniciales.
   - En modo demo, esta es la carta inicial.
   ========================================================= */

window.NEGOCIO = Object.freeze({
  nombre: "Antojitos al Paso",
  eslogan: "Pollo a la brasa & Fast Food en Catacaos",
  whatsapp: "51982936262",          // con código de país, sin + ni espacios
  telefonoVisible: "982 936 262",
  direccion: "Jr. Zepita #349 - Catacaos",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Jr.+Zepita+349+Catacaos+Piura",
  moneda: "S/",
  logo: "img/logo.webp",
  horario: "Todos los días · consulta horario por WhatsApp",
  costoDeliveryDefault: 3.00,       // S/ — editable en el panel admin
  metodosPago: ["Efectivo", "Yape", "Plin"]
});

window.CATEGORIAS = Object.freeze([
  { id: "todos",   nombre: "Todo",             icono: "🔥" },
  { id: "brasa",   nombre: "Pollo a la Brasa", icono: "🍗" },
  { id: "fast",    nombre: "Fast Food",        icono: "🍔" },
  { id: "bebidas", nombre: "Bebidas",          icono: "🥤" }
]);

/*
  img: foto del plato (si no carga, se muestra el emoji).
  tag: "top" (Más pedido) | "hot" (Picante) | "new" (Nuevo) | "" (ninguno)
  disponible: false = aparece como "Agotado" y no se puede pedir.
  ⚠ Si usas Supabase, los mismos productos están en supabase/schema.sql.
*/
window.PRODUCTOS_BASE = Object.freeze([
  // ---------- POLLO A LA BRASA ----------
  { id: 1,  cat: "brasa", nombre: "Pollo Entero",  precio: 57.00, emoji: "🍗", img: "img/pollo-entero.webp",
    desc: "Pollo entero a la brasa, dorado al carbón, con papas y ensalada. Ideal para compartir.", tag: "top" },
  { id: 2,  cat: "brasa", nombre: "1/2 Pollo",     precio: 30.00, emoji: "🍗", img: "img/pollo-entero.webp",
    desc: "Medio pollo a la brasa jugoso por dentro y crocante por fuera.", tag: "" },
  { id: 3,  cat: "brasa", nombre: "1/4 de Pollo",  precio: 16.00, emoji: "🍗", img: "img/cuarto-pollo.webp",
    desc: "Cuarto de pollo a la brasa con papas y ensalada. La porción perfecta para uno.", tag: "top" },
  { id: 4,  cat: "brasa", nombre: "1/8 de Pollo",  precio: 11.00, emoji: "🍗", img: "img/cuarto-pollo.webp",
    desc: "Octavo de pollo a la brasa para un antojo rápido.", tag: "" },
  { id: 5,  cat: "brasa", nombre: "Mostrito",      precio: 12.00, emoji: "🍱", img: "img/mostrito.webp",
    desc: "El clásico combinado: pollo a la brasa con chaufa y papas. ¡Un monstruo de sabor!", tag: "top" },

  // ---------- FAST FOOD ----------
  { id: 6,  cat: "fast", nombre: "Pollo Broaster",     precio: 10.00, emoji: "🍗", img: "img/broaster.webp",
    desc: "Pollo apanado y frito, extra crocante, con papas y ensalada.", tag: "" },
  { id: 7,  cat: "fast", nombre: "Pollo a la Plancha", precio: 10.00, emoji: "🥩", img: "img/pollo-plancha.webp",
    desc: "Filete de pollo a la plancha con arroz, papas y ensalada.", tag: "" },
  { id: 8,  cat: "fast", nombre: "Mollejitas",         precio: 10.00, emoji: "🍢", img: "img/mollejitas.webp",
    desc: "Mollejitas doradas y sazonadas al estilo de la casa, con papas.", tag: "" },
  { id: 9,  cat: "fast", nombre: "Alitas Picantes",    precio: 16.00, emoji: "🌶️", img: "img/alitas.webp",
    desc: "Alitas bañadas en salsa picante con papas. Para los valientes.", tag: "hot" },
  { id: 10, cat: "fast", nombre: "Hamburguesa",        precio: 6.50,  emoji: "🍔", img: "img/hamburguesa.webp",
    desc: "Hamburguesa clásica con queso, lechuga y tomate.", tag: "" },
  { id: 11, cat: "fast", nombre: "Salchipapa",         precio: 7.50,  emoji: "🍟", img: "img/salchipapa.webp",
    desc: "Papas fritas con hot dog y tus cremas favoritas.", tag: "top" },
  { id: 12, cat: "fast", nombre: "Aguadito",           precio: 4.50,  emoji: "🍲", img: "img/aguadito.webp",
    desc: "Caldito verde reconfortante, como en casa.", tag: "" },
  { id: 13, cat: "fast", nombre: "Salchichaufa",       precio: 9.00,  emoji: "🍛", img: "img/salchichaufa.webp",
    desc: "Arroz chaufa salteado al wok con hot dog y papas.", tag: "" },
  { id: 14, cat: "fast", nombre: "Pollo a la Plancha a lo Pobre", precio: 13.00, emoji: "🍳", img: "img/plancha-pobre.webp",
    desc: "Pollo a la plancha con huevo frito, plátano, arroz y papas.", tag: "new" },

  // ---------- BEBIDAS ----------
  { id: 15, cat: "bebidas", nombre: "Refresco de Maracuyá", precio: 6.50, emoji: "🥤", img: "img/maracuya.webp",
    desc: "Refresco natural de maracuyá bien heladito.", tag: "" },
  { id: 16, cat: "bebidas", nombre: "Refresco de Cebada",   precio: 6.50, emoji: "🧋", img: "img/cebada.webp",
    desc: "Refresco tradicional de cebada con limón, bien heladito.", tag: "" }
].map(p => Object.freeze({ ...p, disponible: true })));
