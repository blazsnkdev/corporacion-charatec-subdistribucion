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

interface EdicionPrecio {
  usd: number | null;
  pen: number | null;
  moneda: Currency;
  valor: number | null;
  precioOriginal: number;
  monedaOriginal: string;
}
@Component(
  {
    selector: 'app-productos',
    standalone: true,
    imports: [CommonModule, FormsModule, ImportacionComponent],
    templateUrl: './productos.component.html',
    styleUrl: './productos.component.css'
  })
export class ProductosComponent implements OnInit {
  private readonly productosService = inject(ProductosService);
  private readonly configuracionService = inject(ConfiguracionService);
  private readonly popupService = inject(PopupService);
  private readonly router = inject(Router);
  // EDICION RAPIDA

  readonly ediciones = signal<Record<number, EdicionPrecio>>({});

  readonly seleccionados = signal<Set<number>>(new Set());

  readonly guardados = signal<Set<number>>(new Set());

  readonly totalPendientes = computed(() =>
    Object.keys(this.ediciones()).length
  );

  readonly totalSeleccionados = computed(() =>
    this.seleccionados().size
  );

  readonly todosSeleccionados = computed(() => {

    const pendientes = this.productosPaginados()
      .filter(p => !!this.ediciones()[p.id]);

    return pendientes.length > 0 &&
      pendientes.every(p =>
        this.seleccionados().has(p.id)
      );

  });
  readonly authService = inject(AuthService);
  readonly productos = signal<Product[]>([]);
  readonly cargando = signal(true);
  readonly busy = signal(false);
  readonly mensaje = signal('');
  readonly error = signal(false);
  readonly tipoCambio = signal(0);
  readonly busqueda = signal('');
  readonly filtroEstado = signal('');
  readonly pagina = signal(1);
  readonly cantidadPorPagina = signal(10);
  readonly importacionVisible = signal(false);
  nuevoProducto(): void { void this.router.navigate(['/admin/productos/registro']); }
  editar(p: Product): void { void this.router.navigate(['/admin/productos/editar', p.id]); }
  async importacionTerminada(): Promise<void> { this.importacionVisible.set(false); await this.cargarDatos(); }
  readonly totalProductos = computed(() => this.productos().length);
  readonly totalPublicados = computed(() => this.productos().filter(p => p.active).length);
  readonly totalOcultos = computed(() => this.productos().filter(p => !p.active).length);
  readonly totalSinStock = computed(() => this.productos().filter(p => p.stock === 0).length);
  readonly productosFiltrados = computed(() => {
    const texto = this.busqueda().toLowerCase().trim(); const estado = this.filtroEstado();
    return this.productos().filter(p => `${p.id} ${p.part_number ?? ''} ${p.model ?? ''} ${p.name} ${p.brand} ${p.category} ${p.specs}`.toLowerCase().includes(texto) && (!estado || (estado === 'active' && p.active) || (estado === 'hidden' && !p.active) || (estado === 'nostock' && p.stock === 0))).sort((a, b) => b.id - a.id);
  });
  private redondear(valor: number): number {
    return Math.round(valor * 100) / 100;
  }

  precioEditable(
    producto: Product,
    moneda: Currency
  ): number | null {

    const edicion = this.ediciones()[producto.id];

    if (edicion) {

      return moneda === 'USD'
        ? edicion.usd
        : edicion.pen;

    }

    return this.redondear(
      this.money(producto, moneda)
    );

  }

  modificarPrecio(
    producto: Product,
    moneda: Currency,
    valor: number | null
  ): void {

    if (this.busy() || this.tipoCambio() <= 0) return;

    const rate = this.tipoCambio();
    const anterior = this.ediciones()[producto.id];

    const valido =
      valor !== null &&
      Number.isFinite(valor) &&
      valor >= 0;

    const edicion: EdicionPrecio = {

      moneda,
      valor,

      precioOriginal:
        anterior?.precioOriginal ?? producto.price,

      monedaOriginal:
        anterior?.monedaOriginal ?? producto.currency,

      usd: moneda === 'USD'
        ? valor
        : valido
          ? this.redondear(valor! / rate)
          : null,

      pen: moneda === 'PEN'
        ? valor
        : valido
          ? this.redondear(valor! * rate)
          : null

    };

    this.ediciones.update(actual => ({
      ...actual,
      [producto.id]: edicion
    }));

    this.seleccionar(producto.id, true);

    this.guardados.update(actual => {

      const nuevo = new Set(actual);
      nuevo.delete(producto.id);

      return nuevo;

    });

  }

