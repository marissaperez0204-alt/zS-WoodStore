import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CotizacionService, Cotizacion, ProductoCotizado } from '../services/cotizacion.service';
import { ClienteService, Cliente } from '../services/cliente.service';
import { ProductoService, Producto } from '../services/product.service';
import { MenuPermisoDirective } from '../services/menu-permiso.directive';

@Component({
  selector: 'app-cotizaciones',
  standalone: true,
  templateUrl: './cotizaciones.html',
  imports: [CommonModule, FormsModule, RouterModule, MenuPermisoDirective],
  styleUrls: ['./cotizaciones.css']
})

export class CotizacionesComponent implements OnInit {
  // Listas
  cotizaciones = signal<Cotizacion[]>([]);
  clientes = signal<Cliente[]>([]);
  productos = signal<Producto[]>([]);
  
  // ID del cliente seleccionado (para el select)
  clienteSeleccionadoId: string = '';
  
  // Carrito de productos
  carrito = signal<ProductoCotizado[]>([]);
  
  // Cliente seleccionado (objeto completo)
  clienteSeleccionado: Cliente | null = null;
  
  // Producto para agregar
  productoSeleccionadoId: string = '';
  cantidadProducto: number = 1;
  
  // Estados
  isLoading = signal(false);
  vistaActual: 'lista' | 'nueva' = 'lista';
  
  // Modales
  showConfirmModal = signal(false);
  cotizacionAEliminar: string | null = null;
  
  showDetalleModal = signal(false);
  cotizacionDetalle: Cotizacion | null = null;
  
  showEstadoModal = signal(false);
  cotizacionAEditar: Cotizacion | null = null;
  nuevoEstado: string = '';
  
  // Propiedades para cotizaciones de envío
  millOrder: string = '';
  origen: string = '';
  destino: string = '';
  metodoEnvio: string = '';
  tiempoEntregaEstimado: string = '';
  costoEnvio: number = 0;
  costoManejo: number = 0;
  impuestos: number = 0;
  notas: string = '';
  vigencia: string = '30 días';
  
  // Menú y búsqueda
  menuAbierto: boolean = false;
  busqueda: string = '';
  
  // Estados disponibles
  estadosDisponibles = ['pendiente', 'aceptada', 'rechazada'];
  
  constructor(
    private cotizacionService: CotizacionService,
    private clienteService: ClienteService,
    private productoService: ProductoService
  ) {}

  async ngOnInit() {
    await this.cargarDatos();
  }

  async cargarDatos() {
    this.isLoading.set(true);
    const [cotizaciones, clientes, productos] = await Promise.all([
      this.cotizacionService.getCotizaciones(),
      this.clienteService.getClientes(),
      this.productoService.getProductos()
    ]);
    
    this.cotizaciones.set(cotizaciones);
    this.clientes.set(clientes);
    this.productos.set(productos);
    this.isLoading.set(false);
  }

  // Cambiar vista
  mostrarNuevaCotizacion() {
    this.vistaActual = 'nueva';
    this.limpiarFormulario();
  }

  mostrarListaCotizaciones() {
    this.vistaActual = 'lista';
    this.limpiarFormulario();
  }

  limpiarFormulario() {
    this.clienteSeleccionado = null;
    this.clienteSeleccionadoId = '';
    this.carrito.set([]);
    this.productoSeleccionadoId = '';
    this.cantidadProducto = 1;
    this.millOrder = '';
    this.origen = '';
    this.destino = '';
    this.metodoEnvio = '';
    this.tiempoEntregaEstimado = '';
    this.costoEnvio = 0;
    this.costoManejo = 0;
    this.impuestos = 0;
    this.notas = '';
    this.vigencia = '30 dias';
  }

  // Seleccionar cliente
  seleccionarCliente(id: string) {
    this.clienteSeleccionado = this.clientes().find(c => c.id === id) || null;
  }

