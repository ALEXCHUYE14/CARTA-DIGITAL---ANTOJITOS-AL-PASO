-- =====================================================================
--  CARTA DIGITAL MULTI-NEGOCIO · v2  (Supabase / PostgreSQL)
--  Ejecuta TODO este archivo en Supabase → SQL Editor → Run.
--  Es idempotente: puedes volver a ejecutarlo sin perder datos.
--  Si existe la versión 1 (una sola carta), la migra automáticamente
--  como el negocio "antojitos" y guarda las tablas viejas como v1_*.
--
--  Seguridad:
--   * El público (anon) NO accede a tablas: solo a 4 funciones
--     (carta_publica, carta_version, crear_pedido, ver_pedido).
--   * Precios y totales los calcula el servidor.
--   * Cada negocio solo ve y edita lo suyo (RLS por negocio_id).
--   * Solo los "plataforma_admins" crean, suspenden o renuevan negocios.
--
--  Ahorro de recursos (plan gratis):
--   * carta_version() devuelve pocos bytes: la carta completa solo se
--     descarga cuando cambia (el navegador la guarda en caché).
--   * Los pedidos de más de 120 días se borran solos.
--   * Límites por negocio: 40 categorías, 300 platos.
--   * Fotos: bucket "media" público, máx. 300 KB, solo imágenes.
-- =====================================================================

-- ---------- 0. MIGRACIÓN DESDE v1 ----------
do $$
begin
  if to_regclass('public.productos') is not null and not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'productos' and column_name = 'negocio_id') then
    alter table public.productos rename to v1_productos;
    alter table public.ajustes   rename to v1_ajustes;
    alter table public.pedidos   rename to v1_pedidos;
    alter table public.admins    rename to v1_admins;
    alter index if exists public.productos_pkey       rename to v1_productos_pkey;
    alter index if exists public.ajustes_pkey         rename to v1_ajustes_pkey;
    alter index if exists public.pedidos_pkey         rename to v1_pedidos_pkey;
    alter index if exists public.pedidos_codigo_key   rename to v1_pedidos_codigo_key;
    alter index if exists public.pedidos_creado_idx   rename to v1_pedidos_creado_idx;
    alter index if exists public.pedidos_telefono_idx rename to v1_pedidos_telefono_idx;
    alter index if exists public.admins_pkey          rename to v1_admins_pkey;
    alter sequence if exists public.pedidos_id_seq    rename to v1_pedidos_id_seq;
    drop trigger if exists pedidos_antes_update on public.v1_pedidos;
    drop function if exists public.crear_pedido(jsonb, text, text, text, text, text, text);
    drop function if exists public.ver_pedido(text);
    drop function if exists public.es_admin() cascade;
    revoke all on public.v1_productos, public.v1_ajustes, public.v1_pedidos, public.v1_admins from anon, authenticated;
  end if;
end $$;

-- ---------- 1. TABLAS ----------
create table if not exists public.plataforma_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists public.negocios (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  nombre         text not null check (char_length(nombre) between 2 and 60),
  eslogan        text not null default '' check (char_length(eslogan) <= 120),
  whatsapp       text not null default '' check (whatsapp ~ '^(9[0-9]{8})?$'),
  direccion      text not null default '' check (char_length(direccion) <= 150),
  ciudad         text not null default '' check (char_length(ciudad) <= 60),
  horario        text not null default '' check (char_length(horario) <= 120),
  logo           text not null default '' check (logo    ~ '^(img/[a-z0-9._-]+|[0-9a-f-]{36}/[a-z0-9._-]+)?$'),
  portada        text not null default '' check (portada ~ '^(img/[a-z0-9._-]+|[0-9a-f-]{36}/[a-z0-9._-]+)?$'),
  color1         text not null default '#ffd400' check (color1 ~ '^#[0-9a-fA-F]{6}$'),
  color2         text not null default '#e3161b' check (color2 ~ '^#[0-9a-fA-F]{6}$'),
  costo_delivery numeric(6,2) not null default 0 check (costo_delivery between 0 and 100),
  delivery_activo boolean not null default true,
  recojo_activo   boolean not null default true,
  metodos_pago   text[] not null default '{Efectivo,Yape,Plin}'
                 check (cardinality(metodos_pago) between 1 and 5
                        and metodos_pago <@ array['Efectivo','Yape','Plin','Tarjeta','Transferencia']::text[]),
  tienda_abierta boolean not null default true,
  mensaje        text not null default '' check (char_length(mensaje) <= 200),
  activo         boolean not null default true,
  vence          date,
  version        timestamptz not null default now(),
  creado         timestamptz not null default now(),
  constraint negocios_algun_tipo check (delivery_activo or recojo_activo)
);

create table if not exists public.miembros (
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  rol        text not null default 'owner' check (rol in ('owner','staff')),
  primary key (negocio_id, user_id)
);
create index if not exists miembros_user_idx on public.miembros (user_id);

create table if not exists public.categorias (
  id         bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nombre     text not null check (char_length(nombre) between 1 and 40),
  icono      text not null default 'plato' check (icono ~ '^[a-z0-9-]{2,24}$'),
  orden      int  not null default 0 check (orden between 0 and 9999),
  unique (id, negocio_id)
);
create index if not exists categorias_negocio_idx on public.categorias (negocio_id, orden);

create table if not exists public.productos (
  id           bigint generated always as identity primary key,
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  categoria_id bigint not null,
  nombre       text not null check (char_length(nombre) between 1 and 80),
  descripcion  text not null default '' check (char_length(descripcion) <= 300),
  precio       numeric(8,2) not null check (precio >= 0 and precio <= 9999),
  icono        text not null default 'plato' check (icono ~ '^[a-z0-9-]{2,24}$'),
  img          text not null default '' check (img ~ '^(img/[a-z0-9._-]+|[0-9a-f-]{36}/[a-z0-9._-]+)?$'),
  tag          text not null default '' check (tag in ('','top','hot','new')),
  disponible   boolean not null default true,
  orden        int not null default 0 check (orden between 0 and 9999),
  foreign key (categoria_id, negocio_id) references public.categorias (id, negocio_id)
);
create index if not exists productos_negocio_idx on public.productos (negocio_id, orden);
create index if not exists productos_categoria_idx on public.productos (categoria_id, negocio_id);

