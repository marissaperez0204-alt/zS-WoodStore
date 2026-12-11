import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Cliente {
  id?: string;
  nombre: string;
  empresa: string;
  telefono: string;
  email: string;
  direccion: string;
  direccionEntregaFrecuente?: string;
  contactoPreferido?: string;
  preferenciasEnvio?: string;
  historialEnvios?: number;
  ultimaFechaEnvio?: string;
  totalEnvios?: number;
  notasEspeciales?: string;
}

interface ClienteRow {
  id?: string;
  nombre: string | null;
  empresa: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  direccion_entrega_frecuente: string | null;
  contacto_preferido: string | null;
  preferencias_envio: string | null;
  historial_envios: number | null;
  ultima_fecha_envio: string | null;
  total_envios: number | null;
  notas_especiales: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ClienteService {
  constructor(private supabaseService: SupabaseService) {}

  async getClientes(): Promise<Cliente[]> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('clientes')
        .select('*')
        .order('nombre', { ascending: true });

      if (error) throw error;
      return (data || []).map((row) => this.fromRow(row as ClienteRow));
    } catch (error) {
      console.error('Error al obtener clientes:', error);
      return [];
    }
  }

  async agregarCliente(cliente: Cliente): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('clientes')
        .insert(this.toRow(cliente));

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al agregar cliente:', error);
      return { success: false, error: error.message };
    }
  }

  async actualizarCliente(id: string, cliente: Cliente): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('clientes')
        .update(this.toRow(cliente))
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al actualizar cliente:', error);
      return { success: false, error: error.message };
    }
  }

  async eliminarCliente(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('clientes')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al eliminar cliente:', error);
      return { success: false, error: error.message };
    }
  }

  private fromRow(row: ClienteRow): Cliente {
    return {
      id: row.id,
      nombre: row.nombre || '',
      empresa: row.empresa || '',
      telefono: row.telefono || '',
      email: row.email || '',
      direccion: row.direccion || '',
      direccionEntregaFrecuente: row.direccion_entrega_frecuente || '',
      contactoPreferido: row.contacto_preferido || '',
      preferenciasEnvio: row.preferencias_envio || '',
      historialEnvios: Number(row.historial_envios || 0),
      ultimaFechaEnvio: row.ultima_fecha_envio || '',
      totalEnvios: Number(row.total_envios || 0),
      notasEspeciales: row.notas_especiales || ''
    };
  }

  private toRow(cliente: Cliente) {
    return {
      nombre: cliente.nombre,
      empresa: cliente.empresa,
      telefono: cliente.telefono,
      email: cliente.email,
      direccion: cliente.direccion,
      direccion_entrega_frecuente: cliente.direccionEntregaFrecuente || '',
      contacto_preferido: cliente.contactoPreferido || '',
      preferencias_envio: cliente.preferenciasEnvio || '',
      historial_envios: Number(cliente.historialEnvios || 0),
      ultima_fecha_envio: cliente.ultimaFechaEnvio || null,
      total_envios: Number(cliente.totalEnvios || 0),
      notas_especiales: cliente.notasEspeciales || ''
    };
  }
}
