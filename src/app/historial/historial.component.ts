import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ShipmentRecord, ShipmentTallyService } from '../services/shipment-tally.service';
import { MenuPermisoDirective } from '../services/menu-permiso.directive';

const TALLY_STATE_KEY = 'tally_state_angular';
const TALLY_RECORD_ID_KEY = 'tally_record_id_angular';

@Component({
  selector: 'app-historial',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MenuPermisoDirective],
  templateUrl: './historial.html',
  styleUrls: ['../main/main.css']
})
export class HistorialComponent implements OnInit {
  shipmentRecords: ShipmentRecord[] = [];
  filteredRecords: ShipmentRecord[] = [];
  filtroFecha: string = '';
  filtroCliente: string = '';
  sortBy: string = 'fecha';
  menuAbierto = false;
  busqueda = '';
  isLoading = false;

  constructor(
    private shipmentTallyService: ShipmentTallyService,
    private router: Router
  ) {}

  async ngOnInit() {
    await this.cargarHistorial();
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  toggleFiltro() {
    // Disponible para mantener el mismo patron visual del header.
  }

  async cargarHistorial() {
    this.isLoading = true;
    this.shipmentRecords = await this.shipmentTallyService.getShipmentTallies();
    this.filteredRecords = [...this.shipmentRecords];
    this.ordenarRegistros();
    this.isLoading = false;
  }

  aplicarFiltros() {
    this.filteredRecords = this.shipmentRecords.filter(record => {
      const coincideFecha = !this.filtroFecha || record.fecha.includes(this.filtroFecha);
      const coincideCliente = !this.filtroCliente || record.cliente.toLowerCase().includes(this.filtroCliente.toLowerCase());
      return coincideFecha && coincideCliente;
    });
    this.ordenarRegistros();
  }

  ordenarRegistros() {
    this.filteredRecords.sort((a, b) => {
      switch(this.sortBy) {
        case 'fecha':
          return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
        case 'cliente':
          return a.cliente.localeCompare(b.cliente);
        case 'totalPzs':
          return b.totalPzs - a.totalPzs;
        default:
          return 0;
      }
    });
  }

  async cargarTally(id: string) {
    const record = await this.shipmentTallyService.getShipmentTally(id);
    if (record?.state) {
      localStorage.setItem(TALLY_STATE_KEY, JSON.stringify(record.state));
      localStorage.setItem(TALLY_RECORD_ID_KEY, id);
      await this.router.navigate(['/shipment-tally']);
    }
  }

  async eliminarTally(id: string) {
    if (confirm('Estas seguro de eliminar este shipment tally?')) {
      const resultado = await this.shipmentTallyService.deleteShipmentTally(id);
      if (!resultado.success) {
        alert('Error al eliminar: ' + resultado.error);
        return;
      }

      this.shipmentRecords = this.shipmentRecords.filter(record => record.id !== id);
      this.filteredRecords = this.filteredRecords.filter(record => record.id !== id);
    }
  }

  exportarCSV() {
    const csv = this.convertToCSV(this.filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shipment_tally_historial_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  convertToCSV(data: ShipmentRecord[]): string {
    const headers = ['Fecha', 'Cliente', 'Barrote', 'Mill Order', 'Total Pzs', 'Total LF', 'Total Bundles', 'Patrones'];
    const rows = data.map(record => [
      record.fecha,
      record.cliente,
      record.barrote,
      record.millorder,
      record.totalPzs.toString(),
      record.totalLF.toString(),
      record.totalBundles.toString(),
      record.patronesCount.toString()
    ]);
    
    return [headers, ...rows].map(row => row.join(',')).join('\n');
  }
}