-- Horario de atención (hora de Perú). Formato: {"1":[["11:00","15:00"],["18:00","02:00"]], ... "7":[...]}
--  1 = lunes … 7 = domingo; hasta 2 turnos por día; un turno puede pasar la medianoche.
--  {} = sin horario automático (solo cuenta el interruptor "tienda abierta"). Día ausente = cerrado.
create or replace function public.horarios_validos(h jsonb)
returns boolean language plpgsql immutable as $$
declare k text; v jsonb; r jsonb;
begin
  if h is null or jsonb_typeof(h) <> 'object' then return false; end if;
  for k, v in select key, value from jsonb_each(h) loop
    if k !~ '^[1-7]$' or jsonb_typeof(v) <> 'array' or jsonb_array_length(v) not between 1 and 2 then return false; end if;
    for r in select value from jsonb_array_elements(v) loop
      if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) <> 2
         or coalesce(r->>0, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or coalesce(r->>1, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or r->>0 = r->>1 then return false; end if;
    end loop;
  end loop;
  return true;
end $$;

-- ¿La hora t está dentro del rango? (soporta rangos que cruzan la medianoche)
create or replace function public.en_rango(t time, desde time, hasta time)
returns boolean language sql immutable as $$
  select case when desde < hasta then t >= desde and t < hasta else t >= desde or t < hasta end;
$$;

create or replace function public.hora_local()
returns timestamp language sql stable as $$ select now() at time zone 'America/Lima' $$;

create or replace function public.abierto_ahora(h jsonb)
returns boolean language plpgsql stable as $$
declare
  l  timestamp := public.hora_local();
  d  int := extract(isodow from l)::int;
  ay int := case when d = 1 then 7 else d - 1 end;
  t  time := l::time;
  r  jsonb;
begin
  if h is null or h = '{}'::jsonb then return true; end if;
  for r in select value from jsonb_array_elements(coalesce(h->(d::text), '[]')) loop
    if (r->>0)::time < (r->>1)::time then
      if t >= (r->>0)::time and t < (r->>1)::time then return true; end if;
    elsif t >= (r->>0)::time then return true;                       -- turno que empieza hoy y pasa la medianoche
    end if;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(h->(ay::text), '[]')) loop
    if (r->>0)::time > (r->>1)::time and t < (r->>1)::time then return true; end if;   -- turno de ayer que sigue
  end loop;
  return false;
end $$;

alter table public.negocios add column if not exists horarios jsonb not null default '{}'::jsonb;
alter table public.negocios drop constraint if exists negocios_horarios_ok;
alter table public.negocios add constraint negocios_horarios_ok check (public.horarios_validos(horarios));

-- Categorías con franja horaria (ej.: Desayunos 07:00–11:00). Sin franja = todo el día.
alter table public.categorias add column if not exists hora_desde time;
alter table public.categorias add column if not exists hora_hasta time;
alter table public.categorias drop constraint if exists categorias_franja_ok;
alter table public.categorias add constraint categorias_franja_ok
  check ((hora_desde is null) = (hora_hasta is null) and (hora_desde is null or hora_desde <> hora_hasta));

-- Extras y variantes del plato. Formato:
--  [{"nombre":"Tamaño","min":1,"max":1,"items":[{"nombre":"Personal","precio":0},{"nombre":"Familiar","precio":10}]}]
--  min = cuántas debe elegir como mínimo (0 = opcional), max = máximo. Hasta 6 grupos × 12 opciones.
create or replace function public.opciones_validas(o jsonb)
returns boolean language plpgsql immutable as $$
declare g jsonb; it jsonb; n int;
begin
  if o is null or jsonb_typeof(o) <> 'array' or jsonb_array_length(o) > 6 then return false; end if;
  for g in select value from jsonb_array_elements(o) loop
    if jsonb_typeof(g) <> 'object' or jsonb_typeof(g->'nombre') <> 'string'
       or char_length(btrim(g->>'nombre')) not between 1 and 40
       or jsonb_typeof(g->'items') <> 'array'
       or coalesce(g->>'min', '') !~ '^[0-9]{1,2}$' or coalesce(g->>'max', '') !~ '^[0-9]{1,2}$' then
      return false;
    end if;
    n := jsonb_array_length(g->'items');
    if n not between 1 and 12 or (g->>'max')::int not between 1 and n
       or (g->>'min')::int > (g->>'max')::int then return false; end if;
    for it in select value from jsonb_array_elements(g->'items') loop
      if jsonb_typeof(it) <> 'object' or jsonb_typeof(it->'nombre') <> 'string'
         or char_length(btrim(it->>'nombre')) not between 1 and 40
         or jsonb_typeof(it->'precio') <> 'number'
         or (it->>'precio')::numeric not between 0 and 999
         or (it->>'precio')::numeric <> round((it->>'precio')::numeric, 2) then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end $$;
alter table public.productos add column if not exists opciones jsonb not null default '[]'::jsonb;
alter table public.productos drop constraint if exists productos_opciones_ok;
alter table public.productos add constraint productos_opciones_ok check (public.opciones_validas(opciones));

create table if not exists public.pedidos (
  id                  bigint generated always as identity primary key,
  negocio_id          uuid not null references public.negocios(id) on delete cascade,
  codigo              text not null unique check (codigo ~ '^[0-9A-F]{10}$'),
  creado              timestamptz not null default now(),
  actualizado         timestamptz not null default now(),
  tipo                text not null check (tipo in ('delivery','recojo')),
  nombre              text not null check (char_length(nombre) between 2 and 60),
  telefono            text not null check (telefono ~ '^9[0-9]{8}$'),
  direccion           text not null default '' check (char_length(direccion) <= 200),
  nota                text not null default '' check (char_length(nota) <= 300),
  pago                text not null check (pago in ('Efectivo','Yape','Plin','Tarjeta','Transferencia')),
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
create index if not exists pedidos_negocio_creado_idx on public.pedidos (negocio_id, creado desc);
create index if not exists pedidos_negocio_act_idx    on public.pedidos (negocio_id, actualizado);
create index if not exists pedidos_negocio_tel_idx    on public.pedidos (negocio_id, telefono, creado desc);
create index if not exists pedidos_negocio_estado_idx on public.pedidos (negocio_id, estado, creado desc);

-- Números que el negocio bloqueó (pedidos de broma)
create table if not exists public.bloqueados (
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  telefono   text not null check (telefono ~ '^9[0-9]{8}$'),
  creado     timestamptz not null default now(),
  primary key (negocio_id, telefono)
);

-- Anti-spam por conexión: solo una huella cifrada de la IP (nunca la IP), se borra en 1 día
create table if not exists public.pedido_intentos (
  origen text not null check (char_length(origen) = 32),
  creado timestamptz not null default now()
);
create index if not exists pedido_intentos_idx on public.pedido_intentos (origen, creado desc);

-- Sal secreta para la huella (nadie puede leerla desde la API)
create table if not exists public.secreto_interno (
  id  int primary key default 1 check (id = 1),
  sal text not null default encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex')
);
insert into public.secreto_interno (id) values (1) on conflict do nothing;

-- ---------- 2. FUNCIONES DE APOYO ----------
create or replace function public.es_plataforma()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plataforma_admins where user_id = auth.uid());
$$;

create or replace function public.es_miembro(p_negocio uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_negocio is not null and (
    exists (select 1 from public.miembros where negocio_id = p_negocio and user_id = auth.uid())
    or public.es_plataforma());
$$;

create or replace function public.texto_a_uuid(t text)
returns uuid language plpgsql immutable as $$
begin
  return t::uuid;
exception when others then
  return null;
end $$;

-- "version" cambia con cualquier cambio de la carta → los clientes refrescan su caché
create or replace function public.negocios_antes_update()
returns trigger language plpgsql set search_path = public as $$
begin
  new.version := now();
  return new;
end $$;
drop trigger if exists negocios_antes_update on public.negocios;
create trigger negocios_antes_update before update on public.negocios
  for each row execute function public.negocios_antes_update();

create or replace function public.carta_tocar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.negocios set version = now()
   where id = case when tg_op = 'DELETE' then old.negocio_id else new.negocio_id end;
  return null;
end $$;
drop trigger if exists categorias_tocar on public.categorias;
create trigger categorias_tocar after insert or update or delete on public.categorias
  for each row execute function public.carta_tocar();
drop trigger if exists productos_tocar on public.productos;
create trigger productos_tocar after insert or update or delete on public.productos
  for each row execute function public.carta_tocar();

-- Límites por negocio (protegen el tamaño de la base de datos)
create or replace function public.limite_carta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'productos'
     and (select count(*) from public.productos where negocio_id = new.negocio_id) >= 300 then
    raise exception 'LIMITE_PRODUCTOS';
  elsif tg_table_name = 'categorias'
     and (select count(*) from public.categorias where negocio_id = new.negocio_id) >= 40 then
    raise exception 'LIMITE_CATEGORIAS';
  end if;
  return new;
end $$;
drop trigger if exists productos_limite on public.productos;
create trigger productos_limite before insert on public.productos
  for each row execute function public.limite_carta();
drop trigger if exists categorias_limite on public.categorias;
create trigger categorias_limite before insert on public.categorias
  for each row execute function public.limite_carta();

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

-- Máx. 500 números bloqueados por negocio
create or replace function public.limite_bloqueados()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.bloqueados where negocio_id = new.negocio_id) >= 500 then
    raise exception 'LIMITE_BLOQUEADOS';
  end if;
  return new;
end $$;
drop trigger if exists bloqueados_limite on public.bloqueados;
create trigger bloqueados_limite before insert on public.bloqueados
  for each row execute function public.limite_bloqueados();

-- ---------- 3. FUNCIONES PÚBLICAS (anon) ----------
create or replace function public.negocio_operativo(n public.negocios)
returns boolean language sql immutable as $$
  select n.activo and (n.vence is null or n.vence >= current_date);
$$;

-- Toda la carta en UNA sola petición
create or replace function public.carta_publica(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when n.id is null then null
    when not public.negocio_operativo(n) then jsonb_build_object('suspendido', true, 'nombre', n.nombre)
    else jsonb_build_object(
      'version', n.version::text,
      'negocio', jsonb_build_object(
        'slug', n.slug, 'nombre', n.nombre, 'eslogan', n.eslogan, 'whatsapp', n.whatsapp,
        'direccion', n.direccion, 'ciudad', n.ciudad, 'horario', n.horario, 'logo', n.logo,
        'portada', n.portada, 'color1', n.color1, 'color2', n.color2,
        'costo_delivery', n.costo_delivery, 'delivery_activo', n.delivery_activo,
        'recojo_activo', n.recojo_activo, 'metodos_pago', n.metodos_pago,
        'tienda_abierta', n.tienda_abierta, 'mensaje', n.mensaje)
        || case when n.horarios <> '{}'::jsonb then jsonb_build_object('horarios', n.horarios) else '{}'::jsonb end,
      'categorias', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'icono', c.icono)
                         || case when c.hora_desde is not null then jsonb_build_object(
                              'desde', to_char(c.hora_desde, 'HH24:MI'), 'hasta', to_char(c.hora_hasta, 'HH24:MI')) else '{}'::jsonb end
                         order by c.orden, c.id)
        from public.categorias c where c.negocio_id = n.id), '[]'::jsonb),
      'productos', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'cat', p.categoria_id, 'nombre', p.nombre,
                         'desc', p.descripcion, 'precio', p.precio, 'icono', p.icono, 'img', p.img,
                         'tag', p.tag, 'disponible', p.disponible)
                         || case when p.opciones <> '[]'::jsonb then jsonb_build_object('op', p.opciones) else '{}'::jsonb end
                         order by p.orden, p.id)
        from public.productos p where p.negocio_id = n.id), '[]'::jsonb))
  end
  from (select 1) uno
  left join public.negocios n on n.slug = lower(btrim(coalesce(p_slug, '')));
