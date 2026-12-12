-- =====================================================================
--  ANTOJITOS AL PASO · Base de datos (Supabase / PostgreSQL)
--  Ejecuta TODO este archivo en Supabase → SQL Editor → Run.
--  Es seguro volver a ejecutarlo (idempotente).
--
--  Seguridad:
--   * El público (anon) SOLO puede: leer la carta y ajustes, crear
--     pedidos con crear_pedido() y consultar UN pedido por su código
--     con ver_pedido(). No puede listar pedidos ni ver direcciones.
--   * Los precios y el total los calcula el servidor: el cliente no
--     puede manipular precios ni el costo de delivery.
--   * Solo los usuarios registrados en la tabla "admins" pueden
--     cambiar stock, precios, ajustes y estados de pedidos.
-- =====================================================================

-- ---------- TABLAS ----------
create table if not exists public.productos (
  id          int primary key,
  cat         text not null check (cat in ('brasa','fast','bebidas')),
  nombre      text not null check (char_length(nombre) between 1 and 80),
  descripcion text not null default '' check (char_length(descripcion) <= 300),
  precio      numeric(8,2) not null check (precio >= 0 and precio <= 9999),
  emoji       text not null default '🍽️' check (char_length(emoji) <= 16),
  img         text not null default '' check (img ~ '^(img/[a-z0-9._-]+)?$'),
  tag         text not null default '' check (tag in ('','top','hot','new')),
  disponible  boolean not null default true,
  orden       int not null default 0
);

create table if not exists public.ajustes (
  id             int primary key default 1 check (id = 1),
  tienda_abierta boolean not null default true,
  costo_delivery numeric(6,2) not null default 3.00 check (costo_delivery between 0 and 100),
  mensaje        text not null default '' check (char_length(mensaje) <= 200)
);
insert into public.ajustes (id) values (1) on conflict (id) do nothing;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  creado  timestamptz not null default now()
);

create table if not exists public.pedidos (
  id                  bigint generated always as identity primary key,
  codigo              text not null unique check (codigo ~ '^[0-9A-F]{10}$'),
  creado              timestamptz not null default now(),
  actualizado         timestamptz not null default now(),
  tipo                text not null check (tipo in ('delivery','recojo')),
  nombre              text not null check (char_length(nombre) between 2 and 60),
  telefono            text not null check (telefono ~ '^9[0-9]{8}$'),
  direccion           text not null default '' check (char_length(direccion) <= 200),
  nota                text not null default '' check (char_length(nota) <= 300),
  pago                text not null check (pago in ('Efectivo','Yape','Plin')),
  items               jsonb not null,
  subtotal            numeric(10,2) not null check (subtotal >= 0),
  costo_delivery      numeric(6,2)  not null default 0 check (costo_delivery >= 0),
  total               numeric(10,2) not null check (total >= 0),
  estado              text not null default 'recibido'
                      check (estado in ('recibido','confirmado','preparando','listo','en_camino','entregado','cancelado')),
  repartidor_nombre   text not null default '' check (char_length(repartidor_nombre) <= 60),
  repartidor_telefono text not null default '' check (repartidor_telefono ~ '^([0-9]{9})?$'),
  historial           jsonb not null default '[]'::jsonb
);
create index if not exists pedidos_creado_idx   on public.pedidos (creado desc);
create index if not exists pedidos_telefono_idx on public.pedidos (telefono, creado desc);

-- ---------- CARTA INICIAL ----------
insert into public.productos (id, cat, nombre, descripcion, precio, emoji, img, tag, orden) values
 (1 ,'brasa'  ,'Pollo Entero','Pollo entero a la brasa, dorado al carbón, con papas y ensalada. Ideal para compartir.',57.00,'🍗','img/pollo-entero.webp','top',1),
 (2 ,'brasa'  ,'1/2 Pollo','Medio pollo a la brasa jugoso por dentro y crocante por fuera.',30.00,'🍗','img/pollo-entero.webp','',2),
 (3 ,'brasa'  ,'1/4 de Pollo','Cuarto de pollo a la brasa con papas y ensalada. La porción perfecta para uno.',16.00,'🍗','img/cuarto-pollo.webp','top',3),
 (4 ,'brasa'  ,'1/8 de Pollo','Octavo de pollo a la brasa para un antojo rápido.',11.00,'🍗','img/cuarto-pollo.webp','',4),
 (5 ,'brasa'  ,'Mostrito','El clásico combinado: pollo a la brasa con chaufa y papas. ¡Un monstruo de sabor!',12.00,'🍱','img/mostrito.webp','top',5),
 (6 ,'fast'   ,'Pollo Broaster','Pollo apanado y frito, extra crocante, con papas y ensalada.',10.00,'🍗','img/broaster.webp','',6),
 (7 ,'fast'   ,'Pollo a la Plancha','Filete de pollo a la plancha con arroz, papas y ensalada.',10.00,'🥩','img/pollo-plancha.webp','',7),
 (8 ,'fast'   ,'Mollejitas','Mollejitas doradas y sazonadas al estilo de la casa, con papas.',10.00,'🍢','img/mollejitas.webp','',8),
 (9 ,'fast'   ,'Alitas Picantes','Alitas bañadas en salsa picante con papas. Para los valientes.',16.00,'🌶️','img/alitas.webp','hot',9),
 (10,'fast'   ,'Hamburguesa','Hamburguesa clásica con queso, lechuga y tomate.',6.50,'🍔','img/hamburguesa.webp','',10),
 (11,'fast'   ,'Salchipapa','Papas fritas con hot dog y tus cremas favoritas.',7.50,'🍟','img/salchipapa.webp','top',11),
 (12,'fast'   ,'Aguadito','Caldito verde reconfortante, como en casa.',4.50,'🍲','img/aguadito.webp','',12),
 (13,'fast'   ,'Salchichaufa','Arroz chaufa salteado al wok con hot dog y papas.',9.00,'🍛','img/salchichaufa.webp','',13),
 (14,'fast'   ,'Pollo a la Plancha a lo Pobre','Pollo a la plancha con huevo frito, plátano, arroz y papas.',13.00,'🍳','img/plancha-pobre.webp','new',14),
 (15,'bebidas','Refresco de Maracuyá','Refresco natural de maracuyá bien heladito.',6.50,'🥤','img/maracuya.webp','',15),
 (16,'bebidas','Refresco de Cebada','Refresco tradicional de cebada con limón, bien heladito.',6.50,'🧋','img/cebada.webp','',16)
