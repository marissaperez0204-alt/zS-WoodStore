import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MenuPermisoDirective } from '../services/menu-permiso.directive';
import { ArchivoDocumento, DocumentosService } from '../services/documentos.service';
import { PermisosService } from '../services/permisos.service';
import { CARPETAS_DOCUMENTOS, CarpetaDocumentos, DOCUMENTOS_MAX_BYTES } from '../services/permisos.config';

type Eliminacion =
  | { tipo: 'archivo'; archivo: ArchivoDocumento }
  | { tipo: 'carpeta'; nombre: string };

@Component({
  selector: 'app-documentos',
  standalone: true,
  templateUrl: './documentos.component.html',
  styleUrls: ['./documentos.component.css'],
  imports: [CommonModule, FormsModule, RouterModule, MenuPermisoDirective]
})
export class DocumentosComponent implements OnInit {
  private readonly documentos = inject(DocumentosService);
  private readonly permisos = inject(PermisosService);

  readonly maxMb = DOCUMENTOS_MAX_BYTES / 1024 / 1024;

  menuAbierto = false;

  /** Ruta actual, por ejemplo ['ventas', '2026']. Vacia = pantalla de carpetas principales. */
  readonly ruta = signal<string[]>([]);
  readonly carpetas = signal<string[]>([]);
  readonly archivos = signal<ArchivoDocumento[]>([]);
  readonly cargando = signal(false);
  readonly subiendo = signal(false);
  readonly arrastrando = signal(false);
  readonly mensaje = signal<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  readonly showNuevaCarpeta = signal(false);
  nombreNuevaCarpeta = '';
  readonly aEliminar = signal<Eliminacion | null>(null);

  readonly carpetasVisibles = computed(() => {
    const rol = this.permisos.rol();
    return CARPETAS_DOCUMENTOS.filter((c) => !!rol && c.ver.includes(rol));
  });

  readonly carpetaRaiz = computed(
    () => CARPETAS_DOCUMENTOS.find((c) => c.id === this.ruta()[0]) ?? null
  );

  readonly puedeModificar = computed(() => {
    const rol = this.permisos.rol();
    const carpeta = this.carpetaRaiz();
    return !!rol && !!carpeta && carpeta.modificar.includes(rol);
  });

  readonly rutaTexto = computed(() => this.ruta().join('/'));

  readonly textoEliminar = computed(() => {
    const e = this.aEliminar();
    if (!e) return '';
    return e.tipo === 'archivo'
      ? `el archivo "${e.archivo.nombre}"`
      : `la carpeta "${e.nombre}" con todo su contenido`;
  });