$$;

-- Pocos bytes: el navegador solo descarga la carta si cambió
create or replace function public.carta_version(p_slug text)
returns text language sql stable security definer set search_path = public as $$
  select case when public.negocio_operativo(n) then n.version::text else 'suspendido' end
  from public.negocios n where n.slug = lower(btrim(coalesce(p_slug, '')));
$$;

create or replace function public.crear_pedido(
  p_slug text, p_items jsonb, p_tipo text, p_nombre text, p_telefono text,
  p_direccion text, p_nota text, p_pago text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_neg     public.negocios%rowtype;
  v_prod    public.productos%rowtype;
  v_item    jsonb;
  v_id      bigint;
  v_qty     int;
  v_firmas  text[] := '{}';
  v_op      jsonb;
  v_par     jsonb;
  v_g       int;
  v_i       int;
  v_k       int;
  v_keys    int[];
  v_grp     jsonb;
  v_opt     jsonb;
  v_unit    numeric(10,2);
  v_etq     jsonb;
  v_nota_l  text;
  v_linea   jsonb;
  v_lineas  jsonb := '[]'::jsonb;
  v_sub     numeric(10,2) := 0;
  v_envio   numeric(6,2)  := 0;
  v_unid    int := 0;
  v_codigo  text;
  v_hdr     jsonb;
  v_ip      text;
  v_origen  text;
begin
  select * into v_neg from public.negocios where slug = lower(btrim(coalesce(p_slug, '')));
  if not found then raise exception 'NEGOCIO_NO_EXISTE'; end if;
  if not public.negocio_operativo(v_neg) then raise exception 'NEGOCIO_SUSPENDIDO'; end if;
  if not v_neg.tienda_abierta then raise exception 'TIENDA_CERRADA'; end if;
  if not public.abierto_ahora(v_neg.horarios) then raise exception 'FUERA_DE_HORARIO'; end if;

  p_tipo      := lower(btrim(coalesce(p_tipo, '')));
  p_nombre    := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  p_telefono  := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  p_direccion := btrim(coalesce(p_direccion, ''));
  p_nota      := btrim(coalesce(p_nota, ''));
  p_pago      := btrim(coalesce(p_pago, ''));
  if p_telefono ~ '^51[0-9]{9}$' then p_telefono := substr(p_telefono, 3); end if;

  if p_tipo not in ('delivery','recojo')
     or (p_tipo = 'delivery' and not v_neg.delivery_activo)
     or (p_tipo = 'recojo' and not v_neg.recojo_activo)      then raise exception 'TIPO_INVALIDO'; end if;
  if char_length(p_nombre) not between 2 and 60               then raise exception 'NOMBRE_INVALIDO'; end if;
  if p_telefono !~ '^9[0-9]{8}$'                              then raise exception 'TELEFONO_INVALIDO'; end if;
  if p_tipo = 'delivery' and char_length(p_direccion) not between 5 and 200 then raise exception 'DIRECCION_INVALIDA'; end if;
  if p_tipo = 'recojo' then p_direccion := ''; end if;
  if char_length(p_nota) > 300                                then raise exception 'NOTA_LARGA'; end if;
  if not (p_pago = any(v_neg.metodos_pago))                   then raise exception 'PAGO_INVALIDO'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30      then raise exception 'ITEMS_INVALIDOS'; end if;

  -- Anti-spam 1: número bloqueado por el negocio (mensaje genérico, no revela el bloqueo)
  if exists (select 1 from public.bloqueados where negocio_id = v_neg.id and telefono = p_telefono) then
    raise exception 'PEDIDO_RECHAZADO';
  end if;

  -- Anti-spam 2: máx. 3 pedidos por celular cada 10 min en el mismo negocio
  if (select count(*) from public.pedidos
       where negocio_id = v_neg.id and telefono = p_telefono
         and creado > now() - interval '10 minutes') >= 3 then
    raise exception 'DEMASIADOS_PEDIDOS';
  end if;

  -- Anti-spam 3: por conexión (aunque cambien de número). Cloudflare fija cf-connecting-ip.
  begin
    v_hdr := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip  := btrim(coalesce(nullif(v_hdr->>'cf-connecting-ip', ''),
                            split_part(coalesce(v_hdr->>'x-forwarded-for', ''), ',', 1)));
  exception when others then v_ip := '';
  end;
  if coalesce(v_ip, '') <> '' then
    v_origen := substr(encode(sha256(convert_to(
                  (select sal from public.secreto_interno where id = 1) || '|' || v_ip, 'UTF8')), 'hex'), 1, 32);
    if (select count(*) from public.pedido_intentos
         where origen = v_origen and creado > now() - interval '10 minutes') >= 6
       or (select count(*) from public.pedido_intentos
         where origen = v_origen and creado > now() - interval '1 hour') >= 15 then
      raise exception 'DEMASIADOS_PEDIDOS';
    end if;
  end if;

  -- Anti-spam 4: si hay demasiados pedidos sin atender, el negocio no se inunda
  if (select count(*) from public.pedidos
       where negocio_id = v_neg.id and estado = 'recibido'
         and creado > now() - interval '3 hours') >= 30 then
    raise exception 'NEGOCIO_SATURADO';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'id', '')  !~ '^[0-9]{1,12}$'
       or coalesce(v_item->>'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'ITEMS_INVALIDOS';
    end if;
    v_id  := (v_item->>'id')::bigint;
    v_qty := (v_item->>'qty')::int;
    if v_qty not between 1 and 50 then raise exception 'ITEMS_INVALIDOS'; end if;

    select * into v_prod from public.productos where id = v_id and negocio_id = v_neg.id;
    if not found then raise exception 'PRODUCTO_NO_EXISTE'; end if;
    if not v_prod.disponible then raise exception 'AGOTADO:%', v_prod.nombre; end if;
    if exists (select 1 from public.categorias c
                where c.id = v_prod.categoria_id and c.hora_desde is not null
                  and not public.en_rango(public.hora_local()::time, c.hora_desde, c.hora_hasta)) then
      raise exception 'FUERA_DE_HORARIO_PLATO:%', v_prod.nombre;
    end if;

    -- Nota del plato ("sin cebolla")
    if v_item ? 'nota' and jsonb_typeof(v_item->'nota') <> 'string' then raise exception 'ITEMS_INVALIDOS'; end if;
    v_nota_l := btrim(regexp_replace(coalesce(v_item->>'nota', ''), '\s+', ' ', 'g'));
    if char_length(v_nota_l) > 80 then raise exception 'NOTA_LARGA'; end if;

    -- Opciones elegidas: [[grupo, opción], ...] → se validan contra la carta y se cobran aquí
    v_op := coalesce(v_item->'op', '[]'::jsonb);
    if jsonb_typeof(v_op) <> 'array' or jsonb_array_length(v_op) > 72 then raise exception 'ITEMS_INVALIDOS'; end if;
    v_keys := '{}';
    for v_par in select value from jsonb_array_elements(v_op) loop
      if jsonb_typeof(v_par) <> 'array' or jsonb_array_length(v_par) <> 2
         or coalesce(v_par->>0, '') !~ '^[0-9]{1,2}$' or coalesce(v_par->>1, '') !~ '^[0-9]{1,2}$' then
        raise exception 'OPCIONES_INVALIDAS:%', v_prod.nombre;
      end if;
      v_g := (v_par->>0)::int; v_i := (v_par->>1)::int;
      if v_prod.opciones->v_g is null or v_prod.opciones->v_g->'items'->v_i is null
         or (v_g * 100 + v_i) = any(v_keys) then
        raise exception 'OPCIONES_INVALIDAS:%', v_prod.nombre;
      end if;
      v_keys := v_keys || (v_g * 100 + v_i);
    end loop;
    for v_g in 0 .. jsonb_array_length(v_prod.opciones) - 1 loop
      v_grp := v_prod.opciones->v_g;
      v_k := (select count(*) from unnest(v_keys) k where k / 100 = v_g);
      if v_k < (v_grp->>'min')::int or v_k > (v_grp->>'max')::int then
        raise exception 'OPCIONES_INVALIDAS:%', v_prod.nombre;
      end if;
    end loop;
    v_unit := v_prod.precio;
    v_etq  := '[]'::jsonb;
    for v_k in select k from unnest(v_keys) k order by k loop
      v_grp := v_prod.opciones->(v_k / 100);
      v_opt := v_grp->'items'->(v_k % 100);
      v_unit := v_unit + (v_opt->>'precio')::numeric;
      v_etq  := v_etq || to_jsonb((v_grp->>'nombre') || ': ' || (v_opt->>'nombre'));
    end loop;

    -- La misma combinación no puede repetirse en dos líneas
    if (v_id::text || '|' || array_to_string(array(select unnest(v_keys) order by 1), ',') || '|' || lower(v_nota_l)) = any(v_firmas) then
      raise exception 'ITEMS_INVALIDOS';
    end if;
    v_firmas := v_firmas || (v_id::text || '|' || array_to_string(array(select unnest(v_keys) order by 1), ',') || '|' || lower(v_nota_l));

    v_linea := jsonb_build_object('id', v_id, 'nombre', v_prod.nombre, 'precio', v_unit, 'qty', v_qty);
    if jsonb_array_length(v_etq) > 0 then v_linea := v_linea || jsonb_build_object('opciones', v_etq); end if;
    if v_nota_l <> '' then v_linea := v_linea || jsonb_build_object('nota', v_nota_l); end if;
    v_lineas := v_lineas || jsonb_build_array(v_linea);
    v_sub  := v_sub + v_unit * v_qty;
    v_unid := v_unid + v_qty;
  end loop;
  if v_unid > 100 then raise exception 'ITEMS_INVALIDOS'; end if;

  if p_tipo = 'delivery' then v_envio := v_neg.costo_delivery; end if;

  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from public.pedidos where codigo = v_codigo);
  end loop;

  insert into public.pedidos (negocio_id, codigo, tipo, nombre, telefono, direccion, nota, pago, items,
                              subtotal, costo_delivery, total, historial)
  values (v_neg.id, v_codigo, p_tipo, p_nombre, p_telefono, p_direccion, p_nota, p_pago, v_lineas,
          v_sub, v_envio, v_sub + v_envio,
          jsonb_build_array(jsonb_build_object('estado', 'recibido', 'at', now())));

  if v_origen is not null then
    insert into public.pedido_intentos (origen) values (v_origen);
  end if;

  -- Limpieza ocasional de pedidos antiguos e intentos (ahorra espacio en la base de datos)
  if random() < 0.05 then
    delete from public.pedidos where negocio_id = v_neg.id and creado < now() - interval '120 days';
    delete from public.pedido_intentos where creado < now() - interval '1 day';
  end if;

  return jsonb_build_object('codigo', v_codigo, 'items', v_lineas, 'subtotal', v_sub,
                            'costo_delivery', v_envio, 'total', v_sub + v_envio,
                            'tipo', p_tipo, 'nombre', p_nombre, 'telefono', p_telefono,
                            'direccion', p_direccion, 'nota', p_nota, 'pago', p_pago);
