-- ============================================================================
--  Deshace 01_permisos_por_rol.sql y deja las reglas como estaban en schema.sql.
--  No modifica usuarios ni datos.
-- ============================================================================
begin;

drop policy if exists "Rol lee productos" on public.productos;
drop policy if exists "Rol crea productos" on public.productos;
drop policy if exists "Rol edita productos" on public.productos;
drop policy if exists "Rol borra productos" on public.productos;
drop policy if exists "Rol accede proveedores" on public.proveedores;
drop policy if exists "Rol accede clientes" on public.clientes;
drop policy if exists "Rol accede cotizaciones" on public.cotizaciones;
drop policy if exists "Rol accede shipment_tallies" on public.shipment_tallies;

drop policy if exists "Authenticated CRUD productos" on public.productos;
create policy "Authenticated CRUD productos" on public.productos for all to authenticated using (true) with check (true);
drop policy if exists "Authenticated CRUD proveedores" on public.proveedores;
create policy "Authenticated CRUD proveedores" on public.proveedores for all to authenticated using (true) with check (true);
drop policy if exists "Authenticated CRUD clientes" on public.clientes;
create policy "Authenticated CRUD clientes" on public.clientes for all to authenticated using (true) with check (true);
drop policy if exists "Authenticated CRUD cotizaciones" on public.cotizaciones;
create policy "Authenticated CRUD cotizaciones" on public.cotizaciones for all to authenticated using (true) with check (true);
drop policy if exists "Authenticated CRUD shipment_tallies" on public.shipment_tallies;
create policy "Authenticated CRUD shipment_tallies" on public.shipment_tallies for all to authenticated using (true) with check (true);

do $$
begin
  if to_regclass('public.notificaciones') is not null then
    execute 'drop policy if exists "Rol accede notificaciones" on public.notificaciones';
    execute 'drop policy if exists "Authenticated CRUD notificaciones" on public.notificaciones';
    execute 'create policy "Authenticated CRUD notificaciones" on public.notificaciones for all to authenticated using (true) with check (true)';
  end if;
end;
$$;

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

drop function if exists public.rol_actual();
-- (los permisos quitados a "anon" no se restauran: la app nunca usa acceso sin sesion)

commit;
