import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PermisosService } from './permisos.service';

/**
 * Bloquea las rutas a las que el rol del usuario no tiene acceso, aunque escriba la URL a mano.
 * Si no tiene permiso, lo manda a la primera seccion que si puede ver.
 */
export const rolGuard: CanActivateFn = async (route) => {
  const permisos = inject(PermisosService);
  const router = inject(Router);

  const rol = await permisos.cargarRol();
  if (!rol) {
    return router.createUrlTree(['/login']);
  }

  const ruta = route.routeConfig?.path ?? '';
  if (permisos.puedeAcceder(ruta, rol)) {
    return true;
  }

  console.warn(`Acceso denegado a "/${ruta}" para el rol "${rol}".`);
  return router.createUrlTree([permisos.primeraSeccionPermitida(rol)]);
};
