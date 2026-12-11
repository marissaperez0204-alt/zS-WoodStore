import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

/** Un movimiento registrado por la base de datos (tabla public.auditoria). */
export interface EventoAuditoria {
  id: number;
  fecha: string;
  usuario_id: string | null;
  usuario_email: string | null;
  rol: string | null;
  accion: string;
  tabla: string;
  registro_id: string | null;
  descripcion: string | null;
  datos_antes: Record<string, unknown> | null;
  datos_despues: Record<string, unknown> | null;
  campos_cambiados: string[] | null;
}

export interface FiltrosAuditoria {
  /** Parte del correo del usuario. */
  email?: string;
  accion?: string;
  tabla?: string;
  /** Fechas del formulario (yyyy-mm-dd), en hora local. */
  desde?: string;
  hasta?: string;
  /** Para "Ver sesion": movimientos de un usuario entre dos instantes exactos (ISO). */
  usuarioId?: string;
  desdeInstante?: string;
  hastaInstante?: string;
}

export const ACCIONES_AUDITORIA: Record<string, string> = {
  INICIO_SESION: 'Inicio de sesión',
  CREAR: 'Crear',
  MODIFICAR: 'Modificar',
  ELIMINAR: 'Eliminar',
  SUBIR_ARCHIVO: 'Subir archivo',
  BORRAR_ARCHIVO: 'Borrar archivo',
  CREAR_CARPETA: 'Crear carpeta',
  DESCARGAR_ARCHIVO: 'Descargar archivo',
  CUENTA_BLOQUEADA: 'Cuenta bloqueada',
  DESBLOQUEAR_CUENTA: 'Desbloquear cuenta'
};

export const SECCIONES_AUDITORIA: Record<string, string> = {
  sesion: 'Sesión',
  productos: 'Productos',
  proveedores: 'Proveedores',
  clientes: 'Clientes',
  cotizaciones: 'Cotizaciones',
  shipment_tallies: 'Shipment Tally',
  usuarios: 'Usuarios',
  notificaciones: 'Notificaciones',
  documentos: 'Documentos'
};

/**
 * Consulta la bitacora de movimientos. Solo el rol admin puede leerla
 * (lo impone la base de datos) y nadie puede modificarla desde la app.
 */
@Injectable({ providedIn: 'root' })
export class AuditoriaService {
  constructor(private supabaseService: SupabaseService) {}

  async listar(filtros: FiltrosAuditoria, pagina: number, tamano: number): Promise<EventoAuditoria[]> {
    const desdeFila = pagina * tamano;
    let consulta = this.supabaseService.client
      .from('auditoria')
      .select('*')
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .range(desdeFila, desdeFila + tamano - 1);

    const email = (filtros.email ?? '').trim();
    if (email) consulta = consulta.ilike('usuario_email', `%${email}%`);
    if (filtros.accion) consulta = consulta.eq('accion', filtros.accion);
    if (filtros.tabla) consulta = consulta.eq('tabla', filtros.tabla);
    if (filtros.usuarioId) consulta = consulta.eq('usuario_id', filtros.usuarioId);
    if (filtros.desde) consulta = consulta.gte('fecha', this.inicioDelDia(filtros.desde));
    if (filtros.hasta) consulta = consulta.lt('fecha', this.inicioDelDia(filtros.hasta, 1));
    if (filtros.desdeInstante) consulta = consulta.gte('fecha', filtros.desdeInstante);
    if (filtros.hastaInstante) consulta = consulta.lt('fecha', filtros.hastaInstante);

    const { data, error } = await consulta;
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') {
        throw new Error('Falta activar la auditoria en Supabase (ejecuta supabase/seguridad/03_auditoria.sql).');
      }
      throw new Error(error.message);
    }
    return (data ?? []) as EventoAuditoria[];
  }

  /** Fecha del siguiente inicio de sesion del mismo usuario (fin de esa sesion), si existe. */
  async siguienteInicioSesion(usuarioId: string, despuesDe: string): Promise<string | null> {
    const { data, error } = await this.supabaseService.client
      .from('auditoria')
      .select('fecha')
      .eq('usuario_id', usuarioId)
      .eq('accion', 'INICIO_SESION')
      .gt('fecha', despuesDe)
      .order('fecha', { ascending: true })
      .limit(1);
    if (error) throw new Error(error.message);
    return (data?.[0] as { fecha: string } | undefined)?.fecha ?? null;
  }

  /** Registra una descarga de Documentos. Si la auditoria no esta activa, no hace nada. */
  async registrarDescarga(ruta: string): Promise<void> {
    try {
      await this.supabaseService.client.rpc('auditoria_registrar_descarga', { ruta });
    } catch {
      // La descarga no debe fallar por la bitacora
    }
  }

  /** yyyy-mm-dd (hora local) -> instante ISO al inicio de ese dia (+dias). */
  private inicioDelDia(fecha: string, dias = 0): string {
    const [a, m, d] = fecha.split('-').map(Number);
    return new Date(a, (m || 1) - 1, (d || 1) + dias).toISOString();
  }
}