  async ngOnInit() {
    await this.permisos.cargarRol();
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  // Navegacion ------------------------------------------------------------------
  async abrirCarpetaRaiz(carpeta: CarpetaDocumentos) {
    this.ruta.set([carpeta.id]);
    await this.cargar();
  }

  async abrirSubcarpeta(nombre: string) {
    this.ruta.update((r) => [...r, nombre]);
    await this.cargar();
  }

  /** -1 = volver a las carpetas principales. */
  async irA(indice: number) {
    this.mensaje.set(null);
    if (indice < 0) {
      this.ruta.set([]);
      this.carpetas.set([]);
      this.archivos.set([]);
      return;
    }
    this.ruta.update((r) => r.slice(0, indice + 1));
    await this.cargar();
  }

  nombreSegmento(segmento: string, indice: number): string {
    return indice === 0 ? this.carpetaRaiz()?.nombre ?? segmento : segmento;
  }

  async cargar() {
    if (!this.ruta().length) return;
    this.cargando.set(true);
    try {
      const contenido = await this.documentos.listar(this.rutaTexto());
      this.carpetas.set(contenido.carpetas);
      this.archivos.set(contenido.archivos);
    } catch (e) {
      this.carpetas.set([]);
      this.archivos.set([]);
      this.error(e);
    } finally {
      this.cargando.set(false);
    }
  }

  // Subir -------------------------------------------------------------------------
  async onArchivosSeleccionados(event: Event) {
    const input = event.target as HTMLInputElement;
    const archivos = Array.from(input.files ?? []);
    input.value = '';
    await this.subirArchivos(archivos);
  }

  onDragOver(event: DragEvent) {
    if (!this.puedeModificar()) return;
    event.preventDefault();
    this.arrastrando.set(true);
  }

  onDragLeave() {
    this.arrastrando.set(false);
  }

  async onDrop(event: DragEvent) {
    event.preventDefault();
    this.arrastrando.set(false);
    if (!this.puedeModificar()) return;
    await this.subirArchivos(Array.from(event.dataTransfer?.files ?? []));
  }

  private async subirArchivos(archivos: File[]) {
    if (!archivos.length) return;
    this.subiendo.set(true);
    this.mensaje.set(null);
    const errores: string[] = [];
    let subidos = 0;
    for (const archivo of archivos) {
      try {
        await this.documentos.subir(this.rutaTexto(), archivo);
        subidos++;
      } catch (e) {
        errores.push(e instanceof Error ? e.message : String(e));
      }
    }
    this.subiendo.set(false);
    await this.cargar();
    if (errores.length) {
      const prefijo = subidos ? `Se subieron ${subidos} archivo(s). ` : '';
      this.mensaje.set({ tipo: 'error', texto: prefijo + errores.join(' ') });
    } else {
      this.mensaje.set({ tipo: 'ok', texto: `Se subieron ${subidos} archivo(s).` });
    }
  }

  // Carpetas ------------------------------------------------------------------------
  abrirNuevaCarpeta() {
    this.nombreNuevaCarpeta = '';
    this.showNuevaCarpeta.set(true);
  }

  cerrarNuevaCarpeta() {
    this.showNuevaCarpeta.set(false);
  }

  async crearCarpeta() {
    try {
      const nombre = await this.documentos.crearCarpeta(this.rutaTexto(), this.nombreNuevaCarpeta);
      this.showNuevaCarpeta.set(false);
      await this.cargar();
      this.mensaje.set({ tipo: 'ok', texto: `Carpeta "${nombre}" creada.` });
    } catch (e) {
      this.error(e);
    }
  }

  // Descargar ---------------------------------------------------------------------
  async descargar(archivo: ArchivoDocumento) {
    try {
      const url = await this.documentos.enlaceDescarga(archivo);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.rel = 'noopener';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
    } catch (e) {
      this.error(e);
    }
  }

  // Eliminar ------------------------------------------------------------------------
  confirmarEliminarArchivo(archivo: ArchivoDocumento) {
    this.aEliminar.set({ tipo: 'archivo', archivo });
  }

  confirmarEliminarCarpeta(nombre: string) {
    this.aEliminar.set({ tipo: 'carpeta', nombre });
  }

  cancelarEliminar() {
    this.aEliminar.set(null);
  }

  async eliminar() {
    const objetivo = this.aEliminar();
    if (!objetivo) return;
    this.cargando.set(true);
    try {
      if (objetivo.tipo === 'archivo') {
        await this.documentos.eliminarArchivo(objetivo.archivo);
      } else {
        await this.documentos.eliminarCarpeta(`${this.rutaTexto()}/${objetivo.nombre}`);
      }
      this.mensaje.set({ tipo: 'ok', texto: 'Eliminado correctamente.' });
    } catch (e) {
      this.error(e);
    } finally {
      this.aEliminar.set(null);
      this.cargando.set(false);
      await this.cargar();
    }
  }

  // Utilidades --------------------------------------------------------------------
  formatoTamano(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  icono(archivo: ArchivoDocumento): string {
    const n = archivo.nombre.toLowerCase();
    const t = archivo.tipo;
    if (t === 'application/pdf' || n.endsWith('.pdf')) return 'picture_as_pdf';
    if (t.startsWith('image/')) return 'image';
    if (/\.(xlsx?|csv)$/.test(n)) return 'table_chart';
    if (/\.(pptx?)$/.test(n)) return 'slideshow';
    if (/\.(zip)$/.test(n)) return 'folder_zip';
    if (/\.(docx?|txt)$/.test(n)) return 'description';
    return 'insert_drive_file';
  }

  private error(e: unknown) {
    this.mensaje.set({ tipo: 'error', texto: e instanceof Error ? e.message : String(e) });
  }
}
