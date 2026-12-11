-- ============================================================================
--  zS WoodStore - Auditoria de logs (bitacora de movimientos)
-- ============================================================================
--  Registra automaticamente, en el servidor, quien hizo que y cuando:
--   * INICIO_SESION   cada vez que un usuario entra a la app
--   * CREAR / MODIFICAR / ELIMINAR   en productos, proveedores, clientes,
--     cotizaciones, shipment_tallies, usuarios (y notificaciones si existe),
--     guardando los datos de antes y de despues y los campos que cambiaron
--   * SUBIR_ARCHIVO / BORRAR_ARCHIVO / CREAR_CARPETA / DESCARGAR_ARCHIVO
--     en la seccion Documentos
--
--  Seguridad:
--   * Lo escribe la base de datos (triggers), no la app: no se puede saltar ni falsificar.
--   * Nadie puede editar ni borrar la bitacora desde la app o la API (ni siquiera admin).
--   * Solo el rol admin puede consultarla.
--
--  Que NO hace: no modifica usuarios ni datos existentes; solo agrega la tabla
--  "auditoria" y los triggers que la llenan desde este momento en adelante.
--
--  Requisitos: 01_permisos_por_rol.sql (y 02_documentos_storage.sql para Documentos).
--  Como aplicarlo: Supabase > SQL Editor > pegar este archivo completo > Run.
--  Para deshacerlo: 97_deshacer_auditoria.sql
-- ============================================================================

begin;

-- 1. Tabla de la bitacora ----------------------------------------------------------
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  usuario_id uuid,
  usuario_email text,
  rol text,
  accion text not null,
  tabla text not null,
  registro_id text,
  descripcion text,
  datos_antes jsonb,
  datos_despues jsonb,
  campos_cambiados text[]
);

create index if not exists idx_auditoria_fecha on public.auditoria (fecha desc);
create index if not exists idx_auditoria_usuario on public.auditoria (usuario_id, fecha desc);
create index if not exists idx_auditoria_tabla on public.auditoria (tabla, fecha desc);

-- Solo lectura y solo para admin. Sin permisos de escritura para nadie desde la API.
alter table public.auditoria enable row level security;
revoke all on public.auditoria from public, anon, authenticated;
grant select on public.auditoria to authenticated;
drop policy if exists "Solo admin lee auditoria" on public.auditoria;
create policy "Solo admin lee auditoria" on public.auditoria
  for select to authenticated
  using ((select public.rol_actual()) = 'admin');

