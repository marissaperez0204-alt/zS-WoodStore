-- zS WoodStore Supabase schema
-- Run this file in Supabase Dashboard > SQL Editor before deploying the app.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  username text,
  rol text not null default 'usuario',
  fecha_creacion timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  caracteristicas text not null default '',
  codigo text not null,
  precio numeric(12,2) not null default 0,
  proveedor text not null default '',
  stock integer not null default 0,
  imagen text not null default '',
  tipo_perfil text not null default '',
  dimensiones text not null default '',
  peso_por_pie numeric(12,4) not null default 0,
  material text not null default '',
  precio_por_pie numeric(12,2) not null default 0,
  precio_por_bundle numeric(12,2) not null default 0,
  codigo_interno text not null default '',
  categoria text not null default '',
  disponible boolean not null default true,
  especificaciones text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.proveedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  empresa text not null,
  telefono text not null default '',
  email text not null default '',
  rfc text not null default '',
  pais text not null default '',
  direccion text not null default '',
  tipo_material text not null default '',
  tiempo_entrega text not null default '',
  costo_promedio numeric(12,2) not null default 0,
  calidad text not null default '',
  contacto_compras text not null default '',
  telefono_compras text not null default '',
  email_compras text not null default '',
  horario_atencion text not null default '',
  metodos_pago text not null default '',
  requisitos_minimos text not null default '',
  historial_compras integer not null default 0,
  ultima_compra date,
  calificacion integer not null default 0 check (calificacion between 0 and 5),
  notas text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  empresa text not null default '',
  telefono text not null default '',
  email text not null default '',
  direccion text not null default '',
  direccion_entrega_frecuente text not null default '',
  contacto_preferido text not null default '',
  preferencias_envio text not null default '',
  historial_envios integer not null default 0,
  ultima_fecha_envio date,
  total_envios integer not null default 0,
  notas_especiales text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shipment_tallies (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  cliente text not null default '',
  barrote text not null default '',
  millorder text not null default '',
  total_pzs integer not null default 0,
  total_lf numeric(14,2) not null default 0,
  total_bundles integer not null default 0,
  total_propacks integer not null default 0,
  patrones_count integer not null default 0,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cotizaciones (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nombre text not null default '',
  cliente_empresa text not null default '',
  productos jsonb not null default '[]'::jsonb,
  total numeric(14,2) not null default 0,
  fecha timestamptz not null default now(),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada', 'rechazada')),
  shipment_tally_id uuid references public.shipment_tallies(id) on delete set null,
  mill_order text not null default '',
  origen text not null default '',
  destino text not null default '',
  metodo_envio text not null default '',
  tiempo_entrega_estimado text not null default '',
  costo_envio numeric(12,2) not null default 0,
  subtotal_materiales numeric(14,2) not null default 0,
  costo_manejo numeric(12,2) not null default 0,
  impuestos numeric(12,2) not null default 0,
  notas text not null default '',
  vigencia text not null default '',
  contacto text not null default '',
  telefono text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_productos_nombre on public.productos(nombre);
create index if not exists idx_productos_codigo on public.productos(codigo);
create index if not exists idx_proveedores_empresa on public.proveedores(empresa);
create index if not exists idx_clientes_nombre on public.clientes(nombre);
create index if not exists idx_cotizaciones_fecha on public.cotizaciones(fecha desc);
create index if not exists idx_shipment_tallies_fecha on public.shipment_tallies(fecha desc);

drop trigger if exists trg_usuarios_updated_at on public.usuarios;
create trigger trg_usuarios_updated_at before update on public.usuarios
for each row execute function public.set_updated_at();

drop trigger if exists trg_productos_updated_at on public.productos;
create trigger trg_productos_updated_at before update on public.productos
for each row execute function public.set_updated_at();

drop trigger if exists trg_proveedores_updated_at on public.proveedores;
create trigger trg_proveedores_updated_at before update on public.proveedores
for each row execute function public.set_updated_at();

drop trigger if exists trg_clientes_updated_at on public.clientes;
create trigger trg_clientes_updated_at before update on public.clientes
for each row execute function public.set_updated_at();

drop trigger if exists trg_cotizaciones_updated_at on public.cotizaciones;
create trigger trg_cotizaciones_updated_at before update on public.cotizaciones
for each row execute function public.set_updated_at();

drop trigger if exists trg_shipment_tallies_updated_at on public.shipment_tallies;
create trigger trg_shipment_tallies_updated_at before update on public.shipment_tallies
for each row execute function public.set_updated_at();

alter table public.usuarios enable row level security;
alter table public.productos enable row level security;
alter table public.proveedores enable row level security;
alter table public.clientes enable row level security;
alter table public.cotizaciones enable row level security;
alter table public.shipment_tallies enable row level security;

drop policy if exists "Usuarios ven su perfil" on public.usuarios;
create policy "Usuarios ven su perfil"
on public.usuarios for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Usuarios actualizan su perfil" on public.usuarios;
create policy "Usuarios actualizan su perfil"
on public.usuarios for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Usuarios crean su perfil" on public.usuarios;
create policy "Usuarios crean su perfil"
on public.usuarios for insert
to authenticated
with check ((select auth.uid()) = id);

drop policy if exists "Authenticated CRUD productos" on public.productos;
create policy "Authenticated CRUD productos"
on public.productos for all
to authenticated
using (true)
with check (true);

drop policy if exists "Authenticated CRUD proveedores" on public.proveedores;
create policy "Authenticated CRUD proveedores"
on public.proveedores for all
to authenticated
using (true)
with check (true);

drop policy if exists "Authenticated CRUD clientes" on public.clientes;
create policy "Authenticated CRUD clientes"
on public.clientes for all
to authenticated
using (true)
with check (true);

drop policy if exists "Authenticated CRUD cotizaciones" on public.cotizaciones;
create policy "Authenticated CRUD cotizaciones"
on public.cotizaciones for all
to authenticated
using (true)
with check (true);

drop policy if exists "Authenticated CRUD shipment_tallies" on public.shipment_tallies;
create policy "Authenticated CRUD shipment_tallies"
on public.shipment_tallies for all
to authenticated
using (true)
with check (true);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.productos to authenticated;
grant select, insert, update, delete on public.proveedores to authenticated;
grant select, insert, update, delete on public.clientes to authenticated;
grant select, insert, update, delete on public.cotizaciones to authenticated;
grant select, insert, update, delete on public.shipment_tallies to authenticated;
grant select, insert, update on public.usuarios to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.usuarios (id, email, username, rol)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'rol', 'usuario')
  )
  on conflict (id) do update set
    email = excluded.email,
    username = excluded.username,
    rol = excluded.rol,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
