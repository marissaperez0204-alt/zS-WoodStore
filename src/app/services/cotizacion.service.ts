import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface ProductoCotizado {
  productoId: string;
  nombre: string;
  codigo: string;
  proveedor: string;
  precio: number;
  cantidad: number;
  subtotal: number;
  tipoPerfil: string;
  dimensiones: string;
  material: string;
  pesoPorPie: number;
  precioPorPie: number;
  precioPorBundle: number;
}

export interface Cotizacion {
  id?: string;
  clienteId: string;
  clienteNombre: string;
  clienteEmpresa: string;
  productos: ProductoCotizado[];
  total: number;
  fecha: Date;
  estado?: string;
  shipmentTallyId?: string;
  millOrder: string;
  origen: string;
  destino: string;
  metodoEnvio: string;
  tiempoEntregaEstimado: string;
  costoEnvio: number;
  subtotalMateriales: number;
  costoManejo: number;
  impuestos: number;
  notas: string;
  vigencia: string;
  contacto: string;
  telefono: string;
  email: string;
}

interface CotizacionRow {
  id?: string;
  cliente_id: string | null;
  cliente_nombre: string | null;
  cliente_empresa: string | null;
  productos: ProductoCotizado[] | null;
  total: number | null;
  fecha: string | null;
  estado: string | null;
  shipment_tally_id: string | null;
  mill_order: string | null;
  origen: string | null;
  destino: string | null;
  metodo_envio: string | null;
  tiempo_entrega_estimado: string | null;
  costo_envio: number | null;
  subtotal_materiales: number | null;
  costo_manejo: number | null;
  impuestos: number | null;
  notas: string | null;
  vigencia: string | null;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class CotizacionService {
  constructor(private supabaseService: SupabaseService) {}

  async getCotizaciones(): Promise<Cotizacion[]> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('cotizaciones')
        .select('*')
        .order('fecha', { ascending: false });

      if (error) throw error;
      return (data || []).map((row) => this.fromRow(row as CotizacionRow));
    } catch (error) {
      console.error('Error al obtener cotizaciones:', error);
      return [];
    }
  }

  async crearCotizacion(cotizacion: Cotizacion): Promise<{ success: boolean; error?: string; id?: string }> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('cotizaciones')
        .insert(this.toRow(cotizacion))
        .select('id')
        .single();

      if (error) throw error;
      return { success: true, id: data.id };
    } catch (error: any) {
      console.error('Error al crear cotizacion:', error);
      return { success: false, error: error.message };
    }
  }

  async getCotizacionPorId(id: string): Promise<Cotizacion | null> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('cotizaciones')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data ? this.fromRow(data as CotizacionRow) : null;
    } catch (error) {
      console.error('Error al obtener cotizacion:', error);
      return null;
    }
  }

  async eliminarCotizacion(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('cotizaciones')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al eliminar cotizacion:', error);
      return { success: false, error: error.message };
    }
  }

  async actualizarEstado(id: string, estado: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('cotizaciones')
        .update({ estado })
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al actualizar estado:', error);
      return { success: false, error: error.message };
    }
  }

  private fromRow(row: CotizacionRow): Cotizacion {
    return {
      id: row.id,
      clienteId: row.cliente_id || '',
      clienteNombre: row.cliente_nombre || '',
      clienteEmpresa: row.cliente_empresa || '',
      productos: row.productos || [],
      total: Number(row.total || 0),
      fecha: row.fecha ? new Date(row.fecha) : new Date(),
      estado: row.estado || 'pendiente',
      shipmentTallyId: row.shipment_tally_id || undefined,
      millOrder: row.mill_order || '',
      origen: row.origen || '',
      destino: row.destino || '',
      metodoEnvio: row.metodo_envio || '',
      tiempoEntregaEstimado: row.tiempo_entrega_estimado || '',
      costoEnvio: Number(row.costo_envio || 0),
      subtotalMateriales: Number(row.subtotal_materiales || 0),
      costoManejo: Number(row.costo_manejo || 0),
      impuestos: Number(row.impuestos || 0),
      notas: row.notas || '',
      vigencia: row.vigencia || '',
      contacto: row.contacto || '',
      telefono: row.telefono || '',
      email: row.email || ''
    };
  }

  private toRow(cotizacion: Cotizacion) {
    return {
      cliente_id: cotizacion.clienteId,
      cliente_nombre: cotizacion.clienteNombre,
      cliente_empresa: cotizacion.clienteEmpresa,
      productos: cotizacion.productos,
      total: Number(cotizacion.total || 0),
      fecha: cotizacion.fecha.toISOString(),
      estado: cotizacion.estado || 'pendiente',
      shipment_tally_id: cotizacion.shipmentTallyId || null,
      mill_order: cotizacion.millOrder || '',
      origen: cotizacion.origen || '',
      destino: cotizacion.destino || '',
      metodo_envio: cotizacion.metodoEnvio || '',
      tiempo_entrega_estimado: cotizacion.tiempoEntregaEstimado || '',
      costo_envio: Number(cotizacion.costoEnvio || 0),
      subtotal_materiales: Number(cotizacion.subtotalMateriales || 0),
      costo_manejo: Number(cotizacion.costoManejo || 0),
      impuestos: Number(cotizacion.impuestos || 0),
      notas: cotizacion.notas || '',
      vigencia: cotizacion.vigencia || '',
      contacto: cotizacion.contacto || '',
      telefono: cotizacion.telefono || '',
      email: cotizacion.email || ''
    };
  }
}