  seleccionar(id: number, marcado: boolean): void {

    this.seleccionados.update(actual => {

      const nuevo = new Set(actual);

      if (marcado && this.ediciones()[id]) {
        nuevo.add(id);
      } else {
        nuevo.delete(id);
      }

      return nuevo;

    });

  }

  seleccionarTodos(marcado: boolean): void {

    this.seleccionados.update(actual => {

      const nuevo = new Set(actual);

      for (const producto of this.productosPaginados()) {

        if (marcado && this.ediciones()[producto.id]) {
          nuevo.add(producto.id);
        } else {
          nuevo.delete(producto.id);
        }

      }

      return nuevo;

    });

  }

  descartarCambios(): void {

    if (this.busy()) return;

    this.ediciones.set({});
    this.seleccionados.set(new Set());

  }
  async guardarSeleccionados(): Promise<void> {

    if (
      this.busy() ||
      !this.authService.admin() ||
      this.tipoCambio() <= 0
    ) return;

    const ids = [...this.seleccionados()];

    if (!ids.length) return;

    const rate = this.tipoCambio();

    this.busy.set(true);
    this.mensaje.set('');
    this.error.set(false);

    let exitosos = 0;
    const errores: string[] = [];

    try {

      for (const id of ids) {

        const edicion = this.ediciones()[id];

        if (!edicion) continue;

        try {

          if (
            edicion.valor === null ||
            !Number.isFinite(edicion.valor) ||
            edicion.valor < 0
          ) {
            throw new Error('Precio inválido.');
          }

          const actual =
            await this.productosService.obtenerPorId(id);

          if (
            actual.price !== edicion.precioOriginal ||
            actual.currency !== edicion.monedaOriginal
          ) {
            throw new Error(
              'El precio fue modificado externamente. Revisa el producto.'
            );
          }

          // CONSERVAR LA MONEDA ORIGINAL

          const monedaOriginal = actual.currency;

          if (
            monedaOriginal !== 'USD' &&
            monedaOriginal !== 'PEN'
          ) {
            throw new Error('Moneda inválida.');
          }

          let precioConIGV = edicion.valor;

          if (edicion.moneda !== monedaOriginal) {

            precioConIGV = monedaOriginal === 'USD'
              ? precioConIGV / rate
              : precioConIGV * rate;

          }

          // CONVERTIR A PRECIO SIN IGV

          const precioBase =
            Math.round((precioConIGV / 1.18) * 1000000)
            / 1000000;

          if (
            actual.reference_price !== null &&
            precioBase >= actual.reference_price
          ) {
            throw new Error(
              'El precio supera o iguala el precio de referencia. Revisa el descuento desde la edición del producto.'
            );
          }

          const actualizado: Product = {
            ...actual,
            price: precioBase
          };

          await this.productosService.guardarPrecioFinal(
            actualizado
          );

          // ELIMINAR EDICION CONFIRMADA

          this.ediciones.update(ediciones => {

            const nuevas = { ...ediciones };
            delete nuevas[id];

            return nuevas;

          });

          this.seleccionar(id, false);

          // CONFIRMACION VERDE

          this.guardados.update(actuales =>
            new Set([...actuales, id])
          );

          exitosos++;

          // RECUPERAR PRECIO REAL GUARDADO

          this.productos.update(productos =>
            productos.map(p =>
              p.id === id ? actualizado : p
            )
          );

          try {

            const confirmado =
              await this.productosService.obtenerPorId(id);

            this.productos.update(productos =>
              productos.map(p =>
                p.id === id ? confirmado : p
              )
            );

          } catch {

            errores.push(
              `SKU ${id}: guardado, pero no se pudo refrescar el precio.`
            );

          }

        } catch (error) {

          errores.push(
            `SKU ${id}: ${(error as { message?: string })?.message ||
            'No se pudo guardar el precio.'
            }`
          );

        }

      }

      this.error.set(errores.length > 0);

      this.mensaje.set(
        `${exitosos} producto(s) actualizado(s).` +
        (errores.length
          ? ' ' + errores.join(' | ')
          : '')
      );

    } finally {

      this.busy.set(false);

    }

  }
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.productosFiltrados().length / this.cantidadPorPagina())));
  readonly productosPaginados = computed(() => { const inicio = (this.pagina() - 1) * this.cantidadPorPagina(); return this.productosFiltrados().slice(inicio, inicio + this.cantidadPorPagina()); });
  readonly desde = computed(() => this.productosFiltrados().length ? (this.pagina() - 1) * this.cantidadPorPagina() + 1 : 0);
  readonly hasta = computed(() => Math.min(this.pagina() * this.cantidadPorPagina(), this.productosFiltrados().length));
  cambiarCantidad(n: number): void { if ([10, 20, 50, 100].includes(n)) { this.cantidadPorPagina.set(n); this.pagina.set(1); } }
  async ngOnInit(): Promise<void> { await this.cargarDatos(); }
  async cargarDatos(): Promise<void> {
    if (!this.authService.admin()) { this.cargando.set(false); return; }
    this.cargando.set(true);
    try {
      const [productos, rate] = await Promise.all([this.productosService.listar(), this.configuracionService.obtenerTipoCambio()]);
      if (!Number.isFinite(rate) || rate <= 0) throw new Error('Tipo de cambio inválido');
      this.productos.set(productos); this.error.set(false); this.mensaje.set(''); this.tipoCambio.set(rate); this.pagina.set(Math.min(this.pagina(), this.totalPaginas()));
    } catch (error) { this.mostrarError(error); } finally { this.cargando.set(false); }
  }
  cambiarBusqueda(valor: string): void { this.busqueda.set(valor); this.pagina.set(1); }
  cambiarFiltro(valor: string): void { this.filtroEstado.set(valor); this.pagina.set(1); }
  anterior(): void { if (this.pagina() > 1) this.pagina.update(p => p - 1); }
  siguiente(): void { if (this.pagina() < this.totalPaginas()) this.pagina.update(p => p + 1); }
  money(product: Product, currency: Currency): number { return precioFinalConIGV(product, currency, this.tipoCambio()); }
  async eliminar(producto: Product): Promise<void> {
    if (this.busy() || !this.authService.admin()) return;
    this.busy.set(true); this.mensaje.set(''); this.error.set(false);
    try {
      const confirmar = await this.popupService.confirm('¿Eliminar producto?', `Se eliminará "${producto.name}" del inventario. Esta acción no se puede deshacer.`, 'Eliminar'); if (!confirmar) return;
      await this.productosService.eliminar(producto.id); await this.cargarDatos();
      if (this.error()) await this.popupService.warning('Producto eliminado', 'El producto se eliminó, pero no se pudo actualizar el listado.');
      else await this.popupService.success('¡Producto eliminado!', 'El producto fue retirado del inventario.');
    } catch (error) { this.mostrarError(error); await this.popupService.error('Error', (error as { message?: string })?.message || 'No se pudo eliminar el producto.'); } finally { this.busy.set(false); }
  }
  async cambiarPublicacion(producto: Product): Promise<void> {

    if (this.busy() || !this.authService.admin()) return;

    this.busy.set(true);
    this.mensaje.set('');
    this.error.set(false);

    try {

      const nuevoEstado = !producto.active;

      await this.productosService.actualizarPublicacion(
        producto.id,
        nuevoEstado
      );

      this.productos.update(productos =>
        productos.map(p =>
          p.id === producto.id
            ? { ...p, active: nuevoEstado }
            : p
        )
      );

      this.pagina.set(
        Math.min(this.pagina(), this.totalPaginas())
      );

      this.mensaje.set(
        nuevoEstado
          ? 'Producto publicado en el catálogo.'
          : 'Producto ocultado del catálogo.'
      );

    } catch (error) {

      this.mostrarError(error);

    } finally {

      this.busy.set(false);

    }

  }
  private mostrarError(error: unknown): void { this.error.set(true); this.mensaje.set((error as { message?: string })?.message || 'No se pudo completar la operación.'); }
}