end $$;

-- Seguimiento público. Con p_desde: si no hubo cambios devuelve {"sin_cambios":true} (pocos bytes)
create or replace function public.ver_pedido(p_codigo text, p_desde timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when p_desde is not null and pe.actualizado <= p_desde then jsonb_build_object('sin_cambios', true)
    else jsonb_build_object(
      'codigo', pe.codigo, 'creado', pe.creado, 'actualizado', pe.actualizado, 'tipo', pe.tipo,
      'nombre', split_part(pe.nombre, ' ', 1), 'items', pe.items, 'subtotal', pe.subtotal,
      'costo_delivery', pe.costo_delivery, 'total', pe.total, 'pago', pe.pago, 'estado', pe.estado,
      'repartidor_nombre', pe.repartidor_nombre, 'repartidor_telefono', pe.repartidor_telefono,
      'historial', pe.historial,
      'negocio', jsonb_build_object('nombre', n.nombre, 'slug', n.slug, 'whatsapp', n.whatsapp,
                                    'logo', n.logo, 'color1', n.color1, 'color2', n.color2))
  end
  from public.pedidos pe join public.negocios n on n.id = pe.negocio_id
  where coalesce(p_codigo, '') ~* '^\s*[0-9a-f]{10}\s*$'
    and pe.codigo = upper(btrim(p_codigo));
$$;

-- ---------- 4. FUNCIONES DEL PANEL ----------
create or replace function public.mis_negocios()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'slug', n.slug, 'nombre', n.nombre,
         'activo', n.activo, 'vence', n.vence) order by n.nombre), '[]'::jsonb)
  from public.negocios n
  where auth.uid() is not null
    and (public.es_plataforma()
         or exists (select 1 from public.miembros m where m.negocio_id = n.id and m.user_id = auth.uid()));
