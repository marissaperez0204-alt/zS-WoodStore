import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Producto {
  id?: string;
  nombre: string;
  caracteristicas: string;
  codigo: string;
  precio: number;
  proveedor: string;
  stock: number;
  imagen: string;
  tipoPerfil: string;
  dimensiones: string;
  pesoPorPie: number;
  material: string;
  precioPorPie: number;
  precioPorBundle: number;
  codigoInterno: string;
  categoria: string;
  disponible: boolean;
  especificaciones: string;
}

interface ProductoRow {
  id?: string;
  nombre: string | null;
  caracteristicas: string | null;
  codigo: string | null;
  precio: number | null;
  proveedor: string | null;
  stock: number | null;
  imagen: string | null;
  tipo_perfil: string | null;
  dimensiones: string | null;
  peso_por_pie: number | null;
  material: string | null;
  precio_por_pie: number | null;
  precio_por_bundle: number | null;
  codigo_interno: string | null;
  categoria: string | null;
  disponible: boolean | null;
  especificaciones: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ProductoService {
  constructor(private supabaseService: SupabaseService) {}

  async getProductos(): Promise<Producto[]> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('productos')
        .select('*')
        .order('nombre', { ascending: true });

      if (error) throw error;
      return (data || []).map((row) => this.fromRow(row as ProductoRow));
    } catch (error) {
      console.error('Error al obtener productos:', error);
      return [];
    }
  }

  async agregarProducto(producto: Producto): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('productos')
        .insert(this.toRow(producto));

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al agregar producto:', error);
      return { success: false, error: error.message };
    }
  }

  async actualizarProducto(id: string, producto: Producto): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('productos')
        .update(this.toRow(producto))
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al actualizar producto:', error);
      return { success: false, error: error.message };
    }
  }

  async eliminarProducto(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabaseService.client
        .from('productos')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Error al eliminar producto:', error);
      return { success: false, error: error.message };
    }
  }

  private fromRow(row: ProductoRow): Producto {
    return {
      id: row.id,
      nombre: row.nombre || '',
      caracteristicas: row.caracteristicas || '',
      codigo: row.codigo || '',
      precio: Number(row.precio || 0),
      proveedor: row.proveedor || '',
      stock: Number(row.stock || 0),
      imagen: row.imagen || '',
      tipoPerfil: row.tipo_perfil || '',
      dimensiones: row.dimensiones || '',
      pesoPorPie: Number(row.peso_por_pie || 0),
      material: row.material || '',
      precioPorPie: Number(row.precio_por_pie || 0),
      precioPorBundle: Number(row.precio_por_bundle || 0),
      codigoInterno: row.codigo_interno || '',
      categoria: row.categoria || '',
      disponible: row.disponible ?? true,
      especificaciones: row.especificaciones || ''
    };
  }

  private toRow(producto: Producto) {
    return {
      nombre: producto.nombre,
      caracteristicas: producto.caracteristicas,
      codigo: producto.codigo,
      precio: Number(producto.precio || 0),
      proveedor: producto.proveedor,
      stock: Number(producto.stock || 0),
      imagen: producto.imagen || '',
      tipo_perfil: producto.tipoPerfil || '',
      dimensiones: producto.dimensiones || '',
      peso_por_pie: Number(producto.pesoPorPie || 0),
      material: producto.material || '',
      precio_por_pie: Number(producto.precioPorPie || 0),
      precio_por_bundle: Number(producto.precioPorBundle || 0),
      codigo_interno: producto.codigoInterno || '',
      categoria: producto.categoria || '',
      disponible: producto.disponible ?? true,
      especificaciones: producto.especificaciones || ''
    };
  }
}
