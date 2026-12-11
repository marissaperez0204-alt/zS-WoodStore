-- ============================================================================
--  zS WoodStore - Bloqueo de cuenta por demasiados intentos de inicio de sesion
-- ============================================================================
--  Regla: 5 contrasenas incorrectas en 15 minutos -> la cuenta queda bloqueada 15 minutos.
--  (Para cambiarlo, editar las constantes de public.login_politica() y volver a ejecutar.)
--
--  Como funciona:
--   * La app consulta si la cuenta esta bloqueada antes de intentar entrar y reporta
--     cada contrasena incorrecta (funciones estado_login / registrar_login_fallido).
--   * Candado en el servidor: mientras la cuenta este bloqueada, Supabase NO deja entrar
--     ni con la contrasena correcta, aunque se use la API directamente (trigger en auth.users).
--   * Al entrar correctamente se reinicia el contador.
--   * El admin puede ver las cuentas bloqueadas y desbloquearlas desde la pantalla Auditoria.
--   * Bloqueos y desbloqueos quedan en la bitacora de auditoria (si 03_auditoria.sql esta aplicado).
--
--  Que NO hace: no modifica usuarios, contrasenas ni datos.
--
--  Requisito: 01_permisos_por_rol.sql (usa public.rol_actual()).
--  Como aplicarlo: Supabase > SQL Editor > pegar este archivo completo > Run.
--  Para deshacerlo: 96_deshacer_bloqueo_login.sql
-- ============================================================================

begin;

-- 1. Politica (cambiar aqui los numeros) --------------------------------------------
create or replace function public.login_politica(
  out max_intentos int,
  out ventana interval,
  out duracion_bloqueo interval
)
language sql
immutable
as $$
  select 5, interval '15 minutes', interval '15 minutes'
$$;

-- 2. Contador de intentos por correo --------------------------------------------------
create table if not exists public.intentos_login (
  email text primary key,
  fallidos int not null default 0,
  primer_fallo timestamptz,
  ultimo_fallo timestamptz,
  bloqueado_hasta timestamptz
);

alter table public.intentos_login enable row level security;
revoke all on public.intentos_login from public, anon, authenticated;
grant select on public.intentos_login to authenticated;
drop policy if exists "Solo admin ve intentos de login" on public.intentos_login;
create policy "Solo admin ve intentos de login" on public.intentos_login
  for select to authenticated
  using ((select public.rol_actual()) = 'admin');

-- Normaliza el correo (minusculas, sin espacios, maximo 254 caracteres)
create or replace function public.login_normalizar_email(p_email text)
returns text
language sql
immutable
as $$
  select nullif(left(lower(trim(coalesce(p_email, ''))), 254), '')
$$;