$$;

-- Solo plataforma: listado con dueños y actividad
create or replace function public.plataforma_negocios()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_plataforma() then raise exception 'PERMISO'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'activo', n.activo, 'vence', n.vence,
      'creado', n.creado,
      'miembros', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'rol', m.rol))
                   from public.miembros m join auth.users u on u.id = m.user_id
                   where m.negocio_id = n.id), '[]'::jsonb),
      'pedidos_30d', (select count(*) from public.pedidos p
                      where p.negocio_id = n.id and p.creado > now() - interval '30 days'),
      'productos', (select count(*) from public.productos p where p.negocio_id = n.id)
    ) order by n.creado desc)
    from public.negocios n), '[]'::jsonb);
end $$;

create or replace function public.crear_negocio(p_slug text, p_nombre text, p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_id uuid;
begin
  if not public.es_plataforma() then raise exception 'PERMISO'; end if;
  p_slug := lower(btrim(coalesce(p_slug, '')));
  if p_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
     or p_slug in ('admin','api','plataforma','seguimiento','img','js','css','www') then
    raise exception 'SLUG_INVALIDO';
  end if;
  if exists (select 1 from public.negocios where slug = p_slug) then raise exception 'SLUG_EN_USO'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(coalesce(p_email, '')));
  if v_user is null then raise exception 'USUARIO_NO_EXISTE'; end if;
  insert into public.negocios (slug, nombre) values (p_slug, btrim(p_nombre)) returning id into v_id;
  insert into public.miembros (negocio_id, user_id, rol) values (v_id, v_user, 'owner');
  insert into public.categorias (negocio_id, nombre, icono, orden) values (v_id, 'Platos', 'plato', 1);
  return v_id;
