import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Notificacion {
  id?: string;
  destinatarioEmail: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  metadata: Record<string, unknown>;
  createdAt?: string;
}

interface NotificacionRow {
  id?: string;
  destinatario_email: string | null;
  tipo: string | null;
  titulo: string | null;
  mensaje: string | null;
  leida: boolean | null;
  metadata: Record<string, unknown> | null;
  created_at?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class NotificacionService {
  constructor(private supabaseService: SupabaseService) {}

  async getNotificaciones(): Promise<Notificacion[]> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('notificaciones')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []).map((row) => this.fromRow(row as NotificacionRow));
    } catch (error) {
      console.error('Error al obtener notificaciones:', error);
      return [];
    }
  }

  async marcarComoLeida(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('notificaciones')
        .update({ leida: true })
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al marcar notificacion:', error);
      return { success: false, error: error.message };
    }
  }

  async crearNotificacion(
    notificacion: Omit<Notificacion, 'id' | 'createdAt'>
  ): Promise<{ success: boolean; error?: string; id?: string }> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('notificaciones')
        .insert({
          destinatario_email: notificacion.destinatarioEmail,
          tipo: notificacion.tipo,
          titulo: notificacion.titulo,
          mensaje: notificacion.mensaje,
          leida: notificacion.leida,
          metadata: notificacion.metadata
        })
        .select('id')
        .single();

      if (error) throw error;
      return { success: true, id: data.id };
    } catch (error: any) {
      console.error('Error al crear notificacion:', error);
      return { success: false, error: error.message };
    }
  }

  private fromRow(row: NotificacionRow): Notificacion {
    return {
      id: row.id,
      destinatarioEmail: row.destinatario_email || '',
      tipo: row.tipo || 'general',
      titulo: row.titulo || '',
      mensaje: row.mensaje || '',
      leida: row.leida ?? false,
      metadata: row.metadata || {},
      createdAt: row.created_at || undefined
    };
  }
}
