-- BIJ — esquema de Supabase (Postgres).
-- Se pega una sola vez en el editor SQL del proyecto.
-- Solo las cuentas listadas en "miembros" (Bertha y Diego) pueden leer o escribir.

create table if not exists miembros (
  email text primary key,
  nombre text not null
);

create or replace function es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  telefono text not null check (telefono ~ '^\+\d{8,15}$'),
  direccion text not null check (length(trim(direccion)) > 0),
  acceso text default '',
  mascotas text default '',
  notas text default '',
  idioma text not null check (idioma in ('fr', 'en', 'es')),
  canal text not null check (canal in ('sms', 'whatsapp')),
  dificultad text not null default 'mediana' check (dificultad in ('facil', 'mediana', 'dificil')),
  tamano text check (tamano in ('pequena', 'mediana', 'grande')),
  pisos int check (pisos > 0),
  precio numeric(8,2) check (precio > 0),
  activo boolean not null default true,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

-- Regla de cada cliente. cada_semanas = 0 → una sola vez (la fecha es "desde").
create table if not exists horarios (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id) on delete cascade,
  cada_semanas int not null check (cada_semanas between 0 and 12),
  desde date not null,
  hasta date check (hasta is null or hasta >= desde - 1),
  hora time not null,
  flexible boolean not null default false,
  -- Los horarios fijos van de lunes a viernes; nada el domingo.
  check (cada_semanas = 0 or extract(isodow from desde) between 1 and 5),
  check (extract(isodow from desde) <> 7)
);

-- Estado y cambios de una fecha concreta. Sin fila = pendiente.
create table if not exists citas_estado (
  horario_id uuid not null references horarios(id) on delete cascade,
  fecha_original date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'confirmada', 'hecha', 'cancelada')),
  nueva_fecha date check (nueva_fecha is null or extract(isodow from nueva_fecha) <> 7),
  nueva_hora time,
  hecha_en timestamptz,
  actualizado timestamptz not null default now(),
  primary key (horario_id, fecha_original),
  check ((estado = 'hecha') = (hecha_en is not null))
);

create table if not exists dias_libres (
  id uuid primary key default gen_random_uuid(),
  desde date not null,
  hasta date not null check (hasta >= desde),
  motivo text default ''
);

-- Fase 2: suscripciones de notificaciones de cada teléfono.
create table if not exists dispositivos (
  endpoint text primary key,
  email text not null,
  suscripcion jsonb not null,
  creado timestamptz not null default now()
);

create index if not exists horarios_cliente on horarios(cliente_id);
create index if not exists estado_nueva_fecha on citas_estado(nueva_fecha) where nueva_fecha is not null;

-- Reglas de acceso: todo cerrado salvo para los miembros.
alter table miembros enable row level security;
alter table clientes enable row level security;
alter table horarios enable row level security;
alter table citas_estado enable row level security;
alter table dias_libres enable row level security;
alter table dispositivos enable row level security;

create policy miembros_leen on miembros for select using (es_miembro());
create policy solo_miembros on clientes for all using (es_miembro()) with check (es_miembro());
create policy solo_miembros on horarios for all using (es_miembro()) with check (es_miembro());
create policy solo_miembros on citas_estado for all using (es_miembro()) with check (es_miembro());
create policy solo_miembros on dias_libres for all using (es_miembro()) with check (es_miembro());
create policy su_dispositivo on dispositivos for all
  using (es_miembro() and lower(email) = lower(auth.jwt() ->> 'email'))
  with check (es_miembro() and lower(email) = lower(auth.jwt() ->> 'email'));

-- Al final, con los correos reales:
-- insert into miembros (email, nombre) values ('correo-de-bertha@…', 'Bertha'), ('correo-de-diego@…', 'Diego');

-- Tiempo real: la app se actualiza sola cuando otra persona cambia algo.
do $$ declare t text; begin
  foreach t in array array['clientes','horarios','citas_estado','dias_libres'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