  // Agregar producto al carrito
  agregarProductoAlCarrito() {
    if (!this.productoSeleccionadoId) {
      alert('⚠️ Por favor selecciona un producto');
      return;
    }

    if (this.cantidadProducto <= 0) {
      alert('⚠️ La cantidad debe ser mayor a 0');
      return;
    }

    const producto = this.productos().find(p => p.id === this.productoSeleccionadoId);
    if (!producto) {
      alert('❌ Producto no encontrado');
      return;
    }

    // Verificar si ya está en el carrito
    const carritoActual = [...this.carrito()];
    const indexExistente = carritoActual.findIndex(p => p.productoId === producto.id);

    if (indexExistente >= 0) {
      // Actualizar cantidad
      carritoActual[indexExistente].cantidad += this.cantidadProducto;
      carritoActual[indexExistente].subtotal = 
        carritoActual[indexExistente].cantidad * carritoActual[indexExistente].precio;
    } else {
      // Agregar nuevo
      const productoCotizado: ProductoCotizado = {
        productoId: producto.id!,
        nombre: producto.nombre,
        codigo: producto.codigo,
        proveedor: producto.proveedor,
        precio: producto.precio,
        cantidad: this.cantidadProducto,
        subtotal: producto.precio * this.cantidadProducto,
        // Campos específicos para envíos
        tipoPerfil: (producto as any).tipoPerfil || '',
        dimensiones: (producto as any).dimensiones || '',
        material: (producto as any).material || '',
        pesoPorPie: (producto as any).pesoPorPie || 0,
        precioPorPie: (producto as any).precioPorPie || 0,
        precioPorBundle: (producto as any).precioPorBundle || 0
      };
      carritoActual.push(productoCotizado);
    }

    this.carrito.set(carritoActual);
    
    // Resetear selección
    this.productoSeleccionadoId = '';
    this.cantidadProducto = 1;
  }

  // Eliminar producto del carrito
  eliminarDelCarrito(index: number) {
    const carritoActual = [...this.carrito()];
    carritoActual.splice(index, 1);
    this.carrito.set(carritoActual);
  }

  // Actualizar cantidad en el carrito
  actualizarCantidad(index: number, cantidad: number) {
    if (cantidad <= 0) return;
    
    const carritoActual = [...this.carrito()];
    carritoActual[index].cantidad = cantidad;
    carritoActual[index].subtotal = carritoActual[index].precio * cantidad;
    this.carrito.set(carritoActual);
  }

  // Calcular total
  calcularTotal(): number {
    const subtotalMateriales = this.calcularSubtotalMateriales();
    return subtotalMateriales + this.costoEnvio + this.costoManejo + this.impuestos;
  }

  calcularSubtotalMateriales(): number {
    return this.carrito().reduce((total, producto) => total + producto.subtotal, 0);
  }

  // Generar cotización
  async generarCotizacion() {
    // Validaciones
    if (!this.clienteSeleccionado) {
      alert('⚠️ Por favor selecciona un cliente');
      return;
    }

    if (this.carrito().length === 0) {
      alert('⚠️ Por favor agrega al menos un producto');
      return;
    }

    this.isLoading.set(true);

    const nuevaCotizacion: Cotizacion = {
      clienteId: this.clienteSeleccionado.id!,
      clienteNombre: this.clienteSeleccionado.nombre,
      clienteEmpresa: this.clienteSeleccionado.empresa,
      productos: this.carrito(),
      total: this.calcularTotal(),
      fecha: new Date(),
      estado: 'pendiente',
      // Campos específicos para cotizaciones de envío
      millOrder: this.millOrder,
      origen: this.origen,
      destino: this.destino,
      metodoEnvio: this.metodoEnvio,
      tiempoEntregaEstimado: this.tiempoEntregaEstimado,
      costoEnvio: this.costoEnvio,
      subtotalMateriales: this.calcularSubtotalMateriales(),
      costoManejo: this.costoManejo,
      impuestos: this.impuestos,
      notas: this.notas,
      vigencia: this.vigencia,
      contacto: this.clienteSeleccionado.nombre,
      telefono: this.clienteSeleccionado.telefono,
      email: this.clienteSeleccionado.email
    };

    const resultado = await this.cotizacionService.crearCotizacion(nuevaCotizacion);

    this.isLoading.set(false);

    if (resultado.success) {
      alert('✅ Cotización generada exitosamente');
      await this.cargarDatos();
      this.mostrarListaCotizaciones();
    } else {
      alert('❌ Error al generar cotización: ' + resultado.error);
    }
  }

