# Carta Digital Multi-negocio · MAFC SOFTWARE EIRL

Plataforma de cartas digitales: **una sola instalación** sirve a muchos negocios.
Cada negocio tiene su carta propia (logo, colores, platos, delivery, pagos), su panel
de pedidos con seguimiento del repartidor, y tú controlas todo desde el panel de plataforma.

| Página | Para quién | Qué hace |
|---|---|---|
| `/?n=slug` o `/slug` | Clientes | Carta, carrito, pedido por WhatsApp + seguimiento |
| `seguimiento.html` | Clientes | Estado del pedido y repartidor en vivo |
| `admin.html` | Dueño / personal del negocio | Pedidos, carta (platos, fotos, stock, precios), ajustes |
| `plataforma.html` | Tú (dueño del software) | Crear negocios, suspender, vencimientos, usuarios |

Sin frameworks ni compilación: HTML + CSS + JS. Iconos SVG propios (`js/icons.js`).

---

## 1. Base de datos (una sola vez)

1. Supabase → **SQL Editor** → pega **todo** `supabase/schema.sql` → **Run**.
   - Es idempotente (se puede volver a ejecutar).
   - Si ya tenías la versión 1, la migra sola: Antojitos al Paso queda como el negocio
     `antojitos` con sus platos, stock, pedidos y tu usuario admin (como dueño de la plataforma).
2. **Authentication → Sign In / Providers → desactiva "Allow new users to sign up"**.
   Solo tú creas usuarios.
3. Si no venías de la v1, conviértete en dueño de la plataforma (SQL Editor):
   ```sql
   insert into public.plataforma_admins (user_id)
   select id from auth.users where email = 'TU_CORREO' on conflict do nothing;
   ```

`js/config.js` ya tiene la URL y la clave **publicable**. Nunca pongas la clave
`service_role` / `secret` en el código.

## 2. Dar de alta un negocio nuevo

1. Supabase → **Authentication → Users → Add user** (correo + contraseña, *Auto confirm*).
2. Entra a `plataforma.html` → *Nuevo negocio*: nombre, slug (ej. `don-mario`) y el correo del paso 1.
3. Entrégale al cliente:
   - Su carta: `https://tu-dominio/don-mario`
   - Su panel: `https://tu-dominio/admin.html`
4. Él sube su logo, colores, platos y fotos desde **Negocio** y **Carta**.

Desde la plataforma puedes **suspender** (la carta muestra "no disponible" y no recibe
pedidos), poner **fecha de vencimiento** (se suspende sola al vencer) y agregar personal.

## 3. Publicar

Recomendado: **Cloudflare Pages** (gratis y permite uso comercial; `_headers` ya incluido).
También Netlify (`_headers`) o Vercel (`vercel.json`). *Vercel Hobby no permite uso comercial.*

Los enlaces cortos `/slug` funcionan gracias a `404.html`.

---

## Seguridad

- El público **no toca tablas**: solo 4 funciones (`carta_publica`, `carta_version`,
  `crear_pedido`, `ver_pedido`).
- Precios y totales los calcula el servidor; lo que envíe el navegador se ignora.
- Cada negocio solo ve y edita lo suyo (RLS por `negocio_id`), incluidas sus fotos
  (carpeta propia en Storage).
- Un negocio no puede cambiar su slug, activarse, ni darse permisos.
- Anti-spam: máx. 3 pedidos por celular cada 10 min por negocio.
- El seguimiento nunca muestra el teléfono ni la dirección del cliente.
- CSP estricta, sin scripts inline, todo texto escapado.

## Ahorro del plan gratis de Supabase

| Recurso | Cómo se ahorra |
|---|---|
| **Egress** | La carta queda en el navegador; al volver solo se consulta la *versión* (unos bytes). Fotos comprimidas a WebP ~30 KB con caché de 1 año. El panel pide solo los pedidos que cambiaron. El seguimiento responde "sin cambios" y se vuelve más lento si nada cambia. |
| **Database size** | Pedidos de más de 120 días se borran solos. Límite de 300 platos y 40 categorías por negocio. |
| **Monthly active users** | Los clientes **no** inician sesión: solo cuentan dueños y personal. |
| **File storage** | Fotos máx. 300 KB (normalmente ~30 KB); al cambiar o borrar una foto se elimina la anterior. |
| **Log ingestion / query** | Pocas peticiones: sin tiempo real permanente, consultas espaciadas y pausa cuando la pestaña no está visible. |

## Pruebas realizadas

- 71 pruebas de SQL (PostgreSQL real): instalación nueva, re-ejecución, migración v1 → v2,
  aislamiento entre negocios, Storage, límites, suspensión y vencimiento.
- 44 pruebas en navegador (Chrome): carta, carrito, pedido, delivery, panel, foto,
  plataforma, alta de negocio, enlace corto, intento de acceso a otro negocio, móvil.

## Aviso de marca

El logo de Antojitos al Paso usa un personaje con derechos de autor de terceros.
Para vender la plataforma, usa logos propios de cada cliente.