end $$;

create or replace function public.estado_negocio(p_id uuid, p_activo boolean, p_vence date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_plataforma() then raise exception 'PERMISO'; end if;
  update public.negocios set activo = coalesce(p_activo, activo), vence = p_vence where id = p_id;
  if not found then raise exception 'NEGOCIO_NO_EXISTE'; end if;
end $$;

create or replace function public.asignar_miembro(p_negocio uuid, p_email text, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.es_plataforma() then raise exception 'PERMISO'; end if;
  if p_rol not in ('owner','staff') then raise exception 'ROL_INVALIDO'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(coalesce(p_email, '')));
  if v_user is null then raise exception 'USUARIO_NO_EXISTE'; end if;
  insert into public.miembros (negocio_id, user_id, rol) values (p_negocio, v_user, p_rol)
  on conflict (negocio_id, user_id) do update set rol = excluded.rol;
end $$;

-- ---------- 5. PERMISOS (mínimo privilegio) ----------
revoke all on public.negocios, public.categorias, public.productos, public.pedidos,
              public.miembros, public.plataforma_admins, public.bloqueados,
              public.pedido_intentos, public.secreto_interno from anon, authenticated;

grant select on public.negocios to authenticated;
grant update (nombre, eslogan, whatsapp, direccion, ciudad, horario, logo, portada, color1, color2,
              costo_delivery, delivery_activo, recojo_activo, metodos_pago, tienda_abierta, mensaje, horarios)
  on public.negocios to authenticated;
grant select, delete on public.categorias to authenticated;
grant insert (negocio_id, nombre, icono, orden, hora_desde, hora_hasta) on public.categorias to authenticated;
grant update (nombre, icono, orden, hora_desde, hora_hasta) on public.categorias to authenticated;
grant select, delete on public.productos to authenticated;
grant insert (negocio_id, categoria_id, nombre, descripcion, precio, icono, img, tag, disponible, orden, opciones)
  on public.productos to authenticated;
grant update (categoria_id, nombre, descripcion, precio, icono, img, tag, disponible, orden, opciones)
  on public.productos to authenticated;
grant select on public.pedidos to authenticated;
grant update (estado, repartidor_nombre, repartidor_telefono) on public.pedidos to authenticated;
grant select on public.miembros, public.plataforma_admins to authenticated;
grant select, delete on public.bloqueados to authenticated;
grant insert (negocio_id, telefono) on public.bloqueados to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'es_plataforma()', 'es_miembro(uuid)', 'texto_a_uuid(text)', 'negocio_operativo(public.negocios)',
    'carta_publica(text)', 'carta_version(text)', 'opciones_validas(jsonb)', 'horarios_validos(jsonb)',
    'en_rango(time, time, time)', 'hora_local()', 'abierto_ahora(jsonb)',
    'crear_pedido(text, jsonb, text, text, text, text, text, text)', 'ver_pedido(text, timestamptz)',
    'mis_negocios()', 'plataforma_negocios()', 'crear_negocio(text, text, text)',
    'estado_negocio(uuid, boolean, date)', 'asignar_miembro(uuid, text, text)',
    'negocios_antes_update()', 'carta_tocar()', 'limite_carta()', 'pedidos_antes_update()',
    'limite_bloqueados()']
  loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.carta_publica(text), public.carta_version(text),
  public.crear_pedido(text, jsonb, text, text, text, text, text, text),
  public.ver_pedido(text, timestamptz) to anon, authenticated;
