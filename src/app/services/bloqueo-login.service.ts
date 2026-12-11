import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

/** Estado de una cuenta segun la base de datos (supabase/seguridad/04_bloqueo_login.sql). */
export interface EstadoLogin {
  bloqueado: boolean;
  segundos_restantes: number;
  intentos_restantes: number;
}

/** Fila de la tabla intentos_login (solo la puede leer un admin). */
export interface IntentoLogin {
  email: string;
  fallidos: number;
  primer_fallo: string | null;
  ultimo_fallo: string | null;
  bloqueado_hasta: string | null;
}

/**
 * Bloqueo de cuentas por demasiados intentos fallidos.
 * Las reglas y el conteo viven en la base de datos; si el SQL aun no se aplico,
 * todos los metodos devuelven null y el login funciona como antes.
 */
@Injectable({ providedIn: 'root' })
export class BloqueoLoginService {
  constructor(private supabaseService: SupabaseService) {}

  /** Consulta si la cuenta esta bloqueada (antes de intentar entrar). */
  async estado(email: string): Promise<EstadoLogin | null> {
    return this.llamar('estado_login', email);
  }

  /** Reporta una contrasena incorrecta y devuelve el estado actualizado. */
  async registrarFallido(email: string): Promise<EstadoLogin | null> {
    return this.llamar('registrar_login_fallido', email);
  }

  /** Cuentas con intentos fallidos recientes o bloqueadas (solo admin). */
  async listar(): Promise<IntentoLogin[] | null> {
    const { data, error } = await this.supabaseService.client
      .from('intentos_login')
      .select('*')
      .order('ultimo_fallo', { ascending: false });
    if (error) return null;
    return (data ?? []) as IntentoLogin[];
  }

  /** Desbloquea una cuenta (solo admin; la base de datos lo verifica). */
  async desbloquear(email: string): Promise<void> {
    const { error } = await this.supabaseService.client.rpc('desbloquear_cuenta', { p_email: email });
    if (error) throw new Error(error.message);
  }

  /** Texto para el usuario cuando su cuenta esta bloqueada. */
  mensajeBloqueo(segundos: number): string {
    const minutos = Math.max(1, Math.ceil(segundos / 60));
    return (
      `Cuenta bloqueada por demasiados intentos fallidos. Intenta de nuevo en ${minutos} ` +
      `minuto${minutos === 1 ? '' : 's'} o pide a un administrador que la desbloquee.`
    );
  }

  private async llamar(funcion: string, email: string): Promise<EstadoLogin | null> {
    try {
      const { data, error } = await this.supabaseService.client.rpc(funcion, { p_email: email });
      if (error || !data) return null;
      const d = data as Partial<EstadoLogin>;
      return {
        bloqueado: !!d.bloqueado,
        segundos_restantes: Number(d.segundos_restantes ?? 0),
        intentos_restantes: Number(d.intentos_restantes ?? 0)
      };
    } catch {
      return null;
    }
  }
}
