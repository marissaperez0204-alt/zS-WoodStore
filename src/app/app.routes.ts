import { Routes } from '@angular/router';
import { authGuard } from './services/auth.guard';
import { rolGuard } from './services/rol.guard';

export const routes: Routes = [
  { 
    path: '', 
    redirectTo: '/login', 
    pathMatch: 'full' 
  },
  { 
    path: 'login', 
    loadComponent: () => import('./login/login').then(m => m.LoginComponent) 
  },
  { 
    path: 'main', 
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./main/main').then(m => m.MainComponent)
  },
  { 
    path: 'productos', 
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./products/productos').then(m => m.ProductosComponent)
  },
  { 
    path: 'proveedores', 
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./suppliers/proveedores').then(m => m.ProveedoresComponent) 
  },
  { 
  path: 'clientes', 
  canActivate: [authGuard, rolGuard],
  loadComponent: () => import('./clients/clientes').then(m => m.ClientesComponent)
  },
  { 
  path: 'cotizaciones', 
  canActivate: [authGuard, rolGuard],
  loadComponent: () => import('./quotes/cotizaciones').then(m => m.CotizacionesComponent)
  },
  { 
  path: 'configuracion', 
  canActivate: [authGuard, rolGuard],
  loadComponent: () => import('./configuration/configuracion').then(m => m.ConfiguracionComponent)
  },
  {
    path: 'shipment-tally',
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./shipment-tally/shipment-tally-wrapper.component').then(m => m.ShipmentTallyWrapperComponent)
  },
  {
    path: 'historial',
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./historial/historial.component').then(m => m.HistorialComponent)
  },
  {
    path: 'analytics',
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./analytics/analytics.component').then(m => m.AnalyticsComponent)
  },
  {
    path: 'auditoria',
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./auditoria/auditoria.component').then(m => m.AuditoriaComponent)
  },
  {
    path: 'documentos',
    canActivate: [authGuard, rolGuard],
    loadComponent: () => import('./documentos/documentos.component').then(m => m.DocumentosComponent)
  },
  {
    path: '**',
    redirectTo: '/login'
  },
];
