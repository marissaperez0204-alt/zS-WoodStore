import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  imports: [CommonModule, FormsModule],
  styleUrls: ['./login.css']
})
export class LoginComponent {
  email: string = '';
  password: string = '';
  isLoading = signal(false);
  showErrorModal = signal(false);
  errorMessage = signal('');

  constructor(private authService: AuthService) {}

  async login() {
    if (!this.email || !this.password) {
      this.showError('Por favor ingresa email y contraseña');
      return;
    }

    this.isLoading.set(true);
    
    try {
      const result = await this.authService.login(this.email, this.password);
      
      if (!result.success) {
        this.showError(result.error || 'Error al iniciar sesión');
      }
      // Si es exitoso, el router navegará automáticamente
      
    } catch (error: any) {
      console.error('Error en login:', error);
      this.showError('Error de conexión. Verifica tu internet.');
    } finally {
      this.isLoading.set(false);
    }
  }

  showError(message: string) {
    this.errorMessage.set(message);
    this.showErrorModal.set(true);
  }

  closeErrorModal() {
    this.showErrorModal.set(false);
    this.errorMessage.set('');
  }
}