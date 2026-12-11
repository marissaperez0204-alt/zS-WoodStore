-- ============================================================================
--  zS WoodStore - Documentos compartidos (Supabase Storage) con permisos por rol
-- ============================================================================
--  Que hace:
--   * Crea el espacio privado de archivos "documentos" (bucket), maximo 50 MB por archivo.
--   * Cada carpeta principal solo la abre el rol correcto:
--
--       Carpeta          Ver / descargar                  Subir / borrar
--       general          admin, ventas, almacen, usuario  admin, ventas, almacen
--       ventas           admin, ventas                    admin, ventas
--       almacen          admin, almacen                   admin, almacen
--       administracion   admin                            admin
--
--   * Sin sesion no se puede ver ni descargar nada (el bucket no es publico).
--
--  Que NO hace: no modifica usuarios, roles ni datos de las tablas.
--
--  Requisito: haber ejecutado antes 01_permisos_por_rol.sql (usa public.rol_actual()).
--  Como aplicarlo: Supabase > SQL Editor > pegar este archivo completo > Run.
--  Para deshacerlo: 98_deshacer_documentos_storage.sql
-- ============================================================================

begin;

-- 1. Bucket privado ----------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documentos',
  'documentos',
  false,
  52428800, -- 50 MB
  array[
    'application/pdf',
    'image/png', 'image/jpeg', 'image/gif', 'image/webp',
    'text/plain', 'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip', 'application/x-zip-compressed'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2. Regla de acceso por carpeta ------------------------------------------------
--    nombre = ruta completa del archivo, por ejemplo 'ventas/2026/lista.pdf'
create or replace function public.documento_permitido(nombre text, escribir boolean)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when position('..' in coalesce(nombre, '')) > 0 then false
    when public.rol_actual() = 'admin'
      then split_part(nombre, '/', 1) in ('general', 'ventas', 'almacen', 'administracion')
    when split_part(nombre, '/', 1) = 'general'
      then (not escribir) or public.rol_actual() in ('ventas', 'almacen')
    when split_part(nombre, '/', 1) = 'ventas'  then public.rol_actual() = 'ventas'
    when split_part(nombre, '/', 1) = 'almacen' then public.rol_actual() = 'almacen'
    else false
  end
$$;

revoke all on function public.documento_permitido(text, boolean) from public, anon;
grant execute on function public.documento_permitido(text, boolean) to authenticated;

-- 3. Politicas sobre los archivos ----------------------------------------------
drop policy if exists "Documentos: ver por rol" on storage.objects;
drop policy if exists "Documentos: subir por rol" on storage.objects;
drop policy if exists "Documentos: reemplazar por rol" on storage.objects;
drop policy if exists "Documentos: borrar por rol" on storage.objects;

create policy "Documentos: ver por rol" on storage.objects
  for select to authenticated
  using (bucket_id = 'documentos' and public.documento_permitido(name, false));

create policy "Documentos: subir por rol" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documentos' and public.documento_permitido(name, true));

create policy "Documentos: reemplazar por rol" on storage.objects
  for update to authenticated
  using (bucket_id = 'documentos' and public.documento_permitido(name, true))
  with check (bucket_id = 'documentos' and public.documento_permitido(name, true));

create policy "Documentos: borrar por rol" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documentos' and public.documento_permitido(name, true));

commit;
