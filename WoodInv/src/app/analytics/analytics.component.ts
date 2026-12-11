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

interface AnalyticsData {
  totalEnvios: number;
  totalPiezas: number;
  totalLF: number;
  totalBundles: number;
  promedioPiezas: number;
  clienteMasEnvios: string;
  barroteMasUsado: string;
  enviosEsteMes: number;
  tendencia: 'up' | 'down' | 'stable';
}

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './analytics.html',
  styleUrls: ['./analytics.css']
})
export class AnalyticsComponent implements OnInit {
  shipmentRecords: ShipmentRecord[] = [];
  analyticsData: AnalyticsData = {
    totalEnvios: 0,
    totalPiezas: 0,
    totalLF: 0,
    totalBundles: 0,
    promedioPiezas: 0,
    clienteMasEnvios: '',
    barroteMasUsado: '',
    enviosEsteMes: 0,
    tendencia: 'stable'
  };
  periodoSeleccionado: string = '30'; // días
  chartData: any[] = [];
  menuAbierto = false;
  busqueda = '';

  ngOnInit() {
    this.cargarDatos();
    this.calcularAnalytics();
    this.prepararDatosGrafico();
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  toggleFiltro() {
    // Lógica para filtros si se necesita
  }

  cargarDatos() {
    const storedData = localStorage.getItem('shipment_tally_historial');
    if (storedData) {
      this.shipmentRecords = JSON.parse(storedData);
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
        },
        {
          id: '3',
          fecha: '2024-03-25',
          cliente: 'Molduras Halcón S.A.',
          barrote: 'PINO',
          millorder: 'MOL-2024-003',
          totalPzs: 1560,
          totalLF: 19500,
          totalBundles: 56,
          patronesCount: 4
        }
      ];
    }
  }

  calcularAnalytics() {
    const dias = parseInt(this.periodoSeleccionado);
    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() - dias);

    const registrosFiltrados = this.shipmentRecords.filter(record => 
      new Date(record.fecha) >= fechaLimite
    );

    // Totales
    this.analyticsData.totalEnvios = registrosFiltrados.length;
    this.analyticsData.totalPiezas = registrosFiltrados.reduce((sum, record) => sum + record.totalPzs, 0);
    this.analyticsData.totalLF = registrosFiltrados.reduce((sum, record) => sum + record.totalLF, 0);
    this.analyticsData.totalBundles = registrosFiltrados.reduce((sum, record) => sum + record.totalBundles, 0);
    this.analyticsData.promedioPiezas = this.analyticsData.totalEnvios > 0 ? 
      Math.round(this.analyticsData.totalPiezas / this.analyticsData.totalEnvios) : 0;

    // Cliente con más envíos
    const enviosPorCliente = registrosFiltrados.reduce((acc, record) => {
      acc[record.cliente] = (acc[record.cliente] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    this.analyticsData.clienteMasEnvios = Object.entries(enviosPorCliente)
      .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';

    // Barrote más usado
    const usoPorBarrote = registrosFiltrados.reduce((acc, record) => {
      acc[record.barrote] = (acc[record.barrote] || 0) + record.totalPzs;
      return acc;
    }, {} as Record<string, number>);
    this.analyticsData.barroteMasUsado = Object.entries(usoPorBarrote)
      .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';

    // Envíos este mes
    const inicioMes = new Date();
    inicioMes.setDate(1);
    this.analyticsData.enviosEsteMes = registrosFiltrados.filter(record => 
      new Date(record.fecha) >= inicioMes
    ).length;

    // Tendencia (comparar con período anterior)
    const periodoAnterior = new Date();
    periodoAnterior.setDate(periodoAnterior.getDate() - dias * 2);
    const registrosAnteriores = this.shipmentRecords.filter(record => 
      new Date(record.fecha) >= periodoAnterior && new Date(record.fecha) < fechaLimite
    );
    
    if (registrosAnteriores.length < this.analyticsData.totalEnvios) {
      this.analyticsData.tendencia = 'up';
    } else if (registrosAnteriores.length > this.analyticsData.totalEnvios) {
      this.analyticsData.tendencia = 'down';
    } else {
      this.analyticsData.tendencia = 'stable';
    }
  }

  prepararDatosGrafico() {
    // Agrupar envíos por día
    const enviosPorDia = this.shipmentRecords.reduce((acc, record) => {
      const fecha = record.fecha;
      acc[fecha] = (acc[fecha] || 0) + record.totalPzs;
      return acc;
    }, {} as Record<string, number>);

    this.chartData = Object.entries(enviosPorDia)
      .map(([fecha, piezas]) => ({
        fecha,
        piezas
      }))
      .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime())
      .slice(-30); // Últimos 30 días
  }

  cambiarPeriodo() {
    this.calcularAnalytics();
    this.prepararDatosGrafico();
  }

  exportarReporte() {
    const reporte = {
      fechaGeneracion: new Date().toISOString(),
      periodo: `Últimos ${this.periodoSeleccionado} días`,
      analytics: this.analyticsData,
      datosGrafico: this.chartData
    };

    const blob = new Blob([JSON.stringify(reporte, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shipment_tally_analytics_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  getTendenciaIcon(): string {
    switch(this.analyticsData.tendencia) {
      case 'up': return '📈';
      case 'down': return '📉';
      default: return '➡️';
    }
  }

  getTendenciaColor(): string {
    switch(this.analyticsData.tendencia) {
      case 'up': return '#12b981';
      case 'down': return '#e74c3c';
      default: return '#f39c12';
    }
  }

  getMaxPiezas(): number {
    if (this.chartData.length === 0) return 1;
    return Math.max(...this.chartData.map(d => d.piezas));
  }
}
