
import {
  Component,
  OnInit,
  inject,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import {
  ProductosService
} from '../../../../core/services/productos.service';

import { ConfiguracionService } from '../../../../core/services/configuracion.service';
import {
  AuthService
} from '../../../../core/services/auth.service';

import {
  Product,
  Currency,
  createEmptyProduct
} from '../../../../core/models/product.model';

import {
  PopupService
} from '../../../../core/services/popup.service';
import {
  IGV,
  convertirPrecio,
  calcularPrecioReferencial,
  calcularPrecioVenta
} from '../../../../shared/utils/price.utils';

import {
  ProductCostInput
} from '../../../../core/models/product-cost.model';

@Component({
  selector: 'app-registro-producto',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './registro.component.html',
  styleUrl: './registro.component.css'
})
export class RegistroComponent implements OnInit {

  private readonly productosService =
    inject(ProductosService);

  private readonly configuracionService =
    inject(ConfiguracionService);

  readonly authService = inject(AuthService);
  private readonly popupService = inject(PopupService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly cargando = signal(true);
  readonly busy = signal(false);
  readonly mensaje = signal('');
  readonly error = signal(false);

  readonly tipoCambio = signal(0);



  form: Product = createEmptyProduct();
// ==========================================
// CONFIGURACION DE COSTOS
// ==========================================

readonly modoPrecio =
  signal<'automatico' | 'manual'>('automatico');

readonly costoCompra = signal<number | null>(null);

readonly porcentajeGanancia = signal<number | null>(3);

readonly cargandoCosto = signal(false);

private versionEdicion = 0;


// ==========================================
// PRECIO DE VENTA CALCULADO
// ==========================================

readonly precioVentaCalculado = computed(() =>

  calcularPrecioVenta(
    this.costoCompra() ?? 0,
    this.porcentajeGanancia() ?? 0
  )

);


// ==========================================
// GANANCIA ESTIMADA
// ==========================================

gananciaUSD(): number | null {
  const costo = this.costoCompra();
  if (costo === null || !Number.isFinite(costo) || costo <= 0 || !Number.isFinite(this.form.price)) return null;
  return this.money(this.form, 'USD') - costo;
}

gananciaPEN(): number | null {
  const ganancia = this.gananciaUSD();
  return ganancia === null ? null : ganancia * this.tipoCambio();
}

porcentajeManual(): number | null {
  const ganancia = this.gananciaUSD();
  const costo = this.costoCompra();
  return ganancia === null || !costo ? null : ganancia / costo * 100;
}

perdida(): boolean { return (this.gananciaUSD() ?? 0) < 0; }

  archivo: File | null = null;

  imagenPreview = '';

  async ngOnInit(): Promise<void> {
    try {
      const rate = await this.configuracionService.obtenerTipoCambio();
      if (!Number.isFinite(rate) || rate <= 0) throw new Error('Tipo de cambio inválido.');
      this.tipoCambio.set(rate);
      const parametro = this.route.snapshot.paramMap.get('id');
      if (parametro !== null) {
        const id = Number(parametro);
        if (!Number.isSafeInteger(id) || id <= 0) throw new Error('ID inválido.');
        await this.editar(await this.productosService.obtenerPorId(id));
        if (this.form.id !== id) await this.volver();
      } else {
        this.nuevoProducto();
      }
    } catch (error) {
      this.mostrarError(error);
      await this.popupService.error('Error al cargar', this.mensaje());
      await this.volver();
    } finally {
      this.cargando.set(false);
    }
  }

  async volver(): Promise<void> {
    await this.router.navigate(['/admin/productos']);
  }

  money(
    product: Product,
    currency: Currency
  ): number {

    if (this.tipoCambio() <= 0) return 0;

    return convertirPrecio(
      product,
      currency,
      this.tipoCambio()
    );

  }

  referenciaInterna(): number {

    return calcularPrecioReferencial(
      Number(this.form.price) || 0
    );

  }

// ==========================================
// CAMBIAR MODO DE PRECIO
// ==========================================
cambiarModoPrecio(
  modo: 'automatico' | 'manual'
): void {

  if (this.cargandoCosto() || this.busy()) {
    return;
  }

  if (modo === this.modoPrecio()) return;
  if (modo === 'automatico') {
    const porcentaje = this.porcentajeManual();
    this.porcentajeGanancia.set(porcentaje === null ? 3 : Math.max(0, Math.round(porcentaje * 100) / 100));
    if (this.form.currency !== 'USD') this.cambiarMonedaManual('USD');
    this.modoPrecio.set(modo);
    this.form.currency = 'USD';
    this.actualizarPrecioFinal();
  } else {
    this.modoPrecio.set(modo);
    this.prepararPrecioManual();
  }

}

// ==========================================
// CAMBIAR COSTO DE COMPRA
// ==========================================

cambiarCostoCompra(valor: number | null): void {

  this.costoCompra.set(valor);

  this.actualizarPrecioFinal();

}


// ==========================================
// CAMBIAR PORCENTAJE DE GANANCIA
// ==========================================

cambiarPorcentajeGanancia(
  valor: number | null
): void {

  this.porcentajeGanancia.set(valor);

  this.actualizarPrecioFinal();

}


// ==========================================
// ACTUALIZAR PRECIO FINAL
// ==========================================

actualizarPrecioFinal(): void {

  if (this.modoPrecio() !== 'automatico') {

    return;

  }

  this.form.currency = 'USD';

  this.form.price = this.precioVentaCalculado();

}


// ==========================================
// VALIDAR COSTOS
// ==========================================

costosValidos(): boolean {
  if (this.modoPrecio() === 'manual') {
    return Number.isFinite(this.form.price) && this.form.price >= 0;
  }
  const costo = this.costoCompra();
  if (costo === null || !Number.isFinite(costo) || costo <= 0 || costo > 999999999999.99 || Math.abs(costo * 100 - Math.round(costo * 100)) > 0.001) return false;
  const porcentaje = this.porcentajeGanancia();
  return porcentaje !== null && Number.isFinite(porcentaje) && porcentaje >= 0 && porcentaje <= 999999.99 && Math.abs(porcentaje * 100 - Math.round(porcentaje * 100)) <= 0.001;
}

// ==========================================
// PRECIO MANUAL SEGUN MONEDA
// ==========================================

precioManualVisible(): number | null {

  if (!Number.isFinite(this.form.price)) {
    return null;
  }

  return this.form.currency === 'USD'
    ? this.precioManualUSD()
    : Math.round(this.form.price * 100) / 100;

}

cambiarPrecioManual(valor: number | null): void {

  if (valor === null) {

    this.form.price = NaN;

    return;

  }

  this.form.price =
    this.form.currency === 'USD'
      ? Math.round(
          valor / (1 + IGV) * 1000000
        ) / 1000000
      : valor;

}

cambiarMonedaManual(moneda: Currency): void {

  if (this.form.currency === moneda) {
    return;
  }

  const precio = convertirPrecio(
    this.form,
    moneda,
    this.tipoCambio()
  );

  const referencia =
    this.form.reference_price === null
      ? null
      : convertirPrecio(
          this.form,
          moneda,
          this.tipoCambio(),
          true
        );

  this.form.currency = moneda;

  this.form.price = precio;

  this.form.reference_price = referencia;

}
nuevoProducto(): void {

  this.versionEdicion++;

  this.form = createEmptyProduct();

  this.archivo = null;

  this.imagenPreview = '';

  this.mensaje.set('');

  this.cargandoCosto.set(false);

  // REINICIAR COSTOS

  this.modoPrecio.set('automatico');

  this.costoCompra.set(null);

  this.porcentajeGanancia.set(3);

}

// ==========================================
// PRECIO MANUAL CON IGV
// ==========================================

precioManualUSD(): number | null {

  if (!Number.isFinite(this.form.price)) {
    return null;
  }

  return Math.round(
    this.money(this.form, 'USD') *
    (1 + IGV) * 100
  ) / 100;

}

cambiarPrecioManualUSD(valor: number | null): void {

  this.prepararPrecioManual();

  this.form.price = valor === null
    ? NaN
    : Math.round(
        valor / (1 + IGV) * 1000000
      ) / 1000000;

}


// ==========================================
// NORMALIZAR MONEDA BASE
// ==========================================
prepararPrecioManual(): void {

  if (
    this.form.currency !== 'USD' &&
    this.form.currency !== 'PEN'
  ) {
    this.form.currency = 'USD';
  }

}


// ==========================================
// PRECIO REFERENCIAL
// ==========================================
precioReferencialVisible(): number | null {

  if (this.form.reference_price === null) {
    return null;
  }

  return Math.round(

    this.form.reference_price *
    (this.form.currency === 'USD' ? 1 + IGV : 1) *
    100

  ) / 100;

}
cambiarPrecioReferencial(valor: number | null): void {

  if (valor === null || valor === 0) {

    this.form.reference_price = null;

    return;

  }

  this.form.reference_price =
    this.form.currency === 'USD'

      ? Math.round(
          valor / (1 + IGV) * 1000000
        ) / 1000000

      : valor;

}
referenciaConIGV(moneda: Currency): number | null {
  if (this.form.reference_price === null || !Number.isFinite(this.form.reference_price) || this.tipoCambio() <= 0) return null;
  const valor = convertirPrecio(this.form, moneda, this.tipoCambio(), true);
  return Math.round(valor * (moneda === 'USD' ? 1 + IGV : 1) * 100) / 100;
}

referenciaSugerida(moneda: Currency): number {
  const valor = this.money(this.form, moneda) * (moneda === 'USD' ? 1 + IGV : 1);
  return calcularPrecioReferencial(Number.isFinite(valor) ? valor : 0, 12);
}

referenciaInternaVisible(): number {

  const precioFinal =

    this.form.currency === 'USD'

      ? this.precioManualUSD() ?? 0

      : this.form.price;

  return calcularPrecioReferencial(
    Number.isFinite(precioFinal)
      ? precioFinal
      : 0,
    12
  );

}


async editar(producto: Product): Promise<void> {

  if (this.busy()) {

    return;

  }

  const version = ++this.versionEdicion;

  this.form = { ...producto };

  this.archivo = null;

  this.imagenPreview = producto.photo || '';

  this.mensaje.set('');

  this.error.set(false);

  this.cargandoCosto.set(true);

  this.modoPrecio.set('manual');

  this.costoCompra.set(null);

  this.porcentajeGanancia.set(null);

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });

  try {

    const costo =

      await this.productosService.obtenerCosto(
        producto.id
      );

    if (version !== this.versionEdicion) {

      return;

    }

    if (costo) {

      this.costoCompra.set(
        Number(costo.purchase_cost)
      );

      this.porcentajeGanancia.set(
        Number(costo.profit_percentage)
      );

      this.modoPrecio.set(costo.pricing_mode === 'manual' ? 'manual' : 'automatico');

      // No recalcular al abrir: conservar el precio guardado.

    }

  } catch (error) {

    if (version !== this.versionEdicion) {

      return;

    }

    this.mostrarError(error);

    this.nuevoProducto();

    await this.popupService.error(

      'Error al recuperar costos',

      'No se pudieron recuperar los costos del producto. Intenta editarlo nuevamente.'

    );

  } finally {

    if (version === this.versionEdicion) {

      this.cargandoCosto.set(false);

    }

  }

}


  seleccionarImagen(event: Event): void {

    const input = event.target as HTMLInputElement;

    const file = input.files?.[0];

    this.archivo = null;

    this.imagenPreview = this.form.photo || '';

    if (!file) {
      return;
    }

    try {

      this.productosService.validarImagen(file);

      this.archivo = file;

      const reader = new FileReader();

      reader.onload = () => {

        if (this.archivo === file) {
          this.imagenPreview = String(reader.result);
        }

      };

      reader.readAsDataURL(file);

    } catch (error) {

      input.value = '';

      this.mostrarError(error);

    }

  }


async guardar(): Promise<void> {

  if (

    this.busy() ||

    this.cargandoCosto() || this.cargando() ||

    !this.authService.admin()

  ) {

    return;

  }

  if (!this.costosValidos()) {

    await this.popupService.warning(

      'Revisa los costos',

      this.modoPrecio() === 'manual' ? 'Ingresa un precio final válido.' : 'Ingresa un costo de compra y un porcentaje de ganancia válidos.'

    );

    return;

  }

  const pn = (this.form.part_number ?? '').trim().toUpperCase();
  if (!pn || pn.length > 150 || !this.form.name.trim() ||
      !this.form.brand.trim() || !this.form.category.trim() ||
      !Number.isInteger(this.form.stock) || this.form.stock < 0) {
    await this.popupService.warning('Datos incompletos', 'Revisa el artículo, Part Number, marca, categoría y stock.');
    return;
  }
  this.form.part_number = pn;

  this.busy.set(true);

  this.mensaje.set('');

  this.error.set(false);

  try {

    const editando = this.form.id > 0;

    let costos: ProductCostInput | null = null;
// ======================================
// PRECIO MANUAL CON IGV
// ======================================

if (this.modoPrecio() === 'manual') {

  this.prepararPrecioManual();

  if (
    !Number.isFinite(this.form.price) ||
    this.form.price < 0
  ) {

    throw new Error(
      'Ingresa un precio de venta válido.'
    );

  }

}

    // ======================================
    // PRECIO AUTOMATICO
    // ======================================

    if (this.modoPrecio() === 'automatico') {

      costos = {

        purchase_cost:
          Number(this.costoCompra()),

        profit_percentage:
          Number(this.porcentajeGanancia())

      };

      this.actualizarPrecioFinal();

    }


    // ======================================
    // VALIDAR PRECIO REFERENCIAL
    // ======================================

    if (

      this.form.reference_price !== null &&

      this.form.reference_price <= this.form.price

    ) {

      throw new Error(

        'El precio referencial debe ser superior al precio final.'

      );

    }


    // ======================================
    // GUARDAR PRODUCTO Y COSTOS
    // ======================================

    // Sin costos en modo manual: el RPC original conserva el precio ingresado.
    await this.productosService.guardarConCostos(this.form, costos, this.archivo);


    await this.popupService.success(
      editando ? '¡Producto actualizado!' : '¡Producto registrado!',
      'Los datos se guardaron correctamente.'
    );
    await this.volver();

  } catch (error) {

    this.mostrarError(error);

    await this.popupService.error(

      'Error al guardar',

      (error as { message?: string })?.message ||

      'Revisa los datos del producto.'

    );

  } finally {

    this.busy.set(false);

  }

}



 
  private mostrarError(error: unknown): void {

    this.error.set(true);

    this.mensaje.set(
      (error as { message?: string })?.message ||
      'No se pudo completar la operación.'
    );

  }

}
