-- Adds notification foundations and baseline business data for WoodStore.

create unique index if not exists idx_productos_codigo_unique
on public.productos (codigo)
where codigo <> '';

create unique index if not exists idx_proveedores_email_unique
on public.proveedores (lower(email))
where email <> '';

create unique index if not exists idx_clientes_email_unique
on public.clientes (lower(email))
where email <> '';

create table if not exists public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  destinatario_email text not null default '',
  tipo text not null default 'general',
  titulo text not null,
  mensaje text not null default '',
  leida boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notificaciones_destinatario
on public.notificaciones (lower(destinatario_email), created_at desc);

create index if not exists idx_notificaciones_leida
on public.notificaciones (leida, created_at desc);

drop trigger if exists trg_notificaciones_updated_at on public.notificaciones;
create trigger trg_notificaciones_updated_at before update on public.notificaciones
for each row execute function public.set_updated_at();

alter table public.notificaciones enable row level security;

drop policy if exists "Authenticated CRUD notificaciones" on public.notificaciones;
create policy "Authenticated CRUD notificaciones"
on public.notificaciones for all
to authenticated
using (true)
with check (true);

grant select, insert, update, delete on public.notificaciones to authenticated;

create or replace function public.notificar_cotizacion_creada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notificaciones (
    destinatario_email,
    tipo,
    titulo,
    mensaje,
    metadata
  )
  values (
    coalesce(nullif(new.email, ''), 'woodstoreinventory@gmail.com'),
    'cotizacion',
    'Nueva cotizacion creada',
    concat('Cotizacion para ', coalesce(nullif(new.cliente_nombre, ''), 'cliente sin nombre'), ' por $', coalesce(new.total, 0)),
    jsonb_build_object(
      'cotizacion_id', new.id,
      'cliente_id', new.cliente_id,
      'cliente_nombre', new.cliente_nombre,
      'cliente_empresa', new.cliente_empresa,
      'total', new.total,
      'estado', new.estado
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_notificar_cotizacion_creada on public.cotizaciones;
create trigger trg_notificar_cotizacion_creada
after insert on public.cotizaciones
for each row execute function public.notificar_cotizacion_creada();

insert into public.usuarios (id, email, username, rol)
values (
  'af638d04-d4af-49e9-9e9c-68c15f40dd99',
  'woodstoreinventory@gmail.com',
  'WoodStore Inventory',
  'admin'
)
on conflict (id) do update set
  email = excluded.email,
  username = excluded.username,
  rol = excluded.rol,
  updated_at = now();

insert into public.proveedores (
  id, nombre, empresa, telefono, email, rfc, pais, direccion, tipo_material,
  tiempo_entrega, costo_promedio, calidad, contacto_compras, telefono_compras,
  email_compras, horario_atencion, metodos_pago, requisitos_minimos,
  historial_compras, ultima_compra, calificacion, notas
)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Carlos Ramirez',
    'Maderas del Norte',
    '5550101001',
    'ventas@maderasdelnorte.com',
    'MDN990101AB1',
    'Mexico',
    'Av. Industrial 120, Monterrey, NL',
    'Pino, encino y barrote estructural',
    '3 a 5 dias',
    18500,
    'Premium',
    'Carlos Ramirez',
    '5550101001',
    'compras@maderasdelnorte.com',
    'Lunes a viernes 8:00-18:00',
    'Transferencia, credito 15 dias',
    'Pedido minimo 1 bundle',
    0,
    null,
    5,
    'Proveedor base para material estructural nacional.'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Andrea Lewis',
    'Pacific Lumber Supply',
    '5550102002',
    'sales@pacificlumbersupply.com',
    'PLS880202CD2',
    'USA',
    '2200 Harbor Blvd, San Diego, CA',
    'Douglas Fir, SPF, Cedar',
    '5 a 8 dias',
    22400,
    'Export',
    'Andrea Lewis',
    '5550102002',
    'orders@pacificlumbersupply.com',
    'Monday-Friday 7:00-17:00',
    'Wire transfer',
    'Minimum 2 bundles',
    0,
    null,
    5,
    'Proveedor base para importacion y perfiles premium.'
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'Mariana Soto',
    'Forestal Sierra Verde',
    '5550103003',
    'contacto@sierraverde.mx',
    'FSV770303EF3',
    'Mexico',
    'Carretera Forestal km 14, Durango, DGO',
    'Triplay, tablas y madera tratada',
    '4 a 7 dias',
    15600,
    'Estandar',
    'Mariana Soto',
    '5550103003',
    'compras@sierraverde.mx',
    'Lunes a sabado 8:00-16:00',
    'Transferencia',
    'Pedido minimo $15,000 MXN',
    0,
    null,
    4,
    'Proveedor alterno para reposicion rapida.'
  )
on conflict (id) do update set
  nombre = excluded.nombre,
  empresa = excluded.empresa,
  telefono = excluded.telefono,
  email = excluded.email,
  rfc = excluded.rfc,
  pais = excluded.pais,
  direccion = excluded.direccion,
  tipo_material = excluded.tipo_material,
  tiempo_entrega = excluded.tiempo_entrega,
  costo_promedio = excluded.costo_promedio,
  calidad = excluded.calidad,
  contacto_compras = excluded.contacto_compras,
  telefono_compras = excluded.telefono_compras,
  email_compras = excluded.email_compras,
  horario_atencion = excluded.horario_atencion,
  metodos_pago = excluded.metodos_pago,
  requisitos_minimos = excluded.requisitos_minimos,
  historial_compras = excluded.historial_compras,
  ultima_compra = excluded.ultima_compra,
  calificacion = excluded.calificacion,
  notas = excluded.notas,
  updated_at = now();

insert into public.productos (
  id, nombre, caracteristicas, codigo, precio, proveedor, stock, imagen,
  tipo_perfil, dimensiones, peso_por_pie, material, precio_por_pie,
  precio_por_bundle, codigo_interno, categoria, disponible, especificaciones
)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    'Barrote Douglas Fir 2x4x8',
    'Barrote estructural seco, ideal para bastidores y carga ligera.',
    'DF-2X4-8',
    165,
    'Pacific Lumber Supply',
    240,
    '',
    'Barrote',
    '2x4x8 ft',
    1.28,
    'Douglas Fir',
    20.63,
    39600,
    'WS-DF-248',
    'Madera estructural',
    true,
    'Seco al horno, grado construccion, venta por pieza o bundle.'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    'Pino SPF 2x6x10',
    'Perfil estructural para marcos, techumbres y proyectos generales.',
    'SPF-2X6-10',
    245,
    'Pacific Lumber Supply',
    180,
    '',
    'Tabla estructural',
    '2x6x10 ft',
    2.05,
    'SPF',
    24.5,
    44100,
    'WS-SPF-2610',
    'Madera estructural',
    true,
    'Material importado, acabado regular, buena estabilidad dimensional.'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
    'Cedro 1x6x12',
    'Tabla de cedro para acabados visibles, muebles y recubrimientos.',
    'CED-1X6-12',
    390,
    'Maderas del Norte',
    95,
    '',
    'Tabla',
    '1x6x12 ft',
    0.92,
    'Cedro',
    32.5,
    23400,
    'WS-CED-1612',
    'Acabado',
    true,
    'Color uniforme, aroma natural, buena resistencia a humedad.'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
    'Triplay CDX 15 mm 4x8',
    'Panel de triplay para cimbra, empaque y aplicaciones generales.',
    'PLY-CDX-15-48',
    620,
    'Forestal Sierra Verde',
    60,
    '',
    'Panel',
    '4x8 ft, 15 mm',
    0,
    'Triplay CDX',
    0,
    31000,
    'WS-PLY-1548',
    'Paneles',
    true,
    'Panel resistente para obra, uso interior o temporal exterior.'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5',
    'Madera tratada 4x4x8',
    'Poste tratado para exterior, cercas y estructuras de jardin.',
    'TRT-4X4-8',
    355,
    'Forestal Sierra Verde',
    120,
    '',
    'Poste',
    '4x4x8 ft',
    3.15,
    'Pino tratado',
    44.38,
    42600,
    'WS-TRT-448',
    'Exterior',
    true,
    'Tratamiento para contacto exterior moderado, inventario base.'
  )