-- 3. Consultar estado (la app lo llama antes de intentar entrar) ------------------------
create or replace function public.estado_login(p_email text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := public.login_normalizar_email(p_email);
  v_pol record;
  v_fila public.intentos_login%rowtype;
  v_fallidos int := 0;
begin
  select * into v_pol from public.login_politica();
  if v_email is null then
    return json_build_object('bloqueado', false, 'segundos_restantes', 0, 'intentos_restantes', v_pol.max_intentos);
  end if;

  select * into v_fila from public.intentos_login where email = v_email;

  if found and v_fila.bloqueado_hasta is not null and v_fila.bloqueado_hasta > now() then
    return json_build_object(
      'bloqueado', true,
      'segundos_restantes', ceil(extract(epoch from v_fila.bloqueado_hasta - now()))::int,
      'intentos_restantes', 0
    );
  end if;

  if found and v_fila.primer_fallo is not null and v_fila.primer_fallo > now() - v_pol.ventana then
    v_fallidos := v_fila.fallidos;
  end if;

  return json_build_object(
    'bloqueado', false,
    'segundos_restantes', 0,
    'intentos_restantes', greatest(v_pol.max_intentos - v_fallidos, 0)
  );
end;
$$;

-- 4. Registrar una contrasena incorrecta ----------------------------------------------
create or replace function public.registrar_login_fallido(p_email text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := public.login_normalizar_email(p_email);
  v_pol record;
  v_fila public.intentos_login%rowtype;
begin
  select * into v_pol from public.login_politica();
  if v_email is null then
    return public.estado_login(p_email);
  end if;

  -- Bloquea la fila para que dos intentos simultaneos no se pisen
  select * into v_fila from public.intentos_login where email = v_email for update;

  if found and v_fila.bloqueado_hasta is not null and v_fila.bloqueado_hasta > now() then
    return public.estado_login(v_email); -- ya bloqueada: no se alarga el bloqueo
  end if;

  if not found then
    insert into public.intentos_login (email, fallidos, primer_fallo, ultimo_fallo)
    values (v_email, 1, now(), now());
  elsif v_fila.primer_fallo is null or v_fila.primer_fallo <= now() - v_pol.ventana
        or v_fila.bloqueado_hasta is not null then
    -- ventana vencida o bloqueo anterior ya terminado: empieza de nuevo
    update public.intentos_login
       set fallidos = 1, primer_fallo = now(), ultimo_fallo = now(), bloqueado_hasta = null
     where email = v_email;
  else
    update public.intentos_login
       set fallidos = fallidos + 1, ultimo_fallo = now()
     where email = v_email;
  end if;

  update public.intentos_login
     set bloqueado_hasta = now() + v_pol.duracion_bloqueo
   where email = v_email and fallidos >= v_pol.max_intentos and bloqueado_hasta is null;

  if found and to_regclass('public.auditoria') is not null then
    insert into public.auditoria (usuario_id, usuario_email, rol, accion, tabla, registro_id, descripcion)
    values (
      (select u.id from auth.users u where lower(u.email) = v_email limit 1),
      v_email, null, 'CUENTA_BLOQUEADA', 'sesion', v_email,
      format('Bloqueada %s min por %s intentos fallidos',
             extract(epoch from v_pol.duracion_bloqueo)::int / 60, v_pol.max_intentos)
    );
  end if;

  return public.estado_login(v_email);
end;
$$;

-- 5. Candado en el servidor: no dejar entrar a una cuenta bloqueada --------------------
--    Supabase actualiza last_sign_in_at en cada inicio de sesion correcto.
create or replace function public.login_verificar_bloqueo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := public.login_normalizar_email(new.email);
  v_hasta timestamptz;
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at and v_email is not null then
    select bloqueado_hasta into v_hasta from public.intentos_login where email = v_email;
    if v_hasta is not null and v_hasta > now() then
      raise exception 'Cuenta bloqueada temporalmente por demasiados intentos fallidos'
        using errcode = 'P0001';
    end if;
    -- Inicio de sesion correcto: se reinicia el contador
    delete from public.intentos_login where email = v_email;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_login_verificar_bloqueo on auth.users;
create trigger trg_login_verificar_bloqueo
  before update of last_sign_in_at on auth.users
  for each row execute function public.login_verificar_bloqueo();

-- 6. Desbloquear (solo admin) ---------------------------------------------------------
create or replace function public.desbloquear_cuenta(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := public.login_normalizar_email(p_email);
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo un administrador puede desbloquear cuentas' using errcode = '42501';
  end if;
  delete from public.intentos_login where email = v_email;
  if found and to_regclass('public.auditoria') is not null then
    insert into public.auditoria (usuario_id, usuario_email, rol, accion, tabla, registro_id, descripcion)
    values (auth.uid(), (select u.email from public.usuarios u where u.id = auth.uid()), 'admin',
            'DESBLOQUEAR_CUENTA', 'sesion', v_email, 'Desbloqueo de ' || v_email);
  end if;
end;
$$;

-- 7. Permisos de las funciones ----------------------------------------------------------
revoke all on function public.estado_login(text) from public;
revoke all on function public.registrar_login_fallido(text) from public;
revoke all on function public.desbloquear_cuenta(text) from public, anon;
revoke all on function public.login_verificar_bloqueo() from public, anon, authenticated;
grant execute on function public.estado_login(text) to anon, authenticated;
grant execute on function public.registrar_login_fallido(text) to anon, authenticated;
grant execute on function public.desbloquear_cuenta(text) to authenticated;

commit;
