import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import {
  ALIAS_DE_ROL,
  PERMISOS_POR_ROL,
  ROL_POR_DEFECTO,
  RUTAS_PUBLICAS,
  SECCIONES,
  Seccion
} from './permisos.config';

/**
 * Control de acceso por rol.
 *
 * El rol se consulta directamente a Supabase (tabla `usuarios`, solo lectura) y NO se toma de
 * localStorage, porque localStorage lo puede editar cualquier persona desde el navegador.
 */
@Injectable({ providedIn: 'root' })
export class PermisosService {
  private readonly rolActual = signal<string | null>(null);
  /** Rol normalizado del usuario en sesion (null mientras no se ha cargado o sin sesion). */
  readonly rol = this.rolActual.asReadonly();

  private carga: Promise<string | null> | null = null;

  constructor(private supabaseService: SupabaseService) {
    // Si cambia la sesion (otro usuario entra o se cierra sesion) se vuelve a leer el rol.
    this.supabaseService.client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        this.carga = null;
        this.rolActual.set(null);
      } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // Fuera del callback: supabase-js no permite esperar otras llamadas aqui dentro.
        setTimeout(() => this.cargarRol(true), 0);
      }
    });
  }

  /** Devuelve el rol del usuario en sesion, consultandolo una vez por sesion. */
  cargarRol(forzar = false): Promise<string | null> {
    if (!this.carga || forzar) {
      this.carga = this.leerRolDeSupabase().then((rol) => {
        this.rolActual.set(rol);
        return rol;
      });
    }
    return this.carga;
  }

  /** Indica si el rol dado puede abrir la ruta (por ejemplo '/clientes' o 'clientes'). */
  puedeAcceder(ruta: string, rol: string | null = this.rolActual()): boolean {
    const seccion = this.seccionDeRuta(ruta);
    if (RUTAS_PUBLICAS.includes(seccion)) return true;
    if (!rol) return false;

    const permisos = PERMISOS_POR_ROL[rol] ?? PERMISOS_POR_ROL[ROL_POR_DEFECTO];
    return permisos === '*' || permisos.includes(seccion as Seccion);
  }

  /** Primera seccion permitida para el rol (a donde se manda al usuario si entra a una prohibida). */
  primeraSeccionPermitida(rol: string | null = this.rolActual()): string {
    const seccion = (Object.keys(SECCIONES) as Seccion[]).find((s) => this.puedeAcceder(s, rol));
    return seccion ? `/${seccion}` : '/login';
  }

  private async leerRolDeSupabase(): Promise<string | null> {
    const { data: auth } = await this.supabaseService.client.auth.getUser();
    if (!auth.user) return null;

    const { data, error } = await this.supabaseService.client
      .from('usuarios')
      .select('rol')
      .eq('id', auth.user.id)
      .maybeSingle<{ rol: string | null }>();

    if (error) {
      // Ante cualquier error se aplica el rol mas restringido (nunca se da acceso de mas).
      console.error('No se pudo leer el rol del usuario:', error);
      return ROL_POR_DEFECTO;
    }

    return this.normalizarRol(data?.rol);
  }

  private normalizarRol(rol: string | null | undefined): string {
    const limpio = (rol ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
    const nombre = ALIAS_DE_ROL[limpio] ?? limpio;
    return nombre in PERMISOS_POR_ROL ? nombre : ROL_POR_DEFECTO;
  }

  private seccionDeRuta(ruta: string): string {
    return ruta.split(/[?#]/)[0].replace(/^\/+/, '').split('/')[0];
  }
}
