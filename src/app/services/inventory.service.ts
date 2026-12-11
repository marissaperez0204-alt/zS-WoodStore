import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { Producto, ProductoService } from './product.service';

@Injectable({
  providedIn: 'root'
})
export class InventoryService {
  constructor(private productoService: ProductoService) {}

  getProductos(): Observable<Producto[]> {
    return from(this.productoService.getProductos());
  }
}