on conflict (id) do update set
  nombre = excluded.nombre,
  caracteristicas = excluded.caracteristicas,
  codigo = excluded.codigo,
  precio = excluded.precio,
  proveedor = excluded.proveedor,
  stock = excluded.stock,
  imagen = excluded.imagen,
  tipo_perfil = excluded.tipo_perfil,
  dimensiones = excluded.dimensiones,
  peso_por_pie = excluded.peso_por_pie,
  material = excluded.material,
  precio_por_pie = excluded.precio_por_pie,
  precio_por_bundle = excluded.precio_por_bundle,
  codigo_interno = excluded.codigo_interno,
  categoria = excluded.categoria,
  disponible = excluded.disponible,
  especificaciones = excluded.especificaciones,
  updated_at = now();

insert into public.clientes (
  id, nombre, empresa, telefono, email, direccion, direccion_entrega_frecuente,
  contacto_preferido, preferencias_envio, historial_envios, ultima_fecha_envio,
  total_envios, notas_especiales
)
values
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    'Cliente Demo',
    'Constructora Demo WoodStore',
    '5550104004',
    'cliente.demo@woodstore.com',
    'Av. Obra 300, Ciudad de Mexico',
    'Bodega Norte, anden 2',
    'Email',
    'Entrega en camion plataforma',
    0,
    null,
    0,
    'Cliente de prueba para cotizaciones y flujo de pedidos.'
  )
on conflict (id) do update set
  nombre = excluded.nombre,
  empresa = excluded.empresa,
  telefono = excluded.telefono,
  email = excluded.email,
  direccion = excluded.direccion,
  direccion_entrega_frecuente = excluded.direccion_entrega_frecuente,
  contacto_preferido = excluded.contacto_preferido,
  preferencias_envio = excluded.preferencias_envio,
  historial_envios = excluded.historial_envios,
  ultima_fecha_envio = excluded.ultima_fecha_envio,
  total_envios = excluded.total_envios,
  notas_especiales = excluded.notas_especiales,
  updated_at = now();
