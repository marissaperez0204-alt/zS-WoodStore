import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

/** Datos de la sesion actual, para mostrarlos en Configuracion. */
export interface InfoSesion {
  email: string;
  /** Como se autentico: 'password' = correo y contrasena. */
  metodo: string;
  /** Algoritmo de firma del token (por ejemplo HS256 o ES256). */
  algoritmo: string;
  ultimoInicio: string | null;
  tokenEmitido: Date | null;
  tokenVence: Date | null;
  /** Identificador de la sesion en el servidor (recortado). */
  sesionId: string;
  /** Nivel de autenticacion: aal1 = un factor (contrasena), aal2 = con verificacion en 2 pasos. */
  nivel: string;
  tieneRefreshToken: boolean;
}

/**
 * Informacion de la sesion: la app usa autenticacion por contrasena y mantiene la sesion
 * con tokens JWT (access token de 1 hora + refresh token de un solo uso) de Supabase Auth.
 * Nunca muestra los tokens completos.
 */
@Injectable({ providedIn: 'root' })
export class SesionService {
  constructor(private supabaseService: SupabaseService) {}

  async info(): Promise<InfoSesion | null> {
    const { data } = await this.supabaseService.client.auth.getSession();
    const sesion = data.session;
    if (!sesion) return null;

    const encabezado = this.decodificar(sesion.access_token, 0);
    const datos = this.decodificar(sesion.access_token, 1);
    const amr = Array.isArray(datos['amr']) ? (datos['amr'] as { method?: string }[]) : [];
    const sesionId = String(datos['session_id'] ?? '');

    return {
      email: sesion.user?.email ?? '',
      metodo: amr[0]?.method ?? 'password',
      algoritmo: String(encabezado['alg'] ?? '—'),
      ultimoInicio: sesion.user?.last_sign_in_at ?? null,
      tokenEmitido: this.fecha(datos['iat']),
      tokenVence: this.fecha(datos['exp'] ?? sesion.expires_at),
      sesionId: sesionId ? `${sesionId.slice(0, 8)}…` : '—',
      nivel: String(datos['aal'] ?? 'aal1'),
      tieneRefreshToken: !!sesion.refresh_token
    };
  }

  /** Pide un access token nuevo usando el refresh token (lo mismo que hace la app sola). */
  async renovar(): Promise<void> {
    const { error } = await this.supabaseService.client.auth.refreshSession();
    if (error) throw new Error(error.message);
  }

  /** Lee el encabezado (0) o los datos (1) de un JWT. No valida la firma: solo es para mostrar. */
  private decodificar(token: string, parte: 0 | 1): Record<string, unknown> {
    try {
      const b64 = (token.split('.')[parte] ?? '').replace(/-/g, '+').replace(/_/g, '/');
      const relleno = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const bytes = Uint8Array.from(atob(relleno), (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return {};
    }
  }

  private fecha(segundos: unknown): Date | null {
    const n = Number(segundos);
    return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : null;
  }
}
