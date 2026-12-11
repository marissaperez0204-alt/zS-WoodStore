-- ============================================================================
--  Deshace 03_auditoria.sql: deja de registrar movimientos.
--  La tabla "auditoria" con lo ya registrado se CONSERVA (para no perder evidencia).
--  Si de verdad se quiere borrar, descomentar la ultima linea.
--  No modifica usuarios ni datos de las demas tablas.
-- ============================================================================
begin;

do $$
declare
  t text;
begin
  foreach t in array array['productos', 'proveedores', 'clientes', 'cotizaciones',
                           'shipment_tallies', 'usuarios', 'notificaciones']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_auditoria on public.%I', t);
    end if;
  end loop;
end;
$$;

drop trigger if exists trg_auditoria_inicio_sesion on auth.users;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop trigger if exists trg_auditoria_documentos on storage.objects';
  end if;
exception when insufficient_privilege then
  null;
end;
$$;

drop function if exists public.auditoria_registrar_descarga(text);
drop function if exists public.auditoria_documentos();
drop function if exists public.auditoria_inicio_sesion();
drop function if exists public.registrar_auditoria();
drop function if exists public.auditoria_rol_de(uuid);

commit;

-- drop table if exists public.auditoria;
