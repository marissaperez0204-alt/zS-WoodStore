// src/main.ts

import { bootstrapApplication } from '@angular/platform-browser';
import { importProvidersFrom } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppComponent } from './app/app';
import { routes } from './app/app.routes';
import { appConfig } from './app/app.config';

// Seguridad SSL: si la app se abre por http:// fuera de localhost, redirigir a https://
// para que credenciales y datos de Supabase nunca viajen sin cifrar.
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
if (location.protocol === 'http:' && !LOCAL_HOSTS.includes(location.hostname)) {
  location.replace(`https://${location.host}${location.pathname}${location.search}${location.hash}`);
} else {
  bootstrapApplication(AppComponent, {
    providers: [
      importProvidersFrom(FormsModule),
      ...appConfig.providers
    ]
  }).catch(err => console.error(err));
}
