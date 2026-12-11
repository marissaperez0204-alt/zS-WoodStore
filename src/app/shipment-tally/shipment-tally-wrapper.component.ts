import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ShipmentTallyComponent } from '../shipment-tally/shipment-tally.component';
import { MenuPermisoDirective } from '../services/menu-permiso.directive';

@Component({
  selector: 'app-shipment-tally-wrapper',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ShipmentTallyComponent, MenuPermisoDirective],
  templateUrl: './shipment-tally-wrapper.html',
  styleUrls: ['../main/main.css']
})
export class ShipmentTallyWrapperComponent {
  menuAbierto = false;
  busqueda = '';

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  toggleFiltro() {
    // Lógica para filtros si se necesita
  }
}
