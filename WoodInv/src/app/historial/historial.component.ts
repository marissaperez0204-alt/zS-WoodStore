import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

interface ShipmentRecord {
  id: string;
  fecha: string;
  cliente: string;
  barrote: string;
  millorder: string;
  totalPzs: number;
  totalLF: number;
  totalBundles: number;
  patronesCount: number;
}

@Component({
  selector: 'app-historial',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './historial.html',
  styleUrls: ['./historial.css']
})
export class HistorialComponent implements OnInit {
  shipmentRecords: ShipmentRecord[] = [];
  filteredRecords: ShipmentRecord[] = [];
  filtroFecha: string = '';
  filtroCliente: string = '';
  sortBy: string = 'fecha';
  menuAbierto = false;
  busqueda = '';

  ngOnInit() {
    this.cargarHistorial();
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  toggleFiltro() {
    // Lógica para filtros si se necesita
  }

  cargarHistorial() {
    // Cargar datos del localStorage
    const storedData = localStorage.getItem('shipment_tally_historial');
    if (storedData) {
      this.shipmentRecords = JSON.parse(storedData);
      this.filteredRecords = [...this.shipmentRecords];
    } else {
      // Datos de ejemplo para demostración
      this.shipmentRecords = [
        {
          id: '1',
          fecha: '2024-03-28',
          cliente: 'Molduras Halcón S.A.',
          barrote: 'PINO',
          millorder: 'MOL-2024-001',
          totalPzs: 1250,
          totalLF: 15625,
          totalBundles: 45,
          patronesCount: 3
        },
        {
          id: '2',
          fecha: '2024-03-27',
          cliente: 'Construcción del Norte',
          barrote: 'ROBLE',
          millorder: 'MOL-2024-002',
          totalPzs: 890,
          totalLF: 11220,
          totalBundles: 32,
          patronesCount: 2
        }
      ];
      this.filteredRecords = [...this.shipmentRecords];
    }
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

  cargarTally(id: string) {
    // Cargar tally específico para edición
    const tallyData = localStorage.getItem(`tally_${id}`);
    if (tallyData) {
      localStorage.setItem('tally_state_angular', tallyData);
      // Navegar a shipment-tally
      window.location.href = '/shipment-tally';
    }
  }

  eliminarTally(id: string) {
    if (confirm('¿Estás seguro de eliminar este shipment tally?')) {
      this.shipmentRecords = this.shipmentRecords.filter(record => record.id !== id);
      this.filteredRecords = this.shipmentRecords.filter(record => record.id !== id);
      localStorage.removeItem(`tally_${id}`);
      this.guardarHistorial();
    }
  }

  guardarHistorial() {
    localStorage.setItem('shipment_tally_historial', JSON.stringify(this.shipmentRecords));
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
