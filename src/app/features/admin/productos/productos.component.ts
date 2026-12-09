import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ProductosService } from '../../../core/services/productos.service';
import { ConfiguracionService } from '../../../core/services/configuracion.service';
import { AuthService } from '../../../core/services/auth.service';
import { PopupService } from '../../../core/services/popup.service';
import { Product, Currency } from '../../../core/models/product.model';
import { precioFinalConIGV } from '../../../shared/utils/price.utils';
import { ImportacionComponent } from './importacion/importacion.component';
@Component({selector:'app-productos', standalone:true, imports:[CommonModule, FormsModule, ImportacionComponent], templateUrl:'./productos.component.html', styleUrl:'./productos.component.css'})
export class ProductosComponent implements OnInit {
 private readonly productosService=inject(ProductosService);
 private readonly configuracionService=inject(ConfiguracionService);
 private readonly popupService=inject(PopupService);
 private readonly router=inject(Router);
 readonly authService=inject(AuthService);
 readonly productos=signal<Product[]>([]);
 readonly cargando=signal(true);
 readonly busy=signal(false);
 readonly mensaje=signal('');
 readonly error=signal(false);
 readonly tipoCambio=signal(0);
 readonly busqueda=signal('');
 readonly filtroEstado=signal('');
 readonly pagina=signal(1);
 readonly cantidadPorPagina=20;
 readonly importacionVisible=signal(false);
 nuevoProducto(): void {

  this.router.navigate([
    '/admin/productos/registro'
  ]);

}
 editar(p:Product):void { void this.router.navigate(['/admin/productos/editar',p.id]); }
 async importacionTerminada():Promise<void> { this.importacionVisible.set(false); await this.cargarDatos(); }
  readonly totalProductos = computed(
    () => this.productos().length
  );

  readonly totalPublicados = computed(
    () => this.productos().filter(p => p.active).length
  );

  readonly totalOcultos = computed(
    () => this.productos().filter(p => !p.active).length
  );

  readonly totalSinStock = computed(
    () => this.productos().filter(p => p.stock === 0).length
  );

  readonly productosFiltrados = computed(() => {

    const texto = this.busqueda().toLowerCase().trim();

    const estado = this.filtroEstado();

    return this.productos().filter(p => {

      const coincide =
        `${p.id} ${p.part_number ?? ""} ${p.model ?? ""} ${p.name} ${p.brand} ${p.category} ${p.specs}`
          .toLowerCase()
          .includes(texto);

      const coincideEstado =
        !estado ||
        (estado === 'active' && p.active) ||
        (estado === 'hidden' && !p.active) ||
        (estado === 'nostock' && p.stock === 0);

      return coincide && coincideEstado;

    });

  });

  readonly totalPaginas = computed(() =>
    Math.max(
      1,
      Math.ceil(
        this.productosFiltrados().length /
        this.cantidadPorPagina
      )
    )
  );

  readonly productosPaginados = computed(() => {

    const inicio =
      (this.pagina() - 1) * this.cantidadPorPagina;

    return this.productosFiltrados().slice(
      inicio,
      inicio + this.cantidadPorPagina
    );

  });

  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
  }

  async cargarDatos(): Promise<void> {

    if (!this.authService.admin()) {
      this.cargando.set(false);
      return;
    }

    this.cargando.set(true);

    try {

      const [productos, rate] = await Promise.all([

        this.productosService.listar(),

        this.configuracionService.obtenerTipoCambio()

      ]);

      if (!Number.isFinite(rate) || rate <= 0) throw new Error("Tipo de cambio inválido");
      this.productos.set(productos);
      this.error.set(false);
      this.mensaje.set('');
       this.tipoCambio.set(rate);

      this.pagina.set(
        Math.min(
          this.pagina(),
          this.totalPaginas()
        )
      );

    } catch (error) {

      this.mostrarError(error);

    } finally {

      this.cargando.set(false);

    }

  }

  cambiarBusqueda(valor: string): void {

    this.busqueda.set(valor);
    this.pagina.set(1);

  }

  cambiarFiltro(valor: string): void {

    this.filtroEstado.set(valor);
    this.pagina.set(1);

  }

  anterior(): void {

    if (this.pagina() > 1) {
      this.pagina.update(p => p - 1);
    }

  }

  siguiente(): void {

    if (this.pagina() < this.totalPaginas()) {
      this.pagina.update(p => p + 1);
    }

  }

  money(
    product: Product,
    currency: Currency
  ): number {

    return precioFinalConIGV(
      product,
      currency,
      this.tipoCambio()
    );

  }

async eliminar(producto: Product): Promise<void> {

  if (
    this.busy() ||
    !this.authService.admin()
  ) {
    return;
  }

  this.busy.set(true);
  this.mensaje.set('');
  this.error.set(false);

  try {

    const confirmar =
      await this.popupService.confirm(
        '¿Eliminar producto?',
        `Se eliminará "${producto.name}" del inventario. Esta acción no se puede deshacer.`,
        'Eliminar'
      );

    if (!confirmar) return;

    await this.productosService.eliminar(
      producto.id
    );



    await this.cargarDatos();

    if (this.error()) {

      await this.popupService.warning(
        'Producto eliminado',
        'El producto se eliminó, pero no se pudo actualizar el listado.'
      );

    } else {

      await this.popupService.success(
        '¡Producto eliminado!',
        'El producto fue retirado del inventario.'
      );

    }

  } catch (error) {

    this.mostrarError(error);

    await this.popupService.error(
      'Error',
      (error as { message?: string })?.message ||
      'No se pudo eliminar el producto.'
    );

  } finally {

    this.busy.set(false);

  }

}


  async cambiarPublicacion(producto: Product): Promise<void> {
    if(this.busy() || !this.authService.admin()) return;
    this.busy.set(true); this.mensaje.set(''); this.error.set(false);
    try {
      await this.productosService.guardar({...producto, active: !producto.active});
      await this.cargarDatos();
      if (!this.error()) this.mensaje.set(producto.active ? 'Producto ocultado del catálogo.' : 'Producto publicado en el catálogo.');
    } catch(error) { this.mostrarError(error); }
    finally { this.busy.set(false); }
  }
 private mostrarError(error:unknown):void { this.error.set(true); this.mensaje.set((error as {message?:string})?.message || 'No se pudo completar la operación.'); }
}