grant execute on function public.es_plataforma(), public.es_miembro(uuid), public.texto_a_uuid(text),
  public.opciones_validas(jsonb), public.horarios_validos(jsonb),
  public.mis_negocios(), public.plataforma_negocios(), public.crear_negocio(text, text, text),
  public.estado_negocio(uuid, boolean, date), public.asignar_miembro(uuid, text, text)
  to authenticated;

-- ---------- 6. RLS ----------
alter table public.negocios          enable row level security;
alter table public.categorias        enable row level security;
alter table public.productos         enable row level security;
alter table public.pedidos           enable row level security;
alter table public.miembros          enable row level security;
alter table public.plataforma_admins enable row level security;
alter table public.bloqueados        enable row level security;
alter table public.pedido_intentos   enable row level security;   -- sin políticas: nadie desde la API
alter table public.secreto_interno   enable row level security;   -- sin políticas: nadie desde la API

drop policy if exists bloqueados_todo on public.bloqueados;
create policy bloqueados_todo on public.bloqueados for all to authenticated
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists negocios_leer on public.negocios;
drop policy if exists negocios_editar on public.negocios;
create policy negocios_leer   on public.negocios for select to authenticated using (public.es_miembro(id));
create policy negocios_editar on public.negocios for update to authenticated
  using (public.es_miembro(id)) with check (public.es_miembro(id));

drop policy if exists categorias_todo on public.categorias;
create policy categorias_todo on public.categorias for all to authenticated
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists productos_todo on public.productos;
create policy productos_todo on public.productos for all to authenticated
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists pedidos_leer on public.pedidos;
drop policy if exists pedidos_editar on public.pedidos;
create policy pedidos_leer   on public.pedidos for select to authenticated using (public.es_miembro(negocio_id));
create policy pedidos_editar on public.pedidos for update to authenticated
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists miembros_leer on public.miembros;
create policy miembros_leer on public.miembros for select to authenticated
  using (user_id = auth.uid() or public.es_plataforma());

drop policy if exists plataforma_leer on public.plataforma_admins;
create policy plataforma_leer on public.plataforma_admins for select to authenticated using (user_id = auth.uid());

-- ---------- 7. FOTOS (Supabase Storage) ----------
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('media', 'media', true, 307200, array['image/webp','image/jpeg','image/png'])
  on conflict (id) do update set public = true, file_size_limit = 307200,
                                 allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists media_leer    on storage.objects;
  drop policy if exists media_subir   on storage.objects;
  drop policy if exists media_editar  on storage.objects;
  drop policy if exists media_borrar  on storage.objects;
  -- Cada negocio solo puede tocar archivos dentro de su carpeta "<negocio_id>/..."
  create policy media_leer on storage.objects for select to authenticated
    using (bucket_id = 'media' and public.es_miembro(public.texto_a_uuid((storage.foldername(name))[1])));
  create policy media_subir on storage.objects for insert to authenticated
    with check (bucket_id = 'media' and public.es_miembro(public.texto_a_uuid((storage.foldername(name))[1])));
  create policy media_editar on storage.objects for update to authenticated
    using (bucket_id = 'media' and public.es_miembro(public.texto_a_uuid((storage.foldername(name))[1])));
  create policy media_borrar on storage.objects for delete to authenticated
    using (bucket_id = 'media' and public.es_miembro(public.texto_a_uuid((storage.foldername(name))[1])));
end $$;