on conflict (id) do nothing;

-- ---------- FUNCIONES ----------
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Registra cada cambio de estado en el historial (para la línea de tiempo del cliente)
create or replace function public.pedidos_antes_update()
returns trigger language plpgsql set search_path = public as $$
begin
  new.actualizado := now();
  if new.estado is distinct from old.estado then
    new.historial := coalesce(old.historial, '[]'::jsonb)
                     || jsonb_build_array(jsonb_build_object('estado', new.estado, 'at', now()));
  end if;
  return new;
end $$;

drop trigger if exists pedidos_antes_update on public.pedidos;
create trigger pedidos_antes_update before update on public.pedidos
  for each row execute function public.pedidos_antes_update();

-- Crear pedido: valida TODO en el servidor y calcula precios reales
create or replace function public.crear_pedido(
  p_items jsonb, p_tipo text, p_nombre text, p_telefono text,
  p_direccion text, p_nota text, p_pago text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_aj      public.ajustes%rowtype;
  v_prod    public.productos%rowtype;
  v_item    jsonb;
  v_id      int;
  v_qty     int;
  v_ids     int[] := '{}';
  v_lineas  jsonb := '[]'::jsonb;
  v_sub     numeric(10,2) := 0;
  v_envio   numeric(6,2)  := 0;
  v_unid    int := 0;
  v_codigo  text;
begin
  select * into v_aj from public.ajustes where id = 1;
  if not found or not v_aj.tienda_abierta then
    raise exception 'TIENDA_CERRADA';
  end if;

  p_tipo      := lower(btrim(coalesce(p_tipo, '')));
  p_nombre    := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  p_telefono  := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  p_direccion := btrim(coalesce(p_direccion, ''));
  p_nota      := btrim(coalesce(p_nota, ''));
  p_pago      := btrim(coalesce(p_pago, ''));
  if p_telefono ~ '^51[0-9]{9}$' then p_telefono := substr(p_telefono, 3); end if;

  if p_tipo not in ('delivery','recojo')            then raise exception 'TIPO_INVALIDO'; end if;
  if char_length(p_nombre) not between 2 and 60     then raise exception 'NOMBRE_INVALIDO'; end if;
  if p_telefono !~ '^9[0-9]{8}$'                    then raise exception 'TELEFONO_INVALIDO'; end if;
  if p_tipo = 'delivery' and char_length(p_direccion) not between 5 and 200 then raise exception 'DIRECCION_INVALIDA'; end if;
  if p_tipo = 'recojo' then p_direccion := ''; end if;
  if char_length(p_nota) > 300                      then raise exception 'NOTA_LARGA'; end if;
  if p_pago not in ('Efectivo','Yape','Plin')       then raise exception 'PAGO_INVALIDO'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'ITEMS_INVALIDOS'; end if;

  -- Anti-spam básico: máx. 3 pedidos por teléfono cada 10 minutos
  if (select count(*) from public.pedidos
       where telefono = p_telefono and creado > now() - interval '10 minutes') >= 3 then
    raise exception 'DEMASIADOS_PEDIDOS';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'id', '')  !~ '^[0-9]{1,6}$'
       or coalesce(v_item->>'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'ITEMS_INVALIDOS';
    end if;
    v_id  := (v_item->>'id')::int;
    v_qty := (v_item->>'qty')::int;
    if v_qty not between 1 and 50 or v_id = any(v_ids) then raise exception 'ITEMS_INVALIDOS'; end if;
    v_ids := v_ids || v_id;

    select * into v_prod from public.productos where id = v_id;
    if not found then raise exception 'PRODUCTO_NO_EXISTE'; end if;
    if not v_prod.disponible then raise exception 'AGOTADO:%', v_prod.nombre; end if;

    v_lineas := v_lineas || jsonb_build_array(jsonb_build_object(
      'id', v_id, 'nombre', v_prod.nombre, 'emoji', v_prod.emoji, 'precio', v_prod.precio, 'qty', v_qty));
    v_sub  := v_sub + v_prod.precio * v_qty;
    v_unid := v_unid + v_qty;
  end loop;
  if v_unid > 100 then raise exception 'ITEMS_INVALIDOS'; end if;

  if p_tipo = 'delivery' then v_envio := v_aj.costo_delivery; end if;

  -- Código aleatorio criptográfico (40 bits) para el seguimiento
  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from public.pedidos where codigo = v_codigo);
  end loop;

  insert into public.pedidos (codigo, tipo, nombre, telefono, direccion, nota, pago, items,
                              subtotal, costo_delivery, total, historial)
  values (v_codigo, p_tipo, p_nombre, p_telefono, p_direccion, p_nota, p_pago, v_lineas,
          v_sub, v_envio, v_sub + v_envio,
          jsonb_build_array(jsonb_build_object('estado', 'recibido', 'at', now())));

  return jsonb_build_object('codigo', v_codigo, 'items', v_lineas, 'subtotal', v_sub,
                            'costo_delivery', v_envio, 'total', v_sub + v_envio,
                            'tipo', p_tipo, 'nombre', p_nombre, 'telefono', p_telefono,
                            'direccion', p_direccion, 'nota', p_nota, 'pago', p_pago);
