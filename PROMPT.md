# Prompt para generar el catálogo de "Antojitos al Paso"

Copia y pega este prompt en tu IA (Claude, Cursor, Copilot, etc.):

---

Actúa como diseñador UI/UX senior y desarrollador front-end experto. Crea un **catálogo digital web (carta online) de alto impacto** para el restaurante **"Antojitos al Paso"**, especializado en **pollo a la brasa y fast food**, ubicado en **Jr. Zepita #349 - Catacaos (Piura, Perú)**. Delivery y pedidos por WhatsApp: **982 936 262** (usar `51982936262` en los enlaces `wa.me`).

## Tecnología
- HTML5 + CSS3 + JavaScript puro (sin frameworks ni build), listo para abrir en VS Code con Live Server y desplegar en Vercel/Netlify.
- Estructura: `index.html`, `css/styles.css`, `js/data.js` (toda la carta y datos del negocio en un solo objeto editable), `js/app.js` (lógica), carpeta `img/` para fotos.
- Mobile-first, 100% responsive, accesible (aria-labels, contraste AA, `prefers-reduced-motion`).

## Identidad visual
- Tema oscuro "carbón y brasa": fondo #0d0a08, amarillo #FFD400, rojo #E3161B, naranja fuego #FF7A00, crema #FFF6E5.
- Tipografías Google Fonts: **Pacifico** (palabra "Pollo"), **Bebas Neue** (títulos y precios), **Poppins** (texto).
- Logo propio y original (monograma "AP" en badge amarillo-naranja). **No usar personajes de dibujos animados ni marcas de terceros.**

## Secciones
1. **Navbar fija** con efecto glass al hacer scroll, logo, enlaces y botón de carrito con contador animado.
2. **Hero impactante**: "Pollo A LA BRASA & Fast Food", resplandor de fuego animado, plato flotante con chip de precio, CTAs "Ver la carta" y "Delivery", y mini estadísticas.
3. **Marquee** inclinado en amarillo con los platos estrella.
4. **Carta** con pestañas de categoría (Todo / Pollo a la Brasa / Fast Food / Bebidas) y **buscador en vivo** (ignora tildes), barra sticky.
5. **Tarjetas de producto**: foto (si no existe, mostrar emoji automáticamente), badge (Más pedido / Picante / Nuevo), categoría, nombre, descripción, precio grande y botón "+ Agregar" que se transforma en selector de cantidad (− / +). Hover con elevación y zoom.
6. **Ubicación**: dirección, botón "Cómo llegar" (Google Maps) y botón de delivery.
7. **Footer** con crédito "Desarrollado por MAFC SOFTWARE EIRL".

## Carta (precios en S/)
**Pollo a la brasa:** Pollo entero 57.00 · 1/2 pollo 30.00 · 1/4 de pollo 16.00 · 1/8 de pollo 11.00 · Mostrito 12.00
**Fast food:** Pollo broaster 10.00 · Pollo a la plancha 10.00 · Mollejitas 10.00 · Alitas picantes 16.00 · Hamburguesas 6.50 · Salchipapa 7.50 · Aguadito 4.50 · Salchichaufa 9.00 · Pollo a la plancha a lo pobre 13.00
**Bebidas:** Cebada / Maracuyá 6.50

## Funcionalidad dinámica
- Carrito lateral (drawer) con overlay, cantidades, subtotales, total y persistencia en `localStorage`.
- Selector **Delivery / Recojo en local**, campos nombre, dirección (obligatoria si es delivery) y notas.
- Botón **"Enviar pedido por WhatsApp"** que arma un mensaje formateado (emojis, negritas, lista de productos, total, tipo, nombre, dirección, nota) y abre `wa.me`.
- Toast de confirmación al agregar, animación "bump" del carrito.
- Partículas de brasa en `<canvas>` subiendo por el fondo.
- Animaciones de aparición con IntersectionObserver y entrada escalonada de tarjetas.
- Botón flotante de WhatsApp con efecto pulso.
- Meta tags SEO y Open Graph.

Entrega todo el código completo, comentado y listo para producción, con un README de instalación y de cómo cambiar precios y fotos.
