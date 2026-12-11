import { Directive, ElementRef, HostListener, effect, inject, input } from '@angular/core';
import { PermisosService } from './permisos.service';
import { AuthService } from './auth.service';

/**
 * Enlaces del menu lateral (`<a class="menu-item" routerLink="...">`):
 *  - Oculta las secciones que el rol del usuario no puede abrir.
 *  - En el enlace "Cerrar Sesion" (clase `logout`) cierra la sesion de verdad
 *    (revoca el token en Supabase y lo borra del navegador) antes de ir al login.
 * Se aplica sola; solo hay que importarla en el componente.
 */
@Directive({
  selector: 'a.menu-item[routerLink]',
  standalone: true
})
export class MenuPermisoDirective {
  readonly ruta = input<string | unknown[] | null | undefined>(undefined, { alias: 'routerLink' });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly permisos = inject(PermisosService);
  private readonly auth = inject(AuthService);

  constructor() {
    this.permisos.cargarRol();

    effect(() => {
      const valor = this.ruta();
      const ruta = Array.isArray(valor) ? String(valor[0] ?? '') : String(valor ?? '');
      // Se lee el signal del rol para que el menu se actualice cuando el rol termine de cargar.
      const visible = this.permisos.puedeAcceder(ruta, this.permisos.rol());
      this.el.nativeElement.style.display = visible ? '' : 'none';
    });
  }

  @HostListener('click', ['$event'])
  async alHacerClic(evento: MouseEvent) {
    if (!this.el.nativeElement.classList.contains('logout')) return;
    evento.preventDefault();
    await this.auth.logout();
  }
}