end $$;

-- Seguimiento público: solo datos NO sensibles de UN pedido (sin dirección ni teléfono del cliente)
create or replace function public.ver_pedido(p_codigo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'codigo', codigo, 'creado', creado, 'actualizado', actualizado, 'tipo', tipo,
    'nombre', split_part(nombre, ' ', 1), 'items', items, 'subtotal', subtotal,
    'costo_delivery', costo_delivery, 'total', total, 'pago', pago, 'estado', estado,
    'repartidor_nombre', repartidor_nombre, 'repartidor_telefono', repartidor_telefono,
    'historial', historial)
  from public.pedidos
  where coalesce(p_codigo, '') ~* '^\s*[0-9a-f]{10}\s*$'
    and codigo = upper(btrim(p_codigo));
$$;

-- ---------- PERMISOS (mínimo privilegio) ----------
revoke all on public.productos, public.ajustes, public.pedidos, public.admins from anon, authenticated;

grant select on public.productos, public.ajustes to anon, authenticated;
grant update (precio, disponible, tag) on public.productos to authenticated;
grant update (tienda_abierta, costo_delivery, mensaje) on public.ajustes to authenticated;
grant select on public.pedidos to authenticated;
grant update (estado, repartidor_nombre, repartidor_telefono) on public.pedidos to authenticated;
grant select on public.admins to authenticated;

revoke execute on function public.es_admin() from public, anon, authenticated;
revoke execute on function public.crear_pedido(jsonb, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.ver_pedido(text) from public, anon, authenticated;
revoke execute on function public.pedidos_antes_update() from public, anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;
grant execute on function public.crear_pedido(jsonb, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.ver_pedido(text) to anon, authenticated;

-- ---------- RLS ----------
alter table public.productos enable row level security;
alter table public.ajustes   enable row level security;
alter table public.pedidos   enable row level security;
alter table public.admins    enable row level security;

drop policy if exists productos_leer   on public.productos;
drop policy if exists productos_editar on public.productos;
create policy productos_leer   on public.productos for select to anon, authenticated using (true);
create policy productos_editar on public.productos for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists ajustes_leer   on public.ajustes;
drop policy if exists ajustes_editar on public.ajustes;
create policy ajustes_leer   on public.ajustes for select to anon, authenticated using (true);
create policy ajustes_editar on public.ajustes for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists pedidos_admin_leer   on public.pedidos;
drop policy if exists pedidos_admin_editar on public.pedidos;
create policy pedidos_admin_leer   on public.pedidos for select to authenticated using (public.es_admin());
create policy pedidos_admin_editar on public.pedidos for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists admins_propio on public.admins;
create policy admins_propio on public.admins for select to authenticated using (user_id = auth.uid());

-- =====================================================================
--  CREAR EL ADMINISTRADOR (una sola vez):
--   1) Authentication → Users → "Add user" → email + contraseña fuerte
--      (marca "Auto confirm user").
--   2) Ejecuta (cambiando el correo):
--        insert into public.admins (user_id)
--        select id from auth.users where email = 'admin@tunegocio.com'
--        on conflict do nothing;
--   3) Authentication → Sign In / Providers → desactiva
--      "Allow new users to sign up".
-- =====================================================================
