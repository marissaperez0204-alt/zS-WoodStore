import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Proveedor {
  id?: string;
  nombre: string;
  empresa: string;
  telefono: string;
  email: string;
  rfc: string;
  pais: string;
  direccion: string;
  tipoMaterial: string;
  tiempoEntrega: string;
  costoPromedio: number;
  calidad: string;
  contactoCompras: string;
  telefonoCompras: string;
  emailCompras: string;
  horarioAtencion: string;
  metodosPago: string;
  requisitosMinimos: string;
  historialCompras: number;
  ultimaCompra: string;
  calificacion: number;
  notas: string;
}

interface ProveedorRow {
  id?: string;
  nombre: string | null;
  empresa: string | null;
  telefono: string | null;
  email: string | null;
  rfc: string | null;
  pais: string | null;
  direccion: string | null;
  tipo_material: string | null;
  tiempo_entrega: string | null;
  costo_promedio: number | null;
  calidad: string | null;
  contacto_compras: string | null;
  telefono_compras: string | null;
  email_compras: string | null;
  horario_atencion: string | null;
  metodos_pago: string | null;
  requisitos_minimos: string | null;
  historial_compras: number | null;
  ultima_compra: string | null;
  calificacion: number | null;
  notas: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ProveedorService {
  constructor(private supabaseService: SupabaseService) {}

  async getProveedores(): Promise<Proveedor[]> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('proveedores')
        .select('*')
        .order('empresa', { ascending: true });

      if (error) throw error;
      return (data || []).map((row) => this.fromRow(row as ProveedorRow));
    } catch (error) {
      console.error('Error al obtener proveedores:', error);
      return [];
    }
  }

  async agregarProveedor(proveedor: Proveedor): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('proveedores')
        .insert(this.toRow(proveedor));

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al agregar proveedor:', error);
      return { success: false, error: error.message };
    }
  }

  async actualizarProveedor(id: string, proveedor: Proveedor): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('proveedores')
        .update(this.toRow(proveedor))
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al actualizar proveedor:', error);
      return { success: false, error: error.message };
    }
  }

  async eliminarProveedor(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('proveedores')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al eliminar proveedor:', error);
      return { success: false, error: error.message };
    }
  }

  private fromRow(row: ProveedorRow): Proveedor {
    return {
      id: row.id,
      nombre: row.nombre || '',
      empresa: row.empresa || '',
      telefono: row.telefono || '',
      email: row.email || '',
      rfc: row.rfc || '',
      pais: row.pais || '',
      direccion: row.direccion || '',
      tipoMaterial: row.tipo_material || '',
      tiempoEntrega: row.tiempo_entrega || '',
      costoPromedio: Number(row.costo_promedio || 0),
      calidad: row.calidad || '',
      contactoCompras: row.contacto_compras || '',
      telefonoCompras: row.telefono_compras || '',
      emailCompras: row.email_compras || '',
      horarioAtencion: row.horario_atencion || '',
      metodosPago: row.metodos_pago || '',
      requisitosMinimos: row.requisitos_minimos || '',
      historialCompras: Number(row.historial_compras || 0),
      ultimaCompra: row.ultima_compra || '',
      calificacion: Number(row.calificacion || 0),
      notas: row.notas || ''
    };
  }

  private toRow(proveedor: Proveedor) {
    return {
      nombre: proveedor.nombre,
      empresa: proveedor.empresa,
      telefono: proveedor.telefono,
      email: proveedor.email,
      rfc: proveedor.rfc,
      pais: proveedor.pais,
      direccion: proveedor.direccion,
      tipo_material: proveedor.tipoMaterial || '',
      tiempo_entrega: proveedor.tiempoEntrega || '',
      costo_promedio: Number(proveedor.costoPromedio || 0),
      calidad: proveedor.calidad || '',
      contacto_compras: proveedor.contactoCompras || '',
      telefono_compras: proveedor.telefonoCompras || '',
      email_compras: proveedor.emailCompras || '',
      horario_atencion: proveedor.horarioAtencion || '',
      metodos_pago: proveedor.metodosPago || '',
      requisitos_minimos: proveedor.requisitosMinimos || '',
      historial_compras: Number(proveedor.historialCompras || 0),
      ultima_compra: proveedor.ultimaCompra || null,
      calificacion: Number(proveedor.calificacion || 0),
      notas: proveedor.notas || ''
    };
  }
}
