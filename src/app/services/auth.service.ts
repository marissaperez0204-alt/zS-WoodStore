import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { User } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { PermisosService } from './permisos.service';
import { BloqueoLoginService } from './bloqueo-login.service';

export interface UserData {
  uid: string;
  email: string;
  username?: string;
  rol?: string;
  fechaCreacion?: Date;
}

interface UsuarioRow {
  id: string;
  email: string;
  username: string | null;
  rol: string | null;
  fecha_creacion: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  user$: Observable<User | null>;
  private currentUser: User | null = null;

  constructor(
    private supabaseService: SupabaseService,
    private router: Router,
    private permisosService: PermisosService,
    private bloqueoLogin: BloqueoLoginService
  ) {
    this.user$ = new Observable((observer) => {
      this.supabaseService.client.auth.getUser().then(({ data }) => {
        this.currentUser = data.user;
        observer.next(data.user);
      });

      const { data } = this.supabaseService.client.auth.onAuthStateChange((_event, session) => {
        this.currentUser = session?.user ?? null;
        observer.next(this.currentUser);
      });

      return () => data.subscription.unsubscribe();
    });

    this.supabaseService.client.auth.getUser().then(({ data }) => {
      this.currentUser = data.user;
    });
  }

  async login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    if (!this.supabaseService.isConfigured()) {
      return {
        success: false,
        error: 'Supabase no está configurado. Agrega SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY antes de iniciar sesión.'
      };
    }

    try {
      // Seguridad: no intentar entrar si la cuenta esta bloqueada por intentos fallidos
      const estado = await this.bloqueoLogin.estado(email);
      if (estado?.bloqueado) {
        return { success: false, error: this.bloqueoLogin.mensajeBloqueo(estado.segundos_restantes) };
      }

      const { data, error } = await this.supabaseService.client.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        return { success: false, error: await this.mensajeLoginFallido(email, error.message) };
      }