  // Ver detalle de cotización
  async verDetalle(cotizacion: Cotizacion) {
    this.cotizacionDetalle = cotizacion;
    this.showDetalleModal.set(true);
  }

  cerrarDetalle() {
    this.showDetalleModal.set(false);
    this.cotizacionDetalle = null;
  }

  // Cambiar estado de cotización
  abrirModalEstado(cotizacion: Cotizacion) {
    this.cotizacionAEditar = cotizacion;
    this.nuevoEstado = cotizacion.estado || 'pendiente';
    this.showEstadoModal.set(true);
  }

  cerrarModalEstado() {
    this.showEstadoModal.set(false);
    this.cotizacionAEditar = null;
    this.nuevoEstado = '';
  }

  async cambiarEstado() {
    if (!this.cotizacionAEditar || !this.nuevoEstado) return;

    this.isLoading.set(true);
    const resultado = await this.cotizacionService.actualizarEstado(
      this.cotizacionAEditar.id!,
      this.nuevoEstado
    );
    this.isLoading.set(false);

    if (resultado.success) {
      alert('✅ Estado actualizado exitosamente');
      this.showEstadoModal.set(false);
      this.cotizacionAEditar = null;
      this.nuevoEstado = '';
      await this.cargarDatos();
    } else {
      alert('❌ Error al actualizar estado: ' + resultado.error);
    }
  }

  // Confirmar eliminación
  confirmarEliminar(id: string | undefined) {
    if (!id) return;
    this.cotizacionAEliminar = id;
    this.showConfirmModal.set(true);
  }

  async eliminarCotizacion() {
    if (!this.cotizacionAEliminar) return;

    this.isLoading.set(true);
    const resultado = await this.cotizacionService.eliminarCotizacion(this.cotizacionAEliminar);
    this.isLoading.set(false);

    if (resultado.success) {
      alert('✅ Cotización eliminada exitosamente');
      this.showConfirmModal.set(false);
      this.cotizacionAEliminar = null;
      await this.cargarDatos();
    } else {
      alert('❌ Error al eliminar: ' + resultado.error);
    }
  }

  cancelarEliminar() {
    this.showConfirmModal.set(false);
    this.cotizacionAEliminar = null;
  }

  // Filtrar cotizaciones
  filtrarCotizaciones() {
    const busquedaLower = this.busqueda.toLowerCase().trim();
    
    if (!busquedaLower) {
      return this.cotizaciones();
    }

    return this.cotizaciones().filter(cot => 
      cot.clienteNombre.toLowerCase().includes(busquedaLower) ||
      cot.clienteEmpresa.toLowerCase().includes(busquedaLower)
    );
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  // Imprimir cotización (básico)
  imprimirCotizacion(cotizacion: Cotizacion) {
    window.print();
  }

  // Obtener clase CSS según estado
  getEstadoClass(estado: string): string {
    switch(estado) {
      case 'aceptada': return 'aceptada';
      case 'rechazada': return 'rechazada';
      default: return 'pendiente';
    }
  }

  // Obtener texto formateado del estado
  getEstadoTexto(estado: string): string {
    switch(estado) {
      case 'aceptada': return 'ACEPTADA';
      case 'rechazada': return 'RECHAZADA';
      default: return 'PENDIENTE';
    }
  }
}
