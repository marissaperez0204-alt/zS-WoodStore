import { Injectable } from '@angular/core';
import { Auth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, User, onAuthStateChanged, updateProfile, updateEmail, EmailAuthProvider, reauthenticateWithCredential } from '@angular/fire/auth';
import { Firestore, doc, setDoc, getDoc, updateDoc } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { inject } from '@angular/core';

export interface UserData {
  uid: string;
  email: string;
  username?: string;
  rol?: string;
  fechaCreacion?: Date;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  user$: Observable<User | null>;
  private auth = inject(Auth);
  private firestore = inject(Firestore);
  private router = inject(Router);

  constructor() {
    this.user$ = new Observable((observer) => {
      const unsubscribe = onAuthStateChanged(this.auth, (user) => {
        observer.next(user);
      });
      return () => unsubscribe();
    });
  }

  async login(email: string, password: string): Promise<{success: boolean, error?: string}> {
    try {
      const userCredential = await signInWithEmailAndPassword(this.auth, email, password);
      
      // Navegar inmediatamente sin esperar Firestore
      this.router.navigate(['/main']);
      
      // Obtener datos de usuario en background sin bloquear el login
      this.getUserDataAsync(userCredential.user.uid).catch(error => {
        console.warn('Error obteniendo datos de usuario:', error);
      });
      
      return { success: true };
      
    } catch (error: any) {
      console.error('Error en login:', error);
      return { success: false, error: this.getErrorMessage(error.code) };
    }
  }

  // Método asíncrono para obtener datos sin bloquear
  private async getUserDataAsync(uid: string): Promise<void> {
    try {
      const userDoc = await getDoc(doc(this.firestore, 'usuarios', uid));
      
      if (userDoc.exists()) {
        const userData = userDoc.data() as UserData;
        localStorage.setItem('userData', JSON.stringify(userData));
        console.log('Datos de usuario guardados:', userData.email);
      }
    } catch (error) {
      console.warn('No se pudieron obtener datos de Firestore:', error);
    }
  }

  async register(email: string, password: string, username?: string, rol: string = 'usuario'): Promise<{success: boolean, error?: string}> {
    try {
      const userCredential = await createUserWithEmailAndPassword(this.auth, email, password);
      
      const userData: UserData = {
        uid: userCredential.user.uid,
        email: email,
        username: username || email.split('@')[0],
        rol: rol,
        fechaCreacion: new Date()
      };
      
      try {
        await setDoc(doc(this.firestore, 'usuarios', userCredential.user.uid), userData);
        localStorage.setItem('userData', JSON.stringify(userData));
        console.log('Usuario registrado:', userData);
      } catch (firestoreError) {
        console.warn('Error al guardar datos en Firestore:', firestoreError);
      }
      
      setTimeout(() => {
        this.router.navigate(['/main']);
      }, 100);
      
      return { success: true };
      
    } catch (error: any) {
      console.error('Error en registro:', error);
      console.error('Código de error:', error.code);
      const errorMessage = this.getErrorMessage(error.code);
      return { success: false, error: errorMessage };
    }
  }

  async logout(): Promise<void> {
    try {
      await signOut(this.auth);
      localStorage.removeItem('userData');
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }

  getCurrentUser(): User | null {
    return this.auth.currentUser;
  }

  getUserData(): UserData | null {
    const data = localStorage.getItem('userData');
    return data ? JSON.parse(data) : null;
  }

  async getUserDataFromFirestore(uid: string): Promise<UserData | null> {
    try {
      const userDoc = await getDoc(doc(this.firestore, 'usuarios', uid));
      if (userDoc.exists()) {
        return userDoc.data() as UserData;
      }
      return null;
    } catch (error) {
      console.error('Error al obtener datos del usuario:', error);
      return null;
    }
  }

  isAuthenticated(): boolean {
    return this.auth.currentUser !== null;
  }

  private getErrorMessage(errorCode: string): string {
    const errors: { [key: string]: string } = {
      'auth/invalid-email': 'El email no es válido',
      'auth/user-disabled': 'El usuario ha sido deshabilitado',
      'auth/user-not-found': 'Email o contraseña incorrectos',
      'auth/wrong-password': 'Email o contraseña incorrectos',
      'auth/email-already-in-use': 'El email ya está en uso',
      'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres',
      'auth/invalid-credential': 'Email o contraseña incorrectos',
      'auth/too-many-requests': 'Demasiados intentos fallidos. Intenta más tarde',
      'auth/network-request-failed': 'Error de conexión. Verifica tu internet',
      'auth/operation-not-allowed': 'Operación no permitida',
      'auth/requires-recent-login': 'Por seguridad, vuelve a iniciar sesión'
    };
    return errors[errorCode] || 'Email o contraseña incorrectos';
  }

  // Actualizar perfil de usuario
  async updateProfile(username: string, email: string, currentPassword: string): Promise<{success: boolean, error?: string}> {
    try {
      const user = this.auth.currentUser;
      if (!user) {
        return {success: false, error: 'No hay usuario autenticado'};
      }

      // Re-autenticar al usuario antes de hacer cambios sensibles
      const credential = EmailAuthProvider.credential(user.email!, currentPassword);
      await reauthenticateWithCredential(user, credential);

      // Actualizar nombre de usuario en Firebase Auth
      if (username !== user.displayName) {
        await updateProfile(user, { displayName: username });
      }

      // Actualizar email si es diferente (ahora debería funcionar después de re-autenticar)
      if (email !== user.email) {
        await updateEmail(user, email);
      }

      // Actualizar datos en Firestore
      const userDocRef = doc(this.firestore, 'usuarios', user.uid);
      await updateDoc(userDocRef, {
        username: username,
        email: email
      });

      // Actualizar localStorage
      const userData = this.getUserData();
      if (userData) {
        userData.username = username;
        userData.email = email;
        localStorage.setItem('userData', JSON.stringify(userData));
      }

      return {success: true};
    } catch (error: any) {
      console.error('Error al actualizar perfil:', error);
      return {success: false, error: this.getErrorMessage(error.code) || 'Error al actualizar perfil'};
    }
  }
}