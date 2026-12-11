import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthService } from '../services/auth.service';
// Importamos onAuthStateChanged para detectar si el usuario llega tarde (F5)
import { Auth, updatePassword, EmailAuthProvider, reauthenticateWithCredential, onAuthStateChanged } from '@angular/fire/auth';

@Component({
  selector: 'app-configuracion',
  standalone: true,
  templateUrl: './configuracion.html',
  imports: [CommonModule, FormsModule, RouterModule],
  styleUrls: ['./configuracion.css']
})
export class ConfiguracionComponent implements OnInit {
  // Usuario
  userEmail: string = '';
  userName: string = '';
  
  // Cambio de contraseña
  showModalPassword = signal(false);
  passwordActual: string = '';
  passwordNueva: string = '';
  passwordConfirmar: string = '';
  mostrarPasswordActual: boolean = false;
  mostrarPasswordNueva: boolean = false;
  mostrarPasswordConfirmar: boolean = false;
  
  // Edición de perfil
  showModalEditarPerfil = signal(false);
  editUserName: string = '';
  editUserEmail: string = '';
  editPasswordActual: string = '';
  
  // Estados
  isLoading = signal(false);
  mensajeExito: string = '';
  mensajeError: string = '';
  
  // Menú
  menuAbierto: boolean = false;

  constructor(
    private authService: AuthService,
    private auth: Auth
  ) {}

  ngOnInit() {
    console.log('ngOnInit ejecutado');
    
    // 1. Intentamos cargar inmediatamente (Tu lógica original)
    this.cargarInformacionUsuario();
    
    // 2. CORRECCIÓN: Si diste F5, esperamos a que Firebase conecte y volvemos a cargar
    onAuthStateChanged(this.auth, (user) => {
      if (user) {
        // Si detectamos al usuario un momento después, actualizamos la info
        this.cargarInformacionUsuario();
      }
    });
  }

  // Tu función original intacta
  cargarInformacionUsuario() {
    console.log('cargarInformacionUsuario ejecutado');
    const user = this.authService.getCurrentUser();
    console.log('user:', user);
    
    if (user) {
      this.userEmail = user.email || 'No disponible';
      console.log('userEmail asignado:', this.userEmail);
      
      const userData = this.authService.getUserData();
      console.log('userData:', userData);
      this.userName = userData?.username || this.userEmail.split('@')[0];
      console.log('userName asignado:', this.userName);
    } else {
      console.log('No hay usuario autenticado');
    }
  }

  // Abrir modal de cambio de contraseña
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

  // Cambiar contraseña
  async cambiarPassword() {
    this.mensajeError = '';
    this.mensajeExito = '';

    // Validaciones
    if (!this.passwordActual || !this.passwordNueva || !this.passwordConfirmar) {
      this.mostrarMensajeError('⚠️ Todos los campos son obligatorios');
      return;
    }

    if (this.passwordNueva.length < 6) {
      this.mostrarMensajeError('⚠️ La nueva contraseña debe tener al menos 6 caracteres');
      return;
    }

    if (this.passwordNueva !== this.passwordConfirmar) {
      this.mostrarMensajeError('⚠️ Las contraseñas nuevas no coinciden');
      return;
    }

    if (this.passwordActual === this.passwordNueva) {
      this.mostrarMensajeError('⚠️ La nueva contraseña debe ser diferente a la actual');
      return;
    }

    this.isLoading.set(true);

    try {
      const user = this.auth.currentUser;
      
      if (!user || !user.email) {
        throw new Error('No hay usuario autenticado');
      }

      // Reautenticar usuario
      const credential = EmailAuthProvider.credential(user.email, this.passwordActual);
      await reauthenticateWithCredential(user, credential);

      // Actualizar contraseña
      await updatePassword(user, this.passwordNueva);

      this.mostrarMensajeExito('✅ Contraseña actualizada correctamente');
      
      setTimeout(() => {
        this.cerrarModalPassword();
      }, 2000);

    } catch (error: any) {
      console.error('Error al cambiar contraseña:', error);
      
      if (error.code === 'auth/wrong-password') {
        this.mostrarMensajeError('❌ La contraseña actual es incorrecta');
      } else if (error.code === 'auth/weak-password') {
        this.mostrarMensajeError('❌ La contraseña es muy débil');
      } else if (error.code === 'auth/requires-recent-login') {
        this.mostrarMensajeError('❌ Por seguridad, debes volver a iniciar sesión');
      } else {
        this.mostrarMensajeError('❌ Error al cambiar la contraseña: ' + error.message);
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  async cerrarSesion() {
    if (confirm('¿Estás seguro de que deseas cerrar sesión?')) {
      await this.authService.logout();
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

  // Métodos para edición de perfil
  abrirModalEditarPerfil() {
    console.log('Abriendo modal editar perfil');
    console.log('userName actual:', this.userName);
    console.log('userEmail actual:', this.userEmail);
    
    this.editUserName = this.userName;
    this.editUserEmail = this.userEmail;
    this.editPasswordActual = '';
    this.showModalEditarPerfil.set(true);
    
    console.log('showModalEditarPerfil después de set(true):', this.showModalEditarPerfil());
  }

  cerrarModalEditarPerfil() {
    console.log('Cerrando modal editar perfil');
    this.showModalEditarPerfil.set(false);
    
    console.log('showModalEditarPerfil después de set(false):', this.showModalEditarPerfil());
    this.editUserName = '';
    this.editUserEmail = '';
    this.editPasswordActual = '';
  }

  async actualizarPerfil() {
    if (!this.editUserName || !this.editUserEmail || !this.editPasswordActual) {
      this.mostrarMensajeError('❌ Por favor completa todos los campos');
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
        this.mostrarMensajeExito('✅ Perfil actualizado correctamente');
        this.cerrarModalEditarPerfil();
        this.cargarInformacionUsuario(); // Recargar información
      } else {
        this.mostrarMensajeError('❌ Error al actualizar perfil: ' + resultado.error);
      }
    } catch (error: any) {
      this.mostrarMensajeError('❌ Error al actualizar perfil: ' + error.message);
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