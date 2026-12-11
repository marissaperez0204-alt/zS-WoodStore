import { ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth } from '@angular/fire/auth';
import { provideFirestore, getFirestore } from '@angular/fire/firestore';
import { routes } from './app.routes';

const firebaseConfig = {
  apiKey: "AIzaSyASh_er5uTsh-8VwQF-5XHlyNu1YHwE-80",
  authDomain: "woodinv-12f55.firebaseapp.com",
  projectId: "woodinv-12f55",
  storageBucket: "woodinv-12f55.firebasestorage.app",
  messagingSenderId: "890736798177",
  appId: "1:890736798177:web:c918acce8f60f2916dcaa0"
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    provideAuth(() => getAuth()),
    provideFirestore(() => getFirestore())
  ]
};