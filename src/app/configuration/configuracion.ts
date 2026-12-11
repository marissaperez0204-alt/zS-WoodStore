import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { MenuPermisoDirective } from '../services/menu-permiso.directive';
import { InfoSesion, SesionService } from '../services/sesion.service';

@Component({
  selector: 'app-configuracion',
  standalone: true,
  templateUrl: './configuracion.html',
  imports: [CommonModule, FormsModule, RouterModule, MenuPermisoDirective],
  styleUrls: ['./configuracion.css']
})
export class ConfiguracionComponent implements OnInit, OnDestroy {
  userEmail: string = '';
  userName: string = '';

  showModalPassword = signal(false);
  passwordActual: string = '';
  passwordNueva: string = '';
  passwordConfirmar: string = '';
  mostrarPasswordActual: boolean = false;
  mostrarPasswordNueva: boolean = false;
  mostrarPasswordConfirmar: boolean = false;

  showModalEditarPerfil = signal(false);
  editUserName: string = '';
  editUserEmail: string = '';
  editPasswordActual: string = '';

  isLoading = signal(false);
  mensajeExito: string = '';
  mensajeError: string = '';
  menuAbierto: boolean = false;

  // Informacion de la sesion (tipo de sesion, token y su vencimiento)
  infoSesion = signal<InfoSesion | null>(null);
  ahora = signal(Date.now());
  renovandoToken = signal(false);
  private reloj?: ReturnType<typeof setInterval>;

  /** Tiempo que le queda al access token, como mm:ss. */
  tiempoRestante = computed(() => {
    const vence = this.infoSesion()?.tokenVence?.getTime();
    if (!vence) return '—';
    const seg = Math.max(0, Math.floor((vence - this.ahora()) / 1000));
    const m = Math.floor(seg / 60);
    return `${m}:${String(seg % 60).padStart(2, '0')}`;
  });

  constructor(
    private authService: AuthService,
    private sesionService: SesionService
  ) {}

  ngOnInit() {
    this.cargarInformacionUsuario();
    this.cargarSesion();
    let tics = 0;
    this.reloj = setInterval(() => {
      this.ahora.set(Date.now());
      // Cada 15 s se vuelve a leer la sesion (por si la app renovo el token sola)
      if (++tics % 15 === 0) this.cargarSesion();
    }, 1000);

    this.authService.user$.subscribe((user) => {
      if (user) {
        this.cargarInformacionUsuario();
      }
    });
  }

  cargarInformacionUsuario() {
    const user = this.authService.getCurrentUser();

    if (user) {
      this.userEmail = user.email || 'No disponible';
      const userData = this.authService.getUserData();
      this.userName = userData?.username || user.user_metadata?.['username'] || this.userEmail.split('@')[0];
    }
  }

  abrirModalPassword() {
    this.limpiarFormularioPassword();
    this.showModalPassword.set(true);
  }

  cerrarModalPassword() {
    this.showModalPassword.set(false);
    this.limpiarFormularioPassword();
  }

  limpiarFormularioPassword() {
    this.passwordActual = '';
    this.passwordNueva = '';
    this.passwordConfirmar = '';
    this.mostrarPasswordActual = false;
    this.mostrarPasswordNueva = false;
    this.mostrarPasswordConfirmar = false;
    this.mensajeError = '';
    this.mensajeExito = '';
  }

  async cambiarPassword() {
    this.mensajeError = '';
    this.mensajeExito = '';

    if (!this.passwordActual || !this.passwordNueva || !this.passwordConfirmar) {
      this.mostrarMensajeError('Todos los campos son obligatorios');
      return;
    }

    if (this.passwordNueva.length < 6) {
      this.mostrarMensajeError('La nueva contrasena debe tener al menos 6 caracteres');
      return;
    }

    if (this.passwordNueva !== this.passwordConfirmar) {
      this.mostrarMensajeError('Las contrasenas nuevas no coinciden');
      return;
    }

    if (this.passwordActual === this.passwordNueva) {
      this.mostrarMensajeError('La nueva contrasena debe ser diferente a la actual');
      return;
    }

    this.isLoading.set(true);

    try {
      const resultado = await this.authService.changePassword(this.passwordActual, this.passwordNueva);

      if (resultado.success) {
        this.mostrarMensajeExito('Contrasena actualizada correctamente');
        setTimeout(() => this.cerrarModalPassword(), 2000);
      } else {
        this.mostrarMensajeError(resultado.error || 'No se pudo cambiar la contrasena');
      }
    } catch (error: any) {
      this.mostrarMensajeError('Error al cambiar la contrasena: ' + error.message);
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy() {
    if (this.reloj) clearInterval(this.reloj);
  }

  async cargarSesion() {
    try {
      this.infoSesion.set(await this.sesionService.info());
    } catch {
      this.infoSesion.set(null);
    }
  }

  async renovarToken() {
    this.renovandoToken.set(true);
    try {
      await this.sesionService.renovar();
      await this.cargarSesion();
      this.mostrarMensajeExito('Token renovado: se emitio un access token nuevo');
    } catch (error: any) {
      this.mostrarMensajeError('No se pudo renovar el token: ' + error.message);
    } finally {
      this.renovandoToken.set(false);
    }
  }

  async cerrarSesion() {
    if (confirm('Estas seguro de que deseas cerrar sesion?')) {
      await this.authService.logout();
    }
  }

  async cerrarSesionTodos() {
    if (confirm('Se cerrara tu sesion en TODAS las computadoras y navegadores donde hayas entrado. Continuar?')) {
      await this.authService.logout(true);
    }
  }

  mostrarMensajeExito(mensaje: string) {
    this.mensajeExito = mensaje;
    setTimeout(() => {
      this.mensajeExito = '';
    }, 3000);
  }

  mostrarMensajeError(mensaje: string) {
    this.mensajeError = mensaje;
    setTimeout(() => {
      this.mensajeError = '';
    }, 5000);
  }

  abrirModalEditarPerfil() {
    this.editUserName = this.userName;
    this.editUserEmail = this.userEmail;
    this.editPasswordActual = '';
    this.showModalEditarPerfil.set(true);
  }

  cerrarModalEditarPerfil() {
    this.showModalEditarPerfil.set(false);
    this.editUserName = '';
    this.editUserEmail = '';
    this.editPasswordActual = '';
  }

  async actualizarPerfil() {
    if (!this.editUserName || !this.editUserEmail || !this.editPasswordActual) {
      this.mostrarMensajeError('Por favor completa todos los campos');
      return;
    }

    this.isLoading.set(true);

    try {
      const resultado = await this.authService.updateProfile(
        this.editUserName,
        this.editUserEmail,
        this.editPasswordActual
      );

      if (resultado.success) {
        this.mostrarMensajeExito('Perfil actualizado correctamente');
        this.cerrarModalEditarPerfil();
        this.cargarInformacionUsuario();
      } else {
        this.mostrarMensajeError('Error al actualizar perfil: ' + resultado.error);
      }
    } catch (error: any) {
      this.mostrarMensajeError('Error al actualizar perfil: ' + error.message);
    } finally {
      this.isLoading.set(false);
    }
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  togglePasswordActual() {
    this.mostrarPasswordActual = !this.mostrarPasswordActual;
  }

  togglePasswordNueva() {
    this.mostrarPasswordNueva = !this.mostrarPasswordNueva;
  }

  togglePasswordConfirmar() {
    this.mostrarPasswordConfirmar = !this.mostrarPasswordConfirmar;
  }
}