-- Rol "bonito" de un usuario (mismo criterio que rol_actual) -----------------------
create or replace function public.auditoria_rol_de(p_usuario uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case translate(lower(trim(coalesce(
                (select u.rol from public.usuarios u where u.id = p_usuario), 'usuario'))),
              'áéíóúü', 'aeiouu')
           when 'administrador' then 'admin' when 'administrator' then 'admin'
           when 'venta' then 'ventas' when 'vendedor' then 'ventas'
           when 'bodega' then 'almacen' when 'almacenista' then 'almacen'
           when 'admin' then 'admin' when 'ventas' then 'ventas' when 'almacen' then 'almacen'
           else 'usuario'
         end
$$;
revoke all on function public.auditoria_rol_de(uuid) from public, anon, authenticated;

-- 2. Cambios en las tablas -----------------------------------------------------------
create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_antes jsonb;
  v_despues jsonb;
  v_datos jsonb;
  v_campos text[];
begin
  if tg_op in ('UPDATE', 'DELETE') then v_antes := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_despues := to_jsonb(new); end if;

  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into v_campos
    from jsonb_object_keys(v_despues) as k
    where k <> 'updated_at' and (v_despues -> k) is distinct from (v_antes -> k);
    if v_campos is null then
      return new; -- se guardo sin cambios reales: no se registra
    end if;
  end if;

  v_datos := coalesce(v_despues, v_antes);

  insert into public.auditoria (
    usuario_id, usuario_email, rol, accion, tabla, registro_id, descripcion,
    datos_antes, datos_despues, campos_cambiados
  ) values (
    v_uid,
    case when v_uid is null then 'sistema'
         else coalesce((select u.email from public.usuarios u where u.id = v_uid), v_uid::text) end,
    case when v_uid is null then null else public.auditoria_rol_de(v_uid) end,
    case tg_op when 'INSERT' then 'CREAR' when 'UPDATE' then 'MODIFICAR' else 'ELIMINAR' end,
    tg_table_name,
    v_datos ->> 'id',
    coalesce(v_datos ->> 'nombre', v_datos ->> 'cliente_nombre', v_datos ->> 'cliente',
             v_datos ->> 'email', v_datos ->> 'titulo', v_datos ->> 'codigo'),
    v_antes,
    v_despues,
    v_campos
  );

  return coalesce(new, old);
end;
$$;
revoke all on function public.registrar_auditoria() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['productos', 'proveedores', 'clientes', 'cotizaciones',
                           'shipment_tallies', 'usuarios', 'notificaciones']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_auditoria on public.%I', t);
      execute format(
        'create trigger trg_auditoria after insert or update or delete on public.%I
           for each row execute function public.registrar_auditoria()', t);
    end if;
  end loop;
end;
$$;

-- 3. Inicios de sesion (Supabase actualiza last_sign_in_at en cada login) ---------
create or replace function public.auditoria_inicio_sesion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at then
    begin
      insert into public.auditoria (usuario_id, usuario_email, rol, accion, tabla, registro_id, descripcion)
      values (new.id, new.email, public.auditoria_rol_de(new.id), 'INICIO_SESION', 'sesion',
              new.id::text, 'Inicio de sesion');
    exception when others then
      -- Nunca impedir que alguien inicie sesion por un fallo de la bitacora
      raise warning 'auditoria_inicio_sesion: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.auditoria_inicio_sesion() from public, anon, authenticated;

drop trigger if exists trg_auditoria_inicio_sesion on auth.users;
create trigger trg_auditoria_inicio_sesion
  after update of last_sign_in_at on auth.users
  for each row execute function public.auditoria_inicio_sesion();

-- 4. Documentos (archivos subidos, borrados y carpetas nuevas) ---------------------
create or replace function public.auditoria_documentos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obj jsonb;
  v_nombre text;
  v_uid uuid;
  v_carpeta boolean;
begin
  v_obj := to_jsonb(coalesce(new, old));
  if v_obj ->> 'bucket_id' is distinct from 'documentos' then
    return coalesce(new, old);
  end if;

  v_nombre := v_obj ->> 'name';
  v_carpeta := v_nombre like '%/.keep';
  if v_carpeta and tg_op = 'DELETE' then
    return old; -- al borrar una carpeta basta con registrar sus archivos
  end if;

  begin
    v_uid := coalesce(auth.uid(), (v_obj ->> 'owner')::uuid);
    insert into public.auditoria (usuario_id, usuario_email, rol, accion, tabla, registro_id, descripcion, datos_despues)
    values (
      v_uid,
      coalesce((select u.email from public.usuarios u where u.id = v_uid), v_uid::text, 'sistema'),
      case when v_uid is null then null else public.auditoria_rol_de(v_uid) end,
      case when v_carpeta then 'CREAR_CARPETA'
           when tg_op = 'INSERT' then 'SUBIR_ARCHIVO'
           else 'BORRAR_ARCHIVO' end,
      'documentos',
      v_nombre,
      case when v_carpeta then left(v_nombre, length(v_nombre) - 6) else v_nombre end,
      case when v_carpeta then null
           else jsonb_build_object('tamano', v_obj -> 'metadata' -> 'size',
                                   'tipo', v_obj -> 'metadata' -> 'mimetype') end
    );
  exception when others then
    -- Nunca bloquear una subida o un borrado por un fallo de la bitacora
    raise warning 'auditoria_documentos: %', sqlerrm;
  end;
  return coalesce(new, old);
end;
$$;
revoke all on function public.auditoria_documentos() from public, anon, authenticated;

-- Supabase puede no permitir triggers en storage.objects en algunos proyectos:
-- si es asi, se avisa y el resto de la auditoria se instala igual.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop trigger if exists trg_auditoria_documentos on storage.objects';
    execute 'create trigger trg_auditoria_documentos after insert or delete on storage.objects
               for each row execute function public.auditoria_documentos()';
  end if;
exception when insufficient_privilege then
  raise notice 'Sin permiso para auditar Storage: subidas/borrados de Documentos no se registraran (las descargas si).';
end;
$$;

-- 5. Descargas (las registra la app al pedir el enlace; solo si el usuario puede ver el archivo)
create or replace function public.auditoria_registrar_descarga(ruta text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or ruta is null or not public.documento_permitido(ruta, false) then
    return;
  end if;
  insert into public.auditoria (usuario_id, usuario_email, rol, accion, tabla, registro_id, descripcion)
  values (v_uid, (select u.email from public.usuarios u where u.id = v_uid),
          public.auditoria_rol_de(v_uid), 'DESCARGAR_ARCHIVO', 'documentos', left(ruta, 500), left(ruta, 500));
end;
$$;
revoke all on function public.auditoria_registrar_descarga(text) from public, anon;
grant execute on function public.auditoria_registrar_descarga(text) to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- Consultas utiles (opcional):
--   Ultimos 50 movimientos:
--     select fecha, usuario_email, accion, tabla, descripcion, campos_cambiados
--     from public.auditoria order by fecha desc limit 50;
--   Que hizo un usuario desde su ultimo inicio de sesion:
--     select * from public.auditoria
--     where usuario_email = 'correo@ejemplo.com'
--       and fecha >= (select max(fecha) from public.auditoria
--                     where usuario_email = 'correo@ejemplo.com' and accion = 'INICIO_SESION')
--     order by fecha;
-- ---------------------------------------------------------------------------
