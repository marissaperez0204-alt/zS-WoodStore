-- ============================================================================
--  zS WoodStore - Seguridad en la base de datos por rol
-- ============================================================================
--  Que hace:
--   * Cada tabla solo se puede leer/modificar con el rol correcto
--     (las mismas reglas que src/app/services/permisos.config.ts).
--   * Nadie puede cambiarse su propio rol, ni elegirlo al registrarse.
--   * Los visitantes sin sesion (anon) no tienen acceso a ninguna tabla.
--
--  Que NO hace:
--   * No modifica, borra ni crea usuarios. No cambia ningun rol existente.
--   * No toca datos de productos, clientes, proveedores, cotizaciones ni embarques.
--
--  Como aplicarlo:
--   1. Primero asigna los roles en Table Editor > usuarios > rol
--      (admin, ventas, almacen, usuario). Quien no tenga rol asignado queda como 'usuario'.
--   2. Supabase > SQL Editor > pegar este archivo completo > Run.
--   Para deshacerlo: 99_deshacer_permisos_por_rol.sql
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Funcion que devuelve el rol (normalizado) del usuario en sesion
--    Misma normalizacion que la app: minusculas, sin acentos, alias, y
--    cualquier valor desconocido = 'usuario' (el mas restringido).
-- ---------------------------------------------------------------------------
create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = public
as $$
  with r as (
    select translate(lower(trim(coalesce(
             (select u.rol from public.usuarios u where u.id = auth.uid()),
             'usuario'))), 'áéíóúü', 'aeiouu') as rol
  )
  select case
           when rol in ('admin', 'administrador', 'administrator') then 'admin'
           when rol in ('ventas', 'venta', 'vendedor')             then 'ventas'
           when rol in ('almacen', 'bodega', 'almacenista')        then 'almacen'
           else 'usuario'
         end
  from r
$$;

revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tabla usuarios: cada quien ve y edita SOLO su nombre y correo, nunca el rol
-- ---------------------------------------------------------------------------
revoke all on public.usuarios from anon;
revoke insert, update, delete on public.usuarios from authenticated;
grant select on public.usuarios to authenticated;
grant insert (id, email, username) on public.usuarios to authenticated;
grant update (id, email, username) on public.usuarios to authenticated;
-- (las politicas existentes "Usuarios ven/actualizan/crean su perfil" se conservan)

-- Registro de usuarios nuevos: el rol siempre empieza como 'usuario' y nunca se
-- sobreescribe con lo que mande el navegador. No afecta a los usuarios existentes.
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
    'usuario'
  )
  on conflict (id) do update set
    email = excluded.email,
    username = excluded.username,
    updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sin sesion no se accede a ninguna tabla
-- ---------------------------------------------------------------------------
revoke all on public.productos, public.proveedores, public.clientes,
              public.cotizaciones, public.shipment_tallies from anon;
-- (notificaciones: ver el final del archivo)

-- ---------------------------------------------------------------------------
-- 4. Politicas por tabla (reemplazan "Authenticated CRUD ...", que daban todo a todos)
-- ---------------------------------------------------------------------------

-- productos: todos los roles lo consultan (Stock General); editan admin, ventas y almacen
drop policy if exists "Authenticated CRUD productos" on public.productos;
drop policy if exists "Rol lee productos" on public.productos;
drop policy if exists "Rol crea productos" on public.productos;
drop policy if exists "Rol edita productos" on public.productos;
drop policy if exists "Rol borra productos" on public.productos;
create policy "Rol lee productos" on public.productos for select to authenticated
  using (true);
create policy "Rol crea productos" on public.productos for insert to authenticated
  with check ((select public.rol_actual()) in ('admin', 'ventas', 'almacen'));
create policy "Rol edita productos" on public.productos for update to authenticated
  using ((select public.rol_actual()) in ('admin', 'ventas', 'almacen'))
  with check ((select public.rol_actual()) in ('admin', 'ventas', 'almacen'));
create policy "Rol borra productos" on public.productos for delete to authenticated
  using ((select public.rol_actual()) in ('admin', 'ventas', 'almacen'));

-- proveedores: admin y almacen
drop policy if exists "Authenticated CRUD proveedores" on public.proveedores;
drop policy if exists "Rol accede proveedores" on public.proveedores;
create policy "Rol accede proveedores" on public.proveedores for all to authenticated
  using ((select public.rol_actual()) in ('admin', 'almacen'))
  with check ((select public.rol_actual()) in ('admin', 'almacen'));

-- clientes: admin y ventas
drop policy if exists "Authenticated CRUD clientes" on public.clientes;
drop policy if exists "Rol accede clientes" on public.clientes;
create policy "Rol accede clientes" on public.clientes for all to authenticated
  using ((select public.rol_actual()) in ('admin', 'ventas'))
  with check ((select public.rol_actual()) in ('admin', 'ventas'));

-- cotizaciones: admin y ventas
drop policy if exists "Authenticated CRUD cotizaciones" on public.cotizaciones;
drop policy if exists "Rol accede cotizaciones" on public.cotizaciones;
create policy "Rol accede cotizaciones" on public.cotizaciones for all to authenticated
  using ((select public.rol_actual()) in ('admin', 'ventas'))
  with check ((select public.rol_actual()) in ('admin', 'ventas'));

-- shipment_tallies (Shipment Tally, Historial, Analytics): admin y almacen
drop policy if exists "Authenticated CRUD shipment_tallies" on public.shipment_tallies;
drop policy if exists "Rol accede shipment_tallies" on public.shipment_tallies;
create policy "Rol accede shipment_tallies" on public.shipment_tallies for all to authenticated
  using ((select public.rol_actual()) in ('admin', 'almacen'))
  with check ((select public.rol_actual()) in ('admin', 'almacen'));

-- notificaciones (avisos de cotizaciones nuevas): admin y ventas.
-- Las crea el trigger notificar_cotizacion_creada (security definer), que no se ve afectado.
-- Solo se aplica si la tabla existe (la crea la migracion 20260522120000_notifications_and_seed).
do $$
begin
  if to_regclass('public.notificaciones') is not null then
    execute 'revoke all on public.notificaciones from anon';
    execute 'drop policy if exists "Authenticated CRUD notificaciones" on public.notificaciones';
    execute 'drop policy if exists "Rol accede notificaciones" on public.notificaciones';
    execute $p$create policy "Rol accede notificaciones" on public.notificaciones for all to authenticated
      using ((select public.rol_actual()) in ('admin', 'ventas'))
      with check ((select public.rol_actual()) in ('admin', 'ventas'))$p$;
  end if;
end;
$$;

commit;

-- ---------------------------------------------------------------------------
-- Verificacion (opcional): lista las politicas activas
-- select tablename, policyname, cmd, roles from pg_policies
-- where schemaname = 'public' order by tablename, policyname;
-- ---------------------------------------------------------------------------