      this.currentUser = data.user;
      await this.getUserDataAsync(data.user.id);
      // Leer el rol de este usuario antes de entrar (por si antes habia otro usuario en el navegador)
      const rol = await this.permisosService.cargarRol(true);
      await this.router.navigate([this.permisosService.primeraSeccionPermitida(rol)]);
      return { success: true };
    } catch (error: any) {
      console.error('Error en login:', error);
      return { success: false, error: this.getErrorMessage(error.message) };
    }
  }

  /**
   * Cuenta el intento fallido (bloqueo por intentos) y arma el mensaje para el usuario.
   * Si la base de datos rechazo el acceso porque la cuenta ya estaba bloqueada, lo explica.
   */
  private async mensajeLoginFallido(email: string, mensaje: string): Promise<string> {
    const m = (mensaje || '').toLowerCase();

    if (m.includes('invalid login credentials')) {
      const estado = await this.bloqueoLogin.registrarFallido(email);
      if (estado?.bloqueado) {
        return this.bloqueoLogin.mensajeBloqueo(estado.segundos_restantes);
      }
      const base = this.getErrorMessage(mensaje);
      if (estado && estado.intentos_restantes > 0) {
        return estado.intentos_restantes === 1
          ? `${base}. Último intento antes de que la cuenta se bloquee.`
          : `${base}. Te quedan ${estado.intentos_restantes} intentos antes de que la cuenta se bloquee.`;
      }
      return base;
    }

    if (m.includes('bloqueada') || m.includes('database error')) {
      const estado = await this.bloqueoLogin.estado(email);
      if (estado?.bloqueado) {
        return this.bloqueoLogin.mensajeBloqueo(estado.segundos_restantes);
      }
      return 'No se pudo iniciar sesión: la cuenta puede estar bloqueada temporalmente. Intenta más tarde.';
    }

    return this.getErrorMessage(mensaje);
  }

  private async getUserDataAsync(uid: string): Promise<void> {
    const userData = await this.getUserDataFromSupabase(uid);
    if (userData) {
      localStorage.setItem('userData', JSON.stringify(userData));
    }
  }

  async register(
    email: string,
    password: string,
    username?: string,
    rol: string = 'usuario'
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.supabaseService.isConfigured()) {
      return {
        success: false,
        error: 'Supabase no está configurado. Agrega las credenciales del proyecto primero.'
      };
    }

    try {
      const { data, error } = await this.supabaseService.client.auth.signUp({
        email,
        password,
        options: {
          data: {
            username: username || email.split('@')[0],
            rol
          }
        }
      });

      if (error) {
        return { success: false, error: this.getErrorMessage(error.message) };
      }

      if (data.user && data.session) {
        const userData: UserData = {
          uid: data.user.id,
          email,
          username: username || email.split('@')[0],
          rol,
          fechaCreacion: new Date()
        };

        await this.upsertUserData(userData);
        localStorage.setItem('userData', JSON.stringify(userData));
        await this.router.navigate(['/main']);
      }

      return { success: true };
    } catch (error: any) {
      console.error('Error en registro:', error);
      return { success: false, error: this.getErrorMessage(error.message) };
    }
  }

  /**
   * Cierra la sesion: Supabase revoca el refresh token (ya no se puede renovar) y se borran
   * los tokens guardados en el navegador. Con todosLosDispositivos se cierran tambien las
   * sesiones abiertas en otras computadoras o navegadores.
   */
  async logout(todosLosDispositivos = false): Promise<void> {
    try {
      await this.supabaseService.client.auth.signOut(
        todosLosDispositivos ? { scope: 'global' } : { scope: 'local' }
      );
      this.currentUser = null;
      localStorage.removeItem('userData');
      await this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }

  getCurrentUser(): User | null {
    return this.currentUser;
  }

  async getCurrentUserAsync(): Promise<User | null> {
    const { data, error } = await this.supabaseService.client.auth.getUser();
    if (error) {
      this.currentUser = null;
      return null;
    }

    this.currentUser = data.user;
    return data.user;
  }

  getUserData(): UserData | null {
    const data = localStorage.getItem('userData');
    return data ? JSON.parse(data) : null;
  }

  async getUserDataFromSupabase(uid: string): Promise<UserData | null> {
    try {
      const { data, error } = await this.supabaseService.client
        .from('usuarios')
        .select('id,email,username,rol,fecha_creacion')
        .eq('id', uid)
        .maybeSingle<UsuarioRow>();

      if (error) {
        console.error('Error al obtener datos del usuario:', error);
        return null;
      }

      if (!data) {
        const user = await this.getCurrentUserAsync();
        if (!user) return null;

        const fallback: UserData = {
          uid: user.id,
          email: user.email || '',
          username: user.user_metadata?.['username'] || user.email?.split('@')[0] || '',
          rol: user.user_metadata?.['rol'] || 'usuario',
          fechaCreacion: new Date()
        };

        await this.upsertUserData(fallback);
        return fallback;
      }

      return {
        uid: data.id,
        email: data.email,
        username: data.username || data.email.split('@')[0],
        rol: data.rol || 'usuario',
        fechaCreacion: data.fecha_creacion ? new Date(data.fecha_creacion) : undefined
      };
    } catch (error) {
      console.error('Error al obtener datos del usuario:', error);
      return null;
    }
  }

  isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  async updateProfile(
    username: string,
    email: string,
    currentPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const user = await this.getCurrentUserAsync();
      if (!user || !user.email) {
        return { success: false, error: 'No hay usuario autenticado' };
      }

      const { error: reauthError } = await this.supabaseService.client.auth.signInWithPassword({
        email: user.email,
        password: currentPassword
      });

      if (reauthError) {
        return { success: false, error: this.getErrorMessage(reauthError.message) };
      }

      const { data, error } = await this.supabaseService.client.auth.updateUser({
        email,
        data: { username }
      });

      if (error) {
        return { success: false, error: this.getErrorMessage(error.message) };
      }

      const uid = data.user.id;
      const userData: UserData = {
        uid,
        email,
        username,
        rol: this.getUserData()?.rol || 'usuario',
        fechaCreacion: this.getUserData()?.fechaCreacion
      };

      await this.upsertUserData(userData);
      localStorage.setItem('userData', JSON.stringify(userData));
      this.currentUser = data.user;

      return { success: true };
    } catch (error: any) {
      console.error('Error al actualizar perfil:', error);
      return { success: false, error: this.getErrorMessage(error.message) };
    }
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const user = await this.getCurrentUserAsync();
      if (!user || !user.email) {
        return { success: false, error: 'No hay usuario autenticado' };
      }

      const { error: reauthError } = await this.supabaseService.client.auth.signInWithPassword({
        email: user.email,
        password: currentPassword
      });

      if (reauthError) {
        return { success: false, error: this.getErrorMessage(reauthError.message) };
      }

      const { error } = await this.supabaseService.client.auth.updateUser({
        password: newPassword
      });

      if (error) {
        return { success: false, error: this.getErrorMessage(error.message) };
      }

      return { success: true };
    } catch (error: any) {
      console.error('Error al cambiar contraseña:', error);
      return { success: false, error: this.getErrorMessage(error.message) };
    }
  }

  private async upsertUserData(userData: UserData): Promise<void> {
    // Seguridad: la app nunca escribe el rol. Si no, cualquier usuario podria subirse de nivel
    // editando localStorage. El rol solo se asigna desde Supabase (columna `rol`, por defecto 'usuario').
    const { error } = await this.supabaseService.client
      .from('usuarios')
      .upsert({
        id: userData.uid,
        email: userData.email,
        username: userData.username || userData.email.split('@')[0]
      });

    if (error) {
      console.warn('No se pudieron guardar los datos del usuario:', error);
    }
  }

  private getErrorMessage(errorMessage: string = ''): string {
    const normalized = errorMessage.toLowerCase();

    if (normalized.includes('invalid login') || normalized.includes('invalid credentials')) {
      return 'Email o contraseña incorrectos';
    }
    if (normalized.includes('email not confirmed')) {
      return 'Confirma tu correo electrónico antes de iniciar sesión';
    }
    if (normalized.includes('already registered') || normalized.includes('already exists')) {
      return 'El email ya está en uso';
    }
    if (normalized.includes('password')) {
      return 'La contraseña no cumple los requisitos o es incorrecta';
    }
    if (normalized.includes('network')) {
      return 'Error de conexión. Verifica tu internet';
    }

    return errorMessage || 'No se pudo completar la operación';
  }
}
