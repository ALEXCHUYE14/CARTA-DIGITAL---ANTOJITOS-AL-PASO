# Antojitos al Paso · Carta Digital

Carta web con carrito, delivery (S/ 3.00 editable), panel de administrador (stock, precios, pedidos)
y seguimiento del pedido en vivo para el cliente.

## Páginas
| Archivo | Para quién | Qué hace |
|---|---|---|
| `index.html` | Clientes | Carta con fotos, carrito, delivery/recojo, confirmación con código y aviso por WhatsApp |
| `seguimiento.html` | Clientes | Línea de tiempo del pedido, repartidor asignado y botón para llamarlo. Se actualiza sola |
| `admin.html` | Dueño / cajero | Pedidos en vivo (con sonido), cambio de estado, asignar repartidor, stock y precios, abrir/cerrar tienda, costo de delivery |

## Dos modos de funcionamiento
1. **Modo demo** (por defecto, `js/config.js` vacío): todo se guarda en el navegador. Sirve para
   mostrar el producto a un cliente: abre `index.html` y `admin.html` en dos pestañas y verás cómo
   se sincronizan. **No sirve para producción** (cada celular tendría su propio stock).
2. **Modo producción (Supabase, gratis)**: stock, pedidos y seguimiento compartidos en tiempo real.

## Poner en producción (≈10 minutos)
1. Crea un proyecto en https://supabase.com.
2. **SQL Editor** → pega todo `supabase/schema.sql` → **Run**.
3. **Authentication → Users → Add user**: correo + contraseña fuerte (marca *Auto confirm*).
4. En el SQL Editor (cambia el correo):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin@tunegocio.com'
   on conflict do nothing;
   ```
5. **Authentication → Sign In / Providers**: desactiva *Allow new users to sign up*.
6. **Project Settings → API**: copia la *Project URL* y la *anon / publishable key* en `js/config.js`.
   ⚠ Nunca pongas la *service_role key* en el código.
7. Sube la carpeta a **Vercel** o **Netlify** (sitio estático, sin build). `vercel.json` y `_headers`
   ya incluyen las cabeceras de seguridad (CSP, anti-iframe, etc.).

## Seguridad (resumen)
- El **servidor calcula precios y total**: el cliente no puede manipular precios ni el delivery.
- El público solo puede leer la carta, crear pedidos y ver **un** pedido por su código
  (sin dirección ni teléfono). No puede listar pedidos.
- Solo los usuarios de la tabla `admins` pueden cambiar stock, precios, ajustes y estados.
  Incluso el admin solo puede editar columnas permitidas (no puede alterar totales de pedidos).
- Todo texto se escapa antes de mostrarse (anti-XSS) y la CSP bloquea scripts externos.
- Anti-spam: máximo 3 pedidos por celular cada 10 minutos.
- Si el servidor no responde, el cliente puede enviar su pedido igual por WhatsApp (plan B).

## Cómo editar
- **Precios, stock, etiquetas, delivery, abrir/cerrar**: desde `admin.html`.
- **Teléfono, dirección, métodos de pago, logo**: `js/data.js` (`NEGOCIO`).
- **Agregar un plato nuevo**: añádelo en `js/data.js` y en `supabase/schema.sql` (mismo `id`),
  y ejecuta el `insert` en Supabase. Foto en `img/` (800×600, `.webp`).
- **Colores**: variables al inicio de `css/styles.css`.

## Estructura
```
index.html  seguimiento.html  admin.html
css/styles.css
js/config.js   ← URL y clave pública de Supabase (vacío = modo demo)
js/data.js     ← datos del negocio y carta base
js/common.js   ← utilidades compartidas (escape, dinero, validación, estados)
js/store.js    ← capa de datos (Supabase REST o demo)
js/app.js      ← carta y carrito
js/track.js    ← seguimiento del pedido
js/admin.js    ← panel de administración
supabase/schema.sql  ← base de datos, seguridad (RLS) y funciones
img/           ← fotos de los platos y logo
vercel.json, _headers, robots.txt
```

Desarrollado por **MAFC SOFTWARE EIRL**