-- ---------- 8. NEGOCIO INICIAL "antojitos" (migra v1 si existe) ----------
do $$
declare v_neg uuid; v_brasa bigint; v_fast bigint; v_beb bigint;
begin
  if exists (select 1 from public.negocios where slug = 'antojitos') then return; end if;

  insert into public.negocios (slug, nombre, eslogan, whatsapp, direccion, ciudad, horario, logo, portada,
                               costo_delivery, color1, color2)
  values ('antojitos', 'Antojitos al Paso', 'Pollo a la brasa & Fast Food', '982936262', 'Jr. Zepita #349',
          'Catacaos, Piura', 'Todos los días · consulta horario por WhatsApp', 'img/logo.webp',
          'img/pollo-entero.webp', 3.00, '#ffd400', '#e3161b')
  returning id into v_neg;

  insert into public.categorias (negocio_id, nombre, icono, orden) values (v_neg, 'Pollo a la Brasa', 'pollo-entero', 1) returning id into v_brasa;
  insert into public.categorias (negocio_id, nombre, icono, orden) values (v_neg, 'Fast Food', 'hamburguesa', 2) returning id into v_fast;
  insert into public.categorias (negocio_id, nombre, icono, orden) values (v_neg, 'Bebidas', 'refresco', 3) returning id into v_beb;

  if to_regclass('public.v1_productos') is not null then
    update public.negocios n set costo_delivery = a.costo_delivery, tienda_abierta = a.tienda_abierta, mensaje = a.mensaje
      from public.v1_ajustes a where n.id = v_neg and a.id = 1;

    insert into public.productos (negocio_id, categoria_id, nombre, descripcion, precio, icono, img, tag, disponible, orden)
    select v_neg,
           case v.cat when 'brasa' then v_brasa when 'fast' then v_fast else v_beb end,
           v.nombre, v.descripcion, v.precio,
           case v.id when 1 then 'pollo-entero' when 2 then 'pollo-entero' when 3 then 'presa' when 4 then 'presa'
                     when 5 then 'combo' when 6 then 'broaster' when 7 then 'filete' when 8 then 'brocheta'
                     when 9 then 'alitas' when 10 then 'hamburguesa' when 11 then 'salchipapa' when 12 then 'sopa'
                     when 13 then 'arroz' when 14 then 'huevo' when 15 then 'refresco' when 16 then 'jarra'
                     else 'plato' end,
           v.img, v.tag, v.disponible, v.orden
      from public.v1_productos v order by v.orden, v.id;

    insert into public.pedidos (negocio_id, codigo, creado, actualizado, tipo, nombre, telefono, direccion, nota, pago,
                                items, subtotal, costo_delivery, total, estado, repartidor_nombre, repartidor_telefono, historial)
    select v_neg, codigo, creado, actualizado, tipo, nombre, telefono, direccion, nota, pago,
           items, subtotal, costo_delivery, total, estado, repartidor_nombre, repartidor_telefono, historial
      from public.v1_pedidos
    on conflict (codigo) do nothing;

    insert into public.miembros (negocio_id, user_id, rol) select v_neg, user_id, 'owner' from public.v1_admins
    on conflict do nothing;
    insert into public.plataforma_admins (user_id) select user_id from public.v1_admins
    on conflict do nothing;
  else
    insert into public.productos (negocio_id, categoria_id, nombre, descripcion, precio, icono, img, tag, orden) values
     (v_neg, v_brasa, 'Pollo Entero', 'Pollo entero a la brasa, dorado al carbón, con papas y ensalada. Ideal para compartir.', 57.00, 'pollo-entero', 'img/pollo-entero.webp', 'top', 1),
     (v_neg, v_brasa, '1/2 Pollo', 'Medio pollo a la brasa jugoso por dentro y crocante por fuera.', 30.00, 'pollo-entero', 'img/pollo-entero.webp', '', 2),
     (v_neg, v_brasa, '1/4 de Pollo', 'Cuarto de pollo a la brasa con papas y ensalada. La porción perfecta para uno.', 16.00, 'presa', 'img/cuarto-pollo.webp', 'top', 3),
     (v_neg, v_brasa, '1/8 de Pollo', 'Octavo de pollo a la brasa para un antojo rápido.', 11.00, 'presa', 'img/cuarto-pollo.webp', '', 4),
     (v_neg, v_brasa, 'Mostrito', 'El clásico combinado: pollo a la brasa con chaufa y papas. ¡Un monstruo de sabor!', 12.00, 'combo', 'img/mostrito.webp', 'top', 5),
     (v_neg, v_fast, 'Pollo Broaster', 'Pollo apanado y frito, extra crocante, con papas y ensalada.', 10.00, 'broaster', 'img/broaster.webp', '', 6),
     (v_neg, v_fast, 'Pollo a la Plancha', 'Filete de pollo a la plancha con arroz, papas y ensalada.', 10.00, 'filete', 'img/pollo-plancha.webp', '', 7),
     (v_neg, v_fast, 'Mollejitas', 'Mollejitas doradas y sazonadas al estilo de la casa, con papas.', 10.00, 'brocheta', 'img/mollejitas.webp', '', 8),
     (v_neg, v_fast, 'Alitas Picantes', 'Alitas bañadas en salsa picante con papas. Para los valientes.', 16.00, 'alitas', 'img/alitas.webp', 'hot', 9),
     (v_neg, v_fast, 'Hamburguesa', 'Hamburguesa clásica con queso, lechuga y tomate.', 6.50, 'hamburguesa', 'img/hamburguesa.webp', '', 10),
     (v_neg, v_fast, 'Salchipapa', 'Papas fritas con hot dog y tus cremas favoritas.', 7.50, 'salchipapa', 'img/salchipapa.webp', 'top', 11),
     (v_neg, v_fast, 'Aguadito', 'Caldito verde reconfortante, como en casa.', 4.50, 'sopa', 'img/aguadito.webp', '', 12),
     (v_neg, v_fast, 'Salchichaufa', 'Arroz chaufa salteado al wok con hot dog y papas.', 9.00, 'arroz', 'img/salchichaufa.webp', '', 13),
     (v_neg, v_fast, 'Pollo a la Plancha a lo Pobre', 'Pollo a la plancha con huevo frito, plátano, arroz y papas.', 13.00, 'huevo', 'img/plancha-pobre.webp', 'new', 14),
     (v_neg, v_beb, 'Refresco de Maracuyá', 'Refresco natural de maracuyá bien heladito.', 6.50, 'refresco', 'img/maracuya.webp', '', 15),
     (v_neg, v_beb, 'Refresco de Cebada', 'Refresco tradicional de cebada con limón, bien heladito.', 6.50, 'jarra', 'img/cebada.webp', '', 16);
  end if;
end $$;

-- =====================================================================
--  ADMINISTRADOR DE LA PLATAFORMA (tú). Si migraste desde v1, tu usuario
--  admin ya quedó como dueño de la plataforma. Si no:
--    insert into public.plataforma_admins (user_id)
--    select id from auth.users where email = 'tu@correo.com' on conflict do nothing;
--
--  NUEVO NEGOCIO: crea su usuario en Authentication → Users (Auto confirm)
--  y luego usa plataforma.html (o: select crear_negocio('slug','Nombre','correo');)
--  Desactiva "Allow new users to sign up" en Authentication.
-- =====================================================================
