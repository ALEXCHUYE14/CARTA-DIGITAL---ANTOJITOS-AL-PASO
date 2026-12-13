/* =========================================================
   Set de iconos SVG propio (duotono, rejilla 32×32, trazo 2)
   Uso:  ICON("cart")  →  <svg class="ic"><use href="#i-cart"/></svg>
   Las piezas con class="f" son el relleno suave (duotono).
   ========================================================= */
(() => {
  "use strict";
  const BOWL = '<path d="M4 15h24a12 10 0 0 1-24 0z"/><path d="M10 28h12"/>';
  const STEAM = '<path d="M11 10.5c0-2 2-2 2-4.5M16 10.5c0-2 2-2 2-4.5M21 10.5c0-2 2-2 2-4.5"/>';
  const DRUM = 'M13.5 18.5c-3-3-2.5-9 1.5-12.5 3.5-3 9-2.5 11 1.5 2 3.8.5 9-4 11.5-3 1.6-6.4 1.6-8.5-.5z';

  const I = {
    /* ---------- COMIDA ---------- */
    "pollo-entero": `<path class="f" d="M4 19.5c0-5.3 5-9 11-9 4.8 0 8.3 2 9.6 5.3.9 2.4.1 5.2-2.4 7.1-2 1.6-4.6 2.6-7.7 2.6C8.6 25.5 4 23.2 4 19.5z"/><path d="M4 19.5c0-5.3 5-9 11-9 4.8 0 8.3 2 9.6 5.3.9 2.4.1 5.2-2.4 7.1-2 1.6-4.6 2.6-7.7 2.6C8.6 25.5 4 23.2 4 19.5z"/><path d="M17 15.5c2.5-1.6 5.6-1.1 7 1.4"/><path d="M22.5 12.5l3.5-4.5"/><circle cx="26.2" cy="5.8" r="1.9"/><circle cx="28.3" cy="8.2" r="1.9"/><path d="M9 16c1.5-1.4 3.4-2 5.4-2"/><path d="M2.5 28.5h27"/>`,
    "presa": `<path class="f" d="${DRUM}"/><path d="${DRUM}"/><path d="M13.5 18.5 8.5 23.5"/><circle cx="5.5" cy="23.5" r="2.2"/><circle cx="8.5" cy="26.5" r="2.2"/><path d="M18.5 10c1.4-1.3 3.2-1.7 4.6-1"/>`,
    "broaster": `<path class="f" d="${DRUM}"/><path d="${DRUM}"/><path d="M13.5 18.5 8.5 23.5"/><circle cx="5.5" cy="23.5" r="2.2"/><circle cx="8.5" cy="26.5" r="2.2"/><path d="M17 13h.01M21 10.5h.01M19.5 16h.01M23.5 14h.01M15.5 9.5h.01" stroke-width="2.6"/>`,
    "alitas": `<g transform="translate(-1.5 -2.5) scale(.9)"><path class="f" d="${DRUM}"/><path d="${DRUM}"/><path d="M13.5 18.5 8.5 23.5"/><circle cx="5.5" cy="23.5" r="2.2"/><circle cx="8.5" cy="26.5" r="2.2"/></g><path class="f" d="M24 18.5c-3 2.4-3.4 6 0 9.5 3-1.5 5-4.5 3.4-8.3-.7 1.5-2 1.8-3.4-1.2z"/><path d="M24 18.5c-3 2.4-3.4 6 0 9.5 3-1.5 5-4.5 3.4-8.3-.7 1.5-2 1.8-3.4-1.2z"/>`,
    "combo": `<ellipse cx="16" cy="22" rx="13" ry="5"/><path class="f" d="M7 21.5c0-4 3-7 7-7 1.8 0 3 .8 4 2 1-1.6 2.8-2.6 4.8-2.6 3 0 4.4 3 3.4 7.6"/><path d="M7 21.5c0-4 3-7 7-7 1.8 0 3 .8 4 2 1-1.6 2.8-2.6 4.8-2.6 3 0 4.4 3 3.4 7.6"/><path d="M12 9.5c0-2 2-2 2-4.5M18 9.5c0-2 2-2 2-4.5"/>`,
    "filete": `<path class="f" d="M5 15c1-6 9-9 16-7 6 2 8 8 4 12-3 3-7 3-10 5-4 2-8 1-9-3-.6-2.2-1.2-4.6-1-7z"/><path d="M5 15c1-6 9-9 16-7 6 2 8 8 4 12-3 3-7 3-10 5-4 2-8 1-9-3-.6-2.2-1.2-4.6-1-7z"/><path d="M11 12.5l7 7M15.5 10.5l6.5 6.5M8.5 17l5 5"/>`,
    "brocheta": `<path d="M4 28 28 4"/><circle class="f" cx="10.5" cy="21.5" r="3.6"/><circle cx="10.5" cy="21.5" r="3.6"/><circle class="f" cx="16" cy="16" r="3.6"/><circle cx="16" cy="16" r="3.6"/><circle class="f" cx="21.5" cy="10.5" r="3.6"/><circle cx="21.5" cy="10.5" r="3.6"/>`,
    "hamburguesa": `<path class="f" d="M6 13a10 7 0 0 1 20 0z"/><path d="M6 13a10 7 0 0 1 20 0z"/><path d="M5 16.5c2 1.5 3.5 1.5 5.5 0s3.5-1.5 5.5 0 3.5 1.5 5.5 0 3.5-1.5 5.5 0"/><rect class="f" x="5" y="19" width="22" height="3.2" rx="1.6"/><rect x="5" y="19" width="22" height="3.2" rx="1.6"/><path d="M6 24.5h20v.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 6 25z"/><path d="M12.5 9.5h.01M16 8h.01M19.5 9.5h.01" stroke-width="2.4"/>`,
    "salchipapa": `<path d="M7.5 13 6 7M11 13 9.8 4.5M15 13V3.5M19 13l1.2-8.5M23 13l2.4-6"/><path class="f" d="M5 13h22l-2.5 15h-17z"/><path d="M5 13h22l-2.5 15h-17z"/><circle cx="12.5" cy="20" r="2.3"/><circle cx="19.5" cy="20" r="2.3"/>`,
    "papas": `<path d="M7.5 13 6 7M11 13 9.8 4.5M15 13V3.5M19 13l1.2-8.5M23 13l2.4-6"/><path class="f" d="M5 13h22l-2.5 15h-17z"/><path d="M5 13h22l-2.5 15h-17z"/><path d="M11 13c0 3 2 5 5 5s5-2 5-5"/>`,
    "sopa": `<path class="f" d="M4 15h24a12 10 0 0 1-24 0z"/>${BOWL}${STEAM}`,
    "arroz": `<path d="M23 3 14 12.5M27.5 5.5 17 13"/><path class="f" d="M6.5 15c0-3 4.3-5.5 9.5-5.5s9.5 2.5 9.5 5.5z"/><path d="M6.5 15c0-3 4.3-5.5 9.5-5.5s9.5 2.5 9.5 5.5"/>${BOWL}`,
    "ensalada": `<path class="f" d="M8.5 15c-1.2-4.2.8-7.4 5-8.5 1.2 4.2-.8 7.4-5 8.5z"/><path d="M8.5 15c-1.2-4.2.8-7.4 5-8.5 1.2 4.2-.8 7.4-5 8.5z"/><path d="M15.5 15c.2-4.3 3-7 7.5-7 0 4.3-3 7-7.5 7z"/><circle cx="20" cy="12.5" r="0.01"/>${BOWL}`,
    "huevo": `<path class="f" d="M16 4c5 0 7 3 9 5 3 3 3 8 0 12-3 5-9 7-14 5-5-2-8-7-6-12 1-4 3-5 5-7 2-2 3-3 6-3z"/><path d="M16 4c5 0 7 3 9 5 3 3 3 8 0 12-3 5-9 7-14 5-5-2-8-7-6-12 1-4 3-5 5-7 2-2 3-3 6-3z"/><circle class="f" cx="15" cy="15.5" r="4.6"/><circle cx="15" cy="15.5" r="4.6"/>`,
    "pescado": `<path class="f" d="M3.5 16c4-6 13-8 19-3l5.5-4v14l-5.5-4c-6 5-15 3-19-3z"/><path d="M3.5 16c4-6 13-8 19-3l5.5-4v14l-5.5-4c-6 5-15 3-19-3z"/><path d="M15 12c1.5 2 1.5 6 0 8"/><path d="M9.5 15h.01" stroke-width="2.6"/>`,
    "hotdog": `<path class="f" d="M4 16c0 5 5 9 12 9s12-4 12-9z"/><path d="M4 16c0 5 5 9 12 9s12-4 12-9"/><rect x="3" y="11.5" width="26" height="6" rx="3"/><path d="M8 14.5l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5"/>`,
    "pizza": `<path class="f" d="M16 28 4 8c8-4 16-4 24 0z"/><path d="M16 28 4 8c8-4 16-4 24 0z"/><path d="M5.6 10.6c7-3 13.8-3 20.8 0"/><circle cx="13" cy="14.5" r="1.7"/><circle cx="19" cy="15.5" r="1.7"/><circle cx="16" cy="21" r="1.7"/>`,
    "sandwich": `<path class="f" d="M4 19.5 16 7l12 12.5z"/><path d="M4 19.5 16 7l12 12.5"/><path d="M3.5 21c2 1.5 3.5 1.5 5.5 0s3.5-1.5 5.5 0 3.5 1.5 5.5 0 3.5-1.5 5.5 0 2.5 1.5 3 0"/><path d="M4 23.5v2.5h24v-2.5"/>`,
    "taco": `<path class="f" d="M4 25a12 12 0 0 1 24 0z"/><path d="M4 25a12 12 0 0 1 24 0z"/><path d="M7 17.5c2-1 3 1 5 0s3-2 5-1 3 1 5 0 3 0 4 1"/>`,
    "postre": `<path class="f" d="M5 15h22v12H5z"/><path d="M5 15h22v12H5z"/><path d="M5 21h22"/><path d="M5 15c2 2.4 3.8 2.4 5.5 0s3.8-2.4 5.5 0 3.8 2.4 5.5 0 3.8-2.4 5.5 0"/><circle cx="16" cy="9.5" r="2.5"/><path d="M16.5 7c.3-2 1.5-3 3.5-3.5"/>`,
    "helado": `<path d="M10 15.5 16 29l6-13.5"/><path d="M11.6 19h8.8M13.2 22.5h5.6"/><path class="f" d="M9 15.5c-2 0-2.2-3.3 0-4.2a7 7 0 0 1 14 0c2.2.9 2 4.2 0 4.2z"/><path d="M9 15.5c-2 0-2.2-3.3 0-4.2a7 7 0 0 1 14 0c2.2.9 2 4.2 0 4.2z"/>`,
    "refresco": `<path d="M7 9h18l-2.5 19h-13z"/><path class="f" d="M8.2 15h15.6l-1.7 13H9.9z"/><path d="M8.2 15h15.6"/><path d="M18 9l3-6h4"/>`,
    "jarra": `<path class="f" d="M9 15h12v13H9z"/><path d="M9 6h13l-1 4v18H9z"/><path d="M21 11h2.5a3.5 3.5 0 0 1 3.5 3.5v4a3.5 3.5 0 0 1-3.5 3.5H21"/><path d="M9 6 5.5 8.5"/><path d="M9 15h12"/>`,
    "cafe": `<path class="f" d="M5 12h18v8a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7z"/><path d="M5 12h18v8a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7z"/><path d="M23 14h2a3 3 0 0 1 0 6h-2"/><path d="M10 8.5c0-2 2-2 2-4.5M16 8.5c0-2 2-2 2-4.5"/>`,
    "cerveza": `<path class="f" d="M6 13h15v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M6 11v16a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V11"/><path d="M21 14h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-3"/><path d="M5 11c0-3 3-4.5 5.5-3 1.2-2.4 5.5-2.4 6.5 0 2.3-1.2 4.5.2 4.5 3z"/><path d="M11 16v8M16 16v8"/>`,
    "plato": `<path class="f" d="M5 22a11 11 0 0 1 22 0z"/><path d="M5 22a11 11 0 0 1 22 0z"/><path d="M3 22h26M6 26h20M16 9.5v1.5"/><circle cx="16" cy="7.8" r="1.7"/>`,
    "flame": `<path class="f" d="M16 29c-6 0-9.5-4-9.5-9.3 0-6.2 6-8.5 6-15.2 4 3 5.5 6.2 5.5 9.5 2-.9 3.2-3 3.2-5 3 3 4.3 7 4.3 10.7 0 5.3-3.5 9.3-9.5 9.3z"/><path d="M16 29c-6 0-9.5-4-9.5-9.3 0-6.2 6-8.5 6-15.2 4 3 5.5 6.2 5.5 9.5 2-.9 3.2-3 3.2-5 3 3 4.3 7 4.3 10.7 0 5.3-3.5 9.3-9.5 9.3z"/><path d="M16 29c-2.6 0-4-1.8-4-4 0-2.7 2.5-3.6 2.5-6.5 2.5 1.6 5.5 3.6 5.5 6.5 0 2.2-1.4 4-4 4z"/>`,
    "chili": `<path class="f" d="M7 27c8.5 0 17-6.5 17-15 0-2-1-3-3-3s-3 2-3 4c0 5.2-4 9-10.5 10.2-2.3.5-2.3 3.8-.5 3.8z"/><path d="M7 27c8.5 0 17-6.5 17-15 0-2-1-3-3-3s-3 2-3 4c0 5.2-4 9-10.5 10.2-2.3.5-2.3 3.8-.5 3.8z"/><path d="M21 9c0-3 1.3-5 4.2-6"/>`,

    /* ---------- INTERFAZ ---------- */
    "cart": `<path class="f" d="M8.6 9h19.4l-3 11H10.8z"/><path d="M3 5h3.5l3 15h15.5l3-11H8.6"/><circle cx="12" cy="26" r="2"/><circle cx="23.5" cy="26" r="2"/>`,
    "search": `<circle cx="14" cy="14" r="8.5"/><path d="M20.5 20.5 27 27"/>`,
    "pin": `<path class="f" d="M16 29s-9-8.5-9-15a9 9 0 0 1 18 0c0 6.5-9 15-9 15z"/><path d="M16 29s-9-8.5-9-15a9 9 0 0 1 18 0c0 6.5-9 15-9 15z"/><circle cx="16" cy="14" r="3.5"/>`,
    "phone": `<path d="M8 4h5l2 6-3 2a15 15 0 0 0 8 8l2-3 6 2v5a3 3 0 0 1-3 3A23 23 0 0 1 5 7a3 3 0 0 1 3-3z"/>`,
    "moto": `<rect class="f" x="3" y="8.5" width="10" height="7.5" rx="1.5"/><rect x="3" y="8.5" width="10" height="7.5" rx="1.5"/><circle cx="8" cy="23.5" r="3.5"/><circle cx="24.5" cy="23.5" r="3.5"/><path d="M19.5 7h3.5l1.5 13"/><path d="M5 19.5h13a3 3 0 0 0 3-2.6l.6-4.4"/><path d="M11.5 23.5h9.5"/>`,
    "store": `<path class="f" d="M6 15v12h20V15"/><path d="M4 12l2-7h20l2 7"/><path d="M4 12a4 4 0 0 0 8 0 4 4 0 0 0 8 0 4 4 0 0 0 8 0"/><path d="M6 15v12h20V15"/><path d="M13 27v-7h6v7"/>`,
    "clock": `<circle cx="16" cy="16" r="12"/><path d="M16 9v7l5 3"/>`,
    "check": `<path d="M6 16.5l6 6L26 9"/>`,
    "check-circle": `<circle class="f" cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="12"/><path d="M10.5 16.5l4 4 7-8"/>`,
    "x-circle": `<circle class="f" cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="12"/><path d="M11.5 11.5l9 9M20.5 11.5l-9 9"/>`,
    "chef": `<path class="f" d="M9 18a5 5 0 1 1 2-9.6A6 6 0 0 1 21 8.4 5 5 0 1 1 23 18z"/><path d="M9 18a5 5 0 1 1 2-9.6A6 6 0 0 1 21 8.4 5 5 0 1 1 23 18"/><path d="M9 18v8h14v-8M9 22h14"/>`,
    "bag": `<path class="f" d="M6 10h20l-1.5 17h-17z"/><path d="M6 10h20l-1.5 17h-17z"/><path d="M11 13V8.5a5 5 0 0 1 10 0V13"/>`,
    "receipt": `<path class="f" d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2z"/><path d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2z"/><path d="M11 10h10M11 15h10M11 20h6"/>`,
    "house": `<path class="f" d="M7 13v14h18V13"/><path d="M4 15 16 4l12 11"/><path d="M7 13v14h18V13"/><path d="M13 27v-8h6v8"/>`,
    "house-check": `<path class="f" d="M7 13v14h18V13"/><path d="M4 15 16 4l12 11"/><path d="M7 13v14h18V13"/><path d="M12 19l3 3 5-6"/>`,
    "star": `<path class="f" d="M16 3.5l3.8 7.8 8.5 1.2-6.2 6 1.5 8.5L16 23l-7.6 4 1.5-8.5-6.2-6 8.5-1.2z"/><path d="M16 3.5l3.8 7.8 8.5 1.2-6.2 6 1.5 8.5L16 23l-7.6 4 1.5-8.5-6.2-6 8.5-1.2z"/>`,
    "sparkle": `<path class="f" d="M14 4c1 6 3 9 10 11.5-7 2.5-9 5.5-10 11.5-1-6-3-9-10-11.5C11 13 13 10 14 4z"/><path d="M14 4c1 6 3 9 10 11.5-7 2.5-9 5.5-10 11.5-1-6-3-9-10-11.5C11 13 13 10 14 4z"/><path d="M25 3v5M22.5 5.5h5"/>`,
    "plus": `<path d="M16 7v18M7 16h18"/>`,
    "minus": `<path d="M7 16h18"/>`,
    "x": `<path d="M8 8l16 16M24 8 8 24"/>`,
    "user": `<circle class="f" cx="16" cy="11" r="5.5"/><circle cx="16" cy="11" r="5.5"/><path d="M5 28c1-6 5.5-9 11-9s10 3 11 9"/>`,
    "users": `<circle cx="12" cy="11" r="5"/><path d="M3 27c.8-5.5 4.5-8 9-8s8.2 2.5 9 8"/><path d="M20 6.5a5 5 0 0 1 0 9.5M23.5 19.5c3 1 5 3.6 5.5 7.5"/>`,
    "card": `<rect class="f" x="3" y="7" width="26" height="18" rx="3"/><rect x="3" y="7" width="26" height="18" rx="3"/><path d="M3 13h26M8 20h5"/>`,
    "wallet": `<rect class="f" x="4" y="9" width="24" height="17" rx="3"/><path d="M6 9V8a3 3 0 0 1 3-3h14v4"/><rect x="4" y="9" width="24" height="17" rx="3"/><path d="M22 17.5h.01" stroke-width="3"/>`,
    "cash": `<rect class="f" x="3" y="8" width="26" height="16" rx="2.5"/><rect x="3" y="8" width="26" height="16" rx="2.5"/><circle cx="16" cy="16" r="3.5"/><path d="M7.5 12h.01M24.5 20h.01" stroke-width="2.6"/>`,
    "smartphone": `<rect class="f" x="9" y="3" width="14" height="26" rx="3"/><rect x="9" y="3" width="14" height="26" rx="3"/><path d="M14 25h4"/>`,
    "note": `<path class="f" d="M20.5 5.5l6 6L12 26H6v-6z"/><path d="M20.5 5.5l6 6L12 26H6v-6z"/><path d="M17 9l6 6"/>`,
    "volume": `<path class="f" d="M5 12h5l7-6v20l-7-6H5z"/><path d="M5 12h5l7-6v20l-7-6H5z"/><path d="M21 12a5 5 0 0 1 0 8"/><path d="M24 8a10 10 0 0 1 0 16"/>`,
    "volume-off": `<path class="f" d="M5 12h5l7-6v20l-7-6H5z"/><path d="M5 12h5l7-6v20l-7-6H5z"/><path d="M21 12l7 8M28 12l-7 8"/>`,
    "bell": `<path class="f" d="M8 22v-8a8 8 0 0 1 16 0v8l2 3H6z"/><path d="M8 22v-8a8 8 0 0 1 16 0v8l2 3H6z"/><path d="M13 28a3 3 0 0 0 6 0"/>`,
    "chart": `<path d="M4 4v24h24"/><path d="M9 20l6-6 4 4 8-9"/>`,
    "sliders": `<path d="M5 9h12M23 9h4M5 23h4M15 23h12"/><circle class="f" cx="20" cy="9" r="3"/><circle cx="20" cy="9" r="3"/><circle class="f" cx="12" cy="23" r="3"/><circle cx="12" cy="23" r="3"/>`,
    "logout": `<path d="M13 5H7a2 2 0 0 0-2 2v18a2 2 0 0 0 2 2h6"/><path d="M20 10l6 6-6 6M26 16H12"/>`,
    "trash": `<path d="M5 8h22M12 8V5h8v3"/><path class="f" d="M8 8l1.5 19h13L24 8z"/><path d="M8 8l1.5 19h13L24 8"/><path d="M13.5 13v9M18.5 13v9"/>`,
    "image": `<rect class="f" x="4" y="6" width="24" height="20" rx="3"/><rect x="4" y="6" width="24" height="20" rx="3"/><circle cx="11" cy="13" r="2.5"/><path d="M4 23l7-7 5 5 4-4 8 8"/>`,
    "copy": `<rect class="f" x="10" y="10" width="16" height="17" rx="2.5"/><rect x="10" y="10" width="16" height="17" rx="2.5"/><path d="M6 21V7a2 2 0 0 1 2-2h12"/>`,
    "printer": `<path d="M9 12V4h14v8"/><rect class="f" x="4" y="12" width="24" height="11" rx="2.5"/><rect x="4" y="12" width="24" height="11" rx="2.5"/><path class="f" d="M9 19h14v9H9z"/><path d="M9 19h14v9H9z"/><path d="M23.5 16h.01"/>`,
    "qr": `<rect class="f" x="4" y="4" width="10" height="10" rx="1.5"/><rect x="4" y="4" width="10" height="10" rx="1.5"/><rect x="18" y="4" width="10" height="10" rx="1.5"/><rect x="4" y="18" width="10" height="10" rx="1.5"/><path d="M8 8h2v2H8zM22 8h2v2h-2zM8 22h2v2H8zM18 18h3v3h-3zM25 18h3M18 25h3v3M25 25h3v3h-3"/>`,
    "download": `<path d="M16 4v16M9.5 13.5 16 20l6.5-6.5"/><path class="f" d="M5 21v4a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3v-4"/><path d="M5 21v4a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3v-4"/>`,
    "ban": `<circle class="f" cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="12"/><path d="M7.5 7.5l17 17"/>`,
    "lock": `<rect class="f" x="6" y="14" width="20" height="14" rx="3"/><rect x="6" y="14" width="20" height="14" rx="3"/><path d="M10.5 14v-4a5.5 5.5 0 0 1 11 0v4"/>`,
    "arrow-left": `<path d="M26 16H6M13 9l-7 7 7 7"/>`,
    "arrow-up": `<path d="M16 26V6M9 13l7-7 7 7"/>`,
    "arrow-down": `<path d="M16 6v20M9 19l7 7 7-7"/>`,
    "external": `<path d="M18 5h9v9M27 5 14 18"/><path d="M24 19v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h6"/>`,
    "warning": `<path class="f" d="M16 4 29 27H3z"/><path d="M16 4 29 27H3z"/><path d="M16 13v6M16 23h.01"/>`,
    "info": `<circle cx="16" cy="16" r="12"/><path d="M16 15v7M16 10h.01"/>`,
    "eye": `<path d="M3 16s5-9 13-9 13 9 13 9-5 9-13 9S3 16 3 16z"/><circle class="f" cx="16" cy="16" r="4"/><circle cx="16" cy="16" r="4"/>`,
    "eye-off": `<path d="M3 16s5-9 13-9c2.4 0 4.5.8 6.3 1.9M29 16s-5 9-13 9c-2.4 0-4.5-.8-6.3-1.9"/><path d="M5 27 27 5"/>`,
    "building": `<path class="f" d="M5 28V6l10-3v25z"/><path d="M5 28V6l10-3v25M15 10l12 3v15M3 28h26M9 10h2M9 15h2M9 20h2M19 17h2M19 22h2"/>`,
    "palette": `<path class="f" d="M16 4C9 4 4 9 4 15.5S9 28 15 28c2 0 2.5-1.5 1.8-3-.8-1.7.2-3 2-3H23c3 0 5-2.4 5-5.4C28 9 22.6 4 16 4z"/><path d="M16 4C9 4 4 9 4 15.5S9 28 15 28c2 0 2.5-1.5 1.8-3-.8-1.7.2-3 2-3H23c3 0 5-2.4 5-5.4C28 9 22.6 4 16 4z"/><path d="M10 15h.01M13 10h.01M19 9.5h.01M23 13.5h.01" stroke-width="3"/>`,
    "grid": `<rect x="5" y="5" width="9" height="9" rx="2"/><rect class="f" x="18" y="5" width="9" height="9" rx="2"/><rect x="18" y="5" width="9" height="9" rx="2"/><rect x="5" y="18" width="9" height="9" rx="2"/><rect x="18" y="18" width="9" height="9" rx="2"/>`,
    "power": `<path d="M16 4v11"/><path d="M9.5 8.5a10 10 0 1 0 13 0"/>`,
    "calendar": `<rect class="f" x="4" y="7" width="24" height="21" rx="3"/><rect x="4" y="7" width="24" height="21" rx="3"/><path d="M4 13h24M11 4v6M21 4v6"/>`,
    "megaphone": `<path class="f" d="M5 13h5l12-7v20l-12-7H5z"/><path d="M5 13h5l12-7v20l-12-7H5z"/><path d="M10 19l2 8h4l-2-8M26 12a5 5 0 0 1 0 8"/>`,
    "whatsapp": `<path class="solid" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.6l-.4-.2-3.8 1.2 1.2-3.7-.3-.4c-1.2-1.8-1.8-3.8-1.8-5.9C5 10 9.9 5.2 16 5.2S27 10 27 15.8s-4.9 10.6-11 10.6zm6-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.8 5 .8.4 1.4.6 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.1-.3-.2-.6-.4z"/>`
  };

  /** Iconos que el admin puede elegir para platos y categorías. */
  const COMIDA = ["pollo-entero", "presa", "broaster", "alitas", "combo", "filete", "brocheta", "hamburguesa",
    "salchipapa", "papas", "hotdog", "pizza", "sandwich", "taco", "sopa", "arroz", "ensalada", "huevo",
    "pescado", "postre", "helado", "refresco", "jarra", "cafe", "cerveza", "plato", "flame", "chili", "star"];

  const sprite = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">' +
    Object.entries(I).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 32 32">${v}</symbol>`).join("") + "</svg>";
  const inject = () => document.body.insertAdjacentHTML("afterbegin", sprite);
  if (document.body) inject(); else document.addEventListener("DOMContentLoaded", inject, { once: true });

  const valid = n => Object.prototype.hasOwnProperty.call(I, n);
  /** Devuelve el HTML del icono (nombre validado contra la lista: seguro para innerHTML). */
  window.ICON = (name, cls = "") => {
    const n = valid(name) ? name : "plato";
    const c = String(cls).replace(/[^a-z0-9 _-]/gi, "");
    return `<svg class="ic${c ? " " + c : ""}" aria-hidden="true" focusable="false"><use href="#i-${n}"></use></svg>`;
  };
  window.ICON.valid = valid;
  window.ICON.comida = COMIDA;
  window.ICON.all = Object.keys(I);
})();
