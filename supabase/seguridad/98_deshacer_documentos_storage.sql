-- ============================================================================
--  Deshace 02_documentos_storage.sql: quita los permisos de la seccion Documentos.
--  Los archivos que ya se hayan subido NO se borran; quedan guardados pero nadie
--  puede abrirlos desde la app. Para borrarlos: Supabase > Storage > documentos.
--  No modifica usuarios ni datos de las tablas.
-- ============================================================================
begin;

drop policy if exists "Documentos: ver por rol" on storage.objects;
drop policy if exists "Documentos: subir por rol" on storage.objects;
drop policy if exists "Documentos: reemplazar por rol" on storage.objects;
drop policy if exists "Documentos: borrar por rol" on storage.objects;

drop function if exists public.documento_permitido(text, boolean);

commit;
