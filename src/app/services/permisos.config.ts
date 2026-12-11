// ============================================================================
//  PERMISOS POR ROL  (tipos de seguridad / niveles de acceso)
// ============================================================================
//  Aqui se decide que secciones ("carpetas") puede abrir cada tipo de usuario.
//  El rol de cada persona se lee de la columna `rol` de la tabla `usuarios`
//  en Supabase (ya existe; no se agrego nada a la base de datos).
//
//  Para cambiar permisos solo se edita este archivo.
//  Para cambiar el rol de una persona: Supabase > Table Editor > usuarios > rol
// ============================================================================

/** Todas las secciones de la app (coinciden con las rutas). */
export const SECCIONES = {
  main: 'Stock General',
  productos: 'Catalogo de Perfiles',
  proveedores: 'Proveedores de Materiales',
  clientes: 'Clientes de Envios',
  cotizaciones: 'Cotizaciones de Envio',
  'shipment-tally': 'Shipment Tally',
  historial: 'Historial (de Shipment Tally)',
  analytics: 'Analytics',
  auditoria: 'Auditoria (solo admin)',
  documentos: 'Documentos compartidos',
  configuracion: 'Configuracion'
} as const;

export type Seccion = keyof typeof SECCIONES;

/** '*' = acceso a todas las secciones. */
export const PERMISOS_POR_ROL: Record<string, readonly Seccion[] | '*'> = {
  // Acceso total
  admin: '*',

  // Ventas: atiende clientes y hace cotizaciones; no ve proveedores, embarques ni analytics
  ventas: ['main', 'productos', 'clientes', 'cotizaciones', 'documentos', 'configuracion'],

  // Almacen: maneja inventario, proveedores y embarques; no ve clientes, cotizaciones ni analytics
  almacen: ['main', 'productos', 'proveedores', 'shipment-tally', 'historial', 'documentos', 'configuracion'],

  // Usuario basico (rol por defecto de la base de datos): consulta el stock y la carpeta General
  usuario: ['main', 'documentos', 'configuracion']
};

/** Otros nombres que se aceptan para un mismo rol. */
export const ALIAS_DE_ROL: Record<string, string> = {
  administrador: 'admin',
  administrator: 'admin',
  venta: 'ventas',
  vendedor: 'ventas',
  bodega: 'almacen',
  almacenista: 'almacen'
};

/** Si el rol no existe en la lista de arriba, se usa este (el mas restringido). */
export const ROL_POR_DEFECTO = 'usuario';

/** Rutas a las que siempre se puede entrar (pantalla de login / cerrar sesion). */
export const RUTAS_PUBLICAS = ['login'];

// ============================================================================
//  CARPETAS DE DOCUMENTOS COMPARTIDOS
// ============================================================================
//  Carpetas principales de la seccion Documentos y quien puede verlas o modificarlas.
//  La base de datos aplica las mismas reglas (supabase/seguridad/02_documentos_storage.sql):
//  si se cambia algo aqui, hay que cambiarlo tambien alla.
export interface CarpetaDocumentos {
  id: string;
  nombre: string;
  descripcion: string;
  ver: readonly string[];
  modificar: readonly string[];
}

export const CARPETAS_DOCUMENTOS: readonly CarpetaDocumentos[] = [
  {
    id: 'general',
    nombre: 'General',
    descripcion: 'Documentos para todo el equipo',
    ver: ['admin', 'ventas', 'almacen', 'usuario'],
    modificar: ['admin', 'ventas', 'almacen']
  },
  {
    id: 'ventas',
    nombre: 'Ventas',
    descripcion: 'Cotizaciones, contratos y documentos de clientes',
    ver: ['admin', 'ventas'],
    modificar: ['admin', 'ventas']
  },
  {
    id: 'almacen',
    nombre: 'Almacen',
    descripcion: 'Embarques, inventarios y documentos de proveedores',
    ver: ['admin', 'almacen'],
    modificar: ['admin', 'almacen']
  },
  {
    id: 'administracion',
    nombre: 'Administracion',
    descripcion: 'Solo administradores',
    ver: ['admin'],
    modificar: ['admin']
  }
];

/** Tamano maximo por archivo (debe coincidir con el bucket en Supabase). */
export const DOCUMENTOS_MAX_BYTES = 50 * 1024 * 1024;
