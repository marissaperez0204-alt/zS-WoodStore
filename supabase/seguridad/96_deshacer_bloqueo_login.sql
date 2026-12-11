-- ============================================================================
--  Deshace 04_bloqueo_login.sql: quita el bloqueo por intentos fallidos.
--  Todas las cuentas quedan desbloqueadas. No modifica usuarios ni datos.
-- ============================================================================
begin;

drop trigger if exists trg_login_verificar_bloqueo on auth.users;
drop function if exists public.login_verificar_bloqueo();
drop function if exists public.desbloquear_cuenta(text);
drop function if exists public.registrar_login_fallido(text);
drop function if exists public.estado_login(text);
drop function if exists public.login_normalizar_email(text);
drop function if exists public.login_politica();
drop table if exists public.intentos_login;

commit;
