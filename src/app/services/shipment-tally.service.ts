import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface ShipmentRecord {
  id: string;
  fecha: string;
  cliente: string;
  barrote: string;
  millorder: string;
  totalPzs: number;
  totalLF: number;
  totalBundles: number;
  patronesCount: number;
  state?: unknown;
}

interface ShipmentRecordRow {
  id: string;
  fecha: string | null;
  cliente: string | null;
  barrote: string | null;
  millorder: string | null;
  total_pzs: number | null;
  total_lf: number | null;
  total_bundles: number | null;
  patrones_count: number | null;
  state: unknown;
}

@Injectable({
  providedIn: 'root'
})
export class ShipmentTallyService {
  constructor(private supabaseService: SupabaseService) {}

  async getShipmentTallies(): Promise<ShipmentRecord[]> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('shipment_tallies')
        .select('*')
        .order('fecha', { ascending: false });

      if (error) throw error;
      return (data || []).map((row) => this.fromRow(row as ShipmentRecordRow));
    } catch (error) {
      console.error('Error al obtener shipment tallies:', error);
      return [];
    }
  }

  async getShipmentTally(id: string): Promise<ShipmentRecord | null> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('shipment_tallies')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data ? this.fromRow(data as ShipmentRecordRow) : null;
    } catch (error) {
      console.error('Error al obtener shipment tally:', error);
      return null;
    }
  }

  async saveShipmentTally(input: {
    id?: string | null;
    state: any;
    totals: { pzs: number; lf: number; bundles: number; proPacks: number };
  }): Promise<{ success: boolean; error?: string; id?: string }> {
    try {
      const row = {
        fecha: input.state.fechaOrden || new Date().toISOString().slice(0, 10),
        cliente: input.state.shipTo || '',
        barrote: input.state.barrote || '',
        millorder: input.state.millorder || '',
        total_pzs: Number(input.totals.pzs || 0),
        total_lf: Number(input.totals.lf || 0),
        total_bundles: Number(input.totals.bundles || 0),
        total_propacks: Number(input.totals.proPacks || 0),
        patrones_count: input.state.patterns?.length || 0,
        state: input.state
      };

      if (input.id) {
        const { error } = await this.supabaseService.client
          .from('shipment_tallies')
          .update(row)
          .eq('id', input.id);

        if (error) throw error;
        return { success: true, id: input.id };
      }

      const { data, error } = await this.supabaseService.client
        .from('shipment_tallies')
        .insert(row)
        .select('id')
        .single();

      if (error) throw error;
      return { success: true, id: data.id };
    } catch (error: any) {
      console.error('Error al guardar shipment tally:', error);
      return { success: false, error: error.message };
    }
  }

  async deleteShipmentTally(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('shipment_tallies')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al eliminar shipment tally:', error);
      return { success: false, error: error.message };
    }
  }

  private fromRow(row: ShipmentRecordRow): ShipmentRecord {
    return {
      id: row.id,
      fecha: row.fecha || '',
      cliente: row.cliente || '',
      barrote: row.barrote || '',
      millorder: row.millorder || '',
      totalPzs: Number(row.total_pzs || 0),
      totalLF: Number(row.total_lf || 0),
      totalBundles: Number(row.total_bundles || 0),
      patronesCount: Number(row.patrones_count || 0),
      state: row.state
    };
  }
}
