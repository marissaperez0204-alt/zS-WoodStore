import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MenuPermisoDirective } from '../services/menu-permiso.directive';
import {
  ACCIONES_AUDITORIA,
  AuditoriaService,
  EventoAuditoria,
  FiltrosAuditoria,
  SECCIONES_AUDITORIA
} from '../services/auditoria.service';
import { BloqueoLoginService, IntentoLogin } from '../services/bloqueo-login.service';

interface FilaDetalle {
  campo: string;
  antes: string;
  despues: string;
}

interface SesionVista {
  usuarioId: string;
  email: string;
  desde: string;
  hasta: string | null;
}

const OCULTOS_DETALLE = new Set(['id', 'created_at', 'updated_at', 'fecha_creacion']);

@Component({
  selector: 'app-auditoria',
  standalone: true,
  templateUrl: './auditoria.component.html',
  styleUrls: ['./auditoria.component.css'],
  imports: [CommonModule, FormsModule, RouterModule, MenuPermisoDirective]
})
export class AuditoriaComponent implements OnInit {
  private readonly auditoria = inject(AuditoriaService);
  private readonly bloqueoLogin = inject(BloqueoLoginService);

  readonly tamanoPagina = 50;
  readonly acciones = Object.entries(ACCIONES_AUDITORIA);
  readonly secciones = Object.entries(SECCIONES_AUDITORIA);

  menuAbierto = false;
  filtros: FiltrosAuditoria = this.filtrosVacios();

  readonly eventos = signal<EventoAuditoria[]>([]);
  readonly cargando = signal(false);
  readonly hayMas = signal(false);
  readonly error = signal<string | null>(null);
  readonly sesion = signal<SesionVista | null>(null);
  readonly detalle = signal<EventoAuditoria | null>(null);
  /** Cuentas con intentos fallidos o bloqueadas (null = bloqueo de login no instalado). */
  readonly intentos = signal<IntentoLogin[] | null>(null);
  readonly desbloqueando = signal<string | null>(null);
  private pagina = 0;

  readonly filasDetalle = computed<FilaDetalle[]>(() => {
    const e = this.detalle();
    if (!e) return [];
    const antes = e.datos_antes ?? {};
    const despues = e.datos_despues ?? {};
    const campos = e.campos_cambiados?.length
      ? e.campos_cambiados
      : Object.keys({ ...antes, ...despues }).filter((c) => !OCULTOS_DETALLE.has(c));
    return campos.map((campo) => ({
      campo,
      antes: this.texto(antes[campo]),
      despues: this.texto(despues[campo])
    }));
  });

  async ngOnInit() {
    await Promise.all([this.buscar(), this.cargarIntentos()]);
  }

  // Cuentas bloqueadas -------------------------------------------------------------------
  async cargarIntentos() {
    this.intentos.set(await this.bloqueoLogin.listar());
  }

  estaBloqueada(i: IntentoLogin): boolean {
    return !!i.bloqueado_hasta && new Date(i.bloqueado_hasta).getTime() > Date.now();
  }

  async desbloquear(i: IntentoLogin) {
    this.desbloqueando.set(i.email);
    try {
      await this.bloqueoLogin.desbloquear(i.email);
      await Promise.all([this.cargarIntentos(), this.buscar()]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.desbloqueando.set(null);
    }
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  // Consultas -----------------------------------------------------------------------
  async buscar() {
    this.pagina = 0;
    this.eventos.set([]);
    await this.cargarPagina();
  }

  async cargarMas() {
    this.pagina++;
    await this.cargarPagina();
  }

  private async cargarPagina() {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const s = this.sesion();
      const filtros: FiltrosAuditoria = s
        ? { usuarioId: s.usuarioId, desdeInstante: s.desde, hastaInstante: s.hasta ?? undefined }
        : this.filtros;
      const nuevos = await this.auditoria.listar(filtros, this.pagina, this.tamanoPagina);
      this.eventos.update((actuales) => [...actuales, ...nuevos]);
      this.hayMas.set(nuevos.length === this.tamanoPagina);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
      this.hayMas.set(false);
    } finally {
      this.cargando.set(false);
    }
  }

  async limpiar() {
    this.filtros = this.filtrosVacios();
    this.sesion.set(null);
    await this.buscar();
  }

  /** Muestra todo lo que hizo un usuario desde ese inicio de sesion hasta el siguiente. */
  async verSesion(evento: EventoAuditoria) {
    if (!evento.usuario_id) return;
    try {
      const hasta = await this.auditoria.siguienteInicioSesion(evento.usuario_id, evento.fecha);
      this.sesion.set({
        usuarioId: evento.usuario_id,
        email: evento.usuario_email ?? evento.usuario_id,
        desde: evento.fecha,
        hasta
      });
      await this.buscar();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    }
  }

  async salirDeSesion() {
    this.sesion.set(null);
    await this.buscar();
  }

  // Detalle ---------------------------------------------------------------------------
  verDetalle(evento: EventoAuditoria) {
    this.detalle.set(evento);
  }

  cerrarDetalle() {
    this.detalle.set(null);
  }

  tieneDetalle(e: EventoAuditoria): boolean {
    return !!(e.datos_antes || e.datos_despues);
  }

  // Exportar --------------------------------------------------------------------------
  exportarCsv() {
    const encabezado = ['Fecha', 'Usuario', 'Rol', 'Accion', 'Seccion', 'Registro', 'Campos cambiados'];
    const filas = this.eventos().map((e) => [
      new Date(e.fecha).toLocaleString(),
      e.usuario_email ?? '',
      e.rol ?? '',
      this.nombreAccion(e.accion),
      this.nombreSeccion(e.tabla),
      e.descripcion ?? e.registro_id ?? '',
      (e.campos_cambiados ?? []).join(', ')
    ]);
    const csv = [encabezado, ...filas].map((f) => f.map((c) => this.celdaCsv(c)).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
  }

  /**
   * Celda CSV segura: comillas escapadas y sin formulas (un valor que empiece con
   * = + - @ podria ejecutarse al abrir el archivo en Excel).
   */
  celdaCsv(valor: string): string {
    let v = String(valor ?? '');
    if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
    return `"${v.replace(/"/g, '""')}"`;
  }

  // Formato ---------------------------------------------------------------------------
  nombreAccion(accion: string): string {
    return ACCIONES_AUDITORIA[accion] ?? accion;
  }

  nombreSeccion(tabla: string): string {
    return SECCIONES_AUDITORIA[tabla] ?? tabla;
  }

  claseAccion(accion: string): string {
    if (accion === 'INICIO_SESION' || accion === 'DESBLOQUEAR_CUENTA') return 'sesion';
    if (accion === 'ELIMINAR' || accion === 'BORRAR_ARCHIVO' || accion === 'CUENTA_BLOQUEADA') return 'eliminar';
    if (accion === 'MODIFICAR') return 'modificar';
    if (accion === 'DESCARGAR_ARCHIVO') return 'descargar';
    return 'crear';
  }

  private texto(valor: unknown): string {
    if (valor === undefined || valor === null || valor === '') return '—';
    if (typeof valor === 'object') {
      const json = JSON.stringify(valor);
      return json.length > 300 ? json.slice(0, 300) + '…' : json;
    }
    return String(valor);
  }

  private filtrosVacios(): FiltrosAuditoria {
    return { email: '', accion: '', tabla: '', desde: '', hasta: '' };
  }
}
