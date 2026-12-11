import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ShipmentTallyComponent } from '../shipment-tally/shipment-tally.component';

@Component({
  selector: 'app-shipment-tally-wrapper',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ShipmentTallyComponent],
  templateUrl: './shipment-tally-wrapper.html',
  styleUrls: ['./shipment-tally-wrapper.css']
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
