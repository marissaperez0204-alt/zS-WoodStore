import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { DOCUMENTOS_MAX_BYTES } from './permisos.config';
import { AuditoriaService } from './auditoria.service';

/** Archivo guardado en la seccion Documentos. */
export interface ArchivoDocumento {
  nombre: string;
  ruta: string;
  tamano: number;
  tipo: string;
  actualizado: string | null;
}

export interface ContenidoCarpeta {
  carpetas: string[];
  archivos: ArchivoDocumento[];
}

/** Archivo vacio que se usa para que exista una carpeta (Storage no tiene carpetas reales). */
const MARCADOR_CARPETA = '.keep';
const OCULTOS = new Set([MARCADOR_CARPETA, '.emptyFolderPlaceholder']);

/**
 * Documentos compartidos guardados en Supabase Storage (bucket privado "documentos").
 * Se puede entrar desde cualquier computadora y red con el login de la app.
 * Quien puede ver o modificar cada carpeta lo decide la base de datos
 * (supabase/seguridad/02_documentos_storage.sql), no solo esta pantalla.
 */
@Injectable({ providedIn: 'root' })
export class DocumentosService {
  private readonly bucket = 'documentos';

  constructor(
    private supabaseService: SupabaseService,
    private auditoria: AuditoriaService
  ) {}

  private get storage() {
    return this.supabaseService.client.storage.from(this.bucket);
  }

  /** Lista las subcarpetas y archivos de una ruta, por ejemplo 'ventas/2026'. */
  async listar(ruta: string): Promise<ContenidoCarpeta> {
    const { data, error } = await this.storage.list(ruta, {
      limit: 1000,
      sortBy: { column: 'name', order: 'asc' }
    });
    if (error) throw new Error(this.mensajeError(error.message));

    const carpetas: string[] = [];
    const archivos: ArchivoDocumento[] = [];
    for (const item of data ?? []) {
      if (OCULTOS.has(item.name)) continue;
      if (item.id === null) {
        carpetas.push(item.name);
      } else {
        const meta = (item.metadata ?? {}) as { size?: number; mimetype?: string };
        archivos.push({
          nombre: item.name,
          ruta: `${ruta}/${item.name}`,
          tamano: Number(meta.size ?? 0),
          tipo: meta.mimetype ?? '',
          actualizado: item.updated_at ?? item.created_at ?? null
        });
      }
    }
    return { carpetas, archivos };
  }

  /** Sube un archivo a la ruta indicada. No reemplaza archivos con el mismo nombre. */
  async subir(ruta: string, archivo: File): Promise<void> {
    if (archivo.size > DOCUMENTOS_MAX_BYTES) {
      throw new Error(`"${archivo.name}" pesa mas de ${DOCUMENTOS_MAX_BYTES / 1024 / 1024} MB.`);
    }
    const nombre = this.limpiarNombre(archivo.name);
    if (!nombre) throw new Error(`El nombre "${archivo.name}" no es valido.`);

    const { error } = await this.storage.upload(`${ruta}/${nombre}`, archivo, {
      contentType: archivo.type || 'application/octet-stream',
      upsert: false
    });
    if (error) throw new Error(this.mensajeError(error.message, archivo.name));
  }

  /** Crea una subcarpeta dentro de la ruta indicada. */
  async crearCarpeta(ruta: string, nombreCarpeta: string): Promise<string> {
    const nombre = this.limpiarNombre(nombreCarpeta, true);
    if (!nombre) throw new Error('Escribe un nombre de carpeta valido.');
    const marcador = new Blob([''], { type: 'text/plain' });
    const { error } = await this.storage.upload(`${ruta}/${nombre}/${MARCADOR_CARPETA}`, marcador, {
      contentType: 'text/plain',
      upsert: true
    });
    if (error) throw new Error(this.mensajeError(error.message));
    return nombre;
  }

  /** Devuelve un enlace temporal (1 minuto) para descargar el archivo. */
  async enlaceDescarga(archivo: ArchivoDocumento): Promise<string> {
    const { data, error } = await this.storage.createSignedUrl(archivo.ruta, 60, {
      download: archivo.nombre
    });
    if (error || !data?.signedUrl) throw new Error(this.mensajeError(error?.message ?? 'Sin enlace'));
    await this.auditoria.registrarDescarga(archivo.ruta);
    return data.signedUrl;
  }

  /** Borra un archivo. */
  async eliminarArchivo(archivo: ArchivoDocumento): Promise<void> {
    const { data, error } = await this.storage.remove([archivo.ruta]);
    if (error) throw new Error(this.mensajeError(error.message));
    if (!data?.length) throw new Error('No tienes permiso para borrar este archivo.');
  }

  /** Borra una carpeta con todo su contenido. */
  async eliminarCarpeta(ruta: string): Promise<void> {
    const rutas = await this.listarTodo(ruta);
    let borrados = 0;
    for (let i = 0; i < rutas.length; i += 100) {
      const { data, error } = await this.storage.remove(rutas.slice(i, i + 100));
      if (error) throw new Error(this.mensajeError(error.message));
      borrados += data?.length ?? 0;
    }
    if (rutas.length && !borrados) throw new Error('No tienes permiso para borrar esta carpeta.');
  }

  private async listarTodo(ruta: string, profundidad = 0): Promise<string[]> {
    if (profundidad > 10) return [];
    const { data, error } = await this.storage.list(ruta, { limit: 1000 });
    if (error) throw new Error(this.mensajeError(error.message));
    const rutas: string[] = [];
    for (const item of data ?? []) {
      const completa = `${ruta}/${item.name}`;
      if (item.id === null) rutas.push(...(await this.listarTodo(completa, profundidad + 1)));
      else rutas.push(completa);
    }
    return rutas;
  }

  /**
   * Deja solo letras, numeros, espacios y . _ - ( ) en el nombre.
   * Evita nombres que intenten salirse de la carpeta (por ejemplo "../").
   */
  limpiarNombre(nombre: string, esCarpeta = false): string {
    let limpio = (nombre ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9._ ()-]/g, '_')
      .replace(/\.{2,}/g, '.')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.\s]+/, '');
    if (esCarpeta) limpio = limpio.replace(/\./g, '_');
    return limpio.slice(0, 120);
  }

  private mensajeError(mensaje: string, archivo?: string): string {
    const m = mensaje.toLowerCase();
    if (m.includes('already exists') || m.includes('duplicate')) {
      return `Ya existe un archivo llamado "${archivo ?? ''}" en esta carpeta.`;
    }
    if (m.includes('row-level security') || m.includes('unauthorized') || m.includes('not authorized') || m.includes('403')) {
      return 'No tienes permiso para hacer esto en esta carpeta.';
    }
    if (m.includes('mime') || m.includes('not supported')) {
      return `El tipo de archivo de "${archivo ?? ''}" no esta permitido (PDF, imagenes, Office, TXT, CSV o ZIP).`;
    }
    if (m.includes('size') || m.includes('too large') || m.includes('payload')) {
      return `"${archivo ?? 'El archivo'}" es demasiado grande (maximo 50 MB).`;
    }
    if (m.includes('bucket not found')) {
      return 'Falta configurar Documentos en Supabase (ejecuta 02_documentos_storage.sql).';
    }
    return mensaje;
  }
}
