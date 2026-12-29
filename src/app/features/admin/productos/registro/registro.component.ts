import {
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import {
  ProductosService
} from '../../../../core/services/productos.service';

import {
  ConfiguracionService
} from '../../../../core/services/configuracion.service';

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
  convertirPrecio
} from '../../../../shared/utils/price.utils';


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

  private readonly productosService = inject(ProductosService);

  private readonly configuracionService =
    inject(ConfiguracionService);

  readonly authService = inject(AuthService);

  private readonly popupService = inject(PopupService);

  private readonly router = inject(Router);

  private readonly route = inject(ActivatedRoute);


  // ESTADOS

  readonly cargando = signal(true);

  readonly busy = signal(false);

  readonly mensaje = signal('');

  readonly error = signal(false);

  readonly tipoCambio = signal(0);


  // FORMULARIO

  form: Product = createEmptyProduct();

  archivo: File | null = null;

  imagenPreview = '';


  // ==========================================
  // ETIQUETAS
  // ==========================================

  readonly etiquetasDisponibles = [
    'LAPTOP',
    'GAMER',
    'OFICINA',
    'MONITOR',
    'TABLET',
    'IMPRESORA',
    'COMPONENTE',
    'ACCESORIO',
    'ALMACENAMIENTO'
  ];

  tieneEtiqueta(etiqueta: string): boolean {

    return (this.form.tags ?? []).includes(etiqueta);

  }

  seleccionarEtiqueta(etiqueta: string): void {

    const tags = this.form.tags ?? [];

    this.form.tags = tags.includes(etiqueta)
      ? tags.filter(t => t !== etiqueta)
      : [...tags, etiqueta];

  }


  // ==========================================
  // INICIALIZACIÓN
  // ==========================================

  async ngOnInit(): Promise<void> {

    try {

      const rate =
        await this.configuracionService.obtenerTipoCambio();

      if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error('Tipo de cambio inválido.');
      }

      this.tipoCambio.set(rate);

      const parametro =
        this.route.snapshot.paramMap.get('id');

      if (parametro !== null) {

        const id = Number(parametro);

        if (!Number.isSafeInteger(id) || id <= 0) {
          throw new Error('ID inválido.');
        }

        const producto =
          await this.productosService.obtenerPorId(id);

        this.form = {
          ...producto,
          tags: [...(producto.tags ?? [])]
        };

        this.imagenPreview = producto.photo || '';

      } else {

        this.form = createEmptyProduct();

      }

    } catch (error) {

      this.mostrarError(error);

      await this.popupService.error(
        'Error al cargar',
        this.mensaje()
      );

      await this.volver();

    } finally {

      this.cargando.set(false);

    }

  }


  // ==========================================
  // CONVERSIÓN DE MONEDA
  // ==========================================

  money(
    product: Product,
    currency: Currency
  ): number {

    if (
      this.tipoCambio() <= 0 ||
      !Number.isFinite(product.price)
    ) {
      return 0;
    }

    return convertirPrecio(
      product,
      currency,
      this.tipoCambio()
    );

  }


  cambiarMonedaManual(moneda: Currency): void {

    if (this.form.currency === moneda) {
      return;
    }

    const precio = Number.isFinite(this.form.price)
      ? convertirPrecio(
          this.form,
          moneda,
          this.tipoCambio()
        )
      : NaN;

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


  // ==========================================
  // PRECIO FINAL MANUAL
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


  precioManualUSD(): number | null {

    if (!Number.isFinite(this.form.price)) {
      return null;
    }

    return Math.round(
      this.money(this.form, 'USD') *
      (1 + IGV) * 100
    ) / 100;

  }


  // ==========================================
  // PRECIO ANTERIOR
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

    if (
      this.form.reference_price === null ||
      !Number.isFinite(this.form.reference_price) ||
      this.tipoCambio() <= 0
    ) {
      return null;
    }

    const valor = convertirPrecio(
      this.form,
      moneda,
      this.tipoCambio(),
      true
    );

    return Math.round(
      valor *
      (moneda === 'USD' ? 1 + IGV : 1) *
      100
    ) / 100;

  }


  // ==========================================
  // SELECCIONAR IMAGEN
  // ==========================================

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


  // ==========================================
  // GUARDAR PRODUCTO
  // ==========================================

  async guardar(): Promise<void> {

    if (
      this.busy() ||
      this.cargando() ||
      !this.authService.admin()
    ) {
      return;
    }

    const pn =
      (this.form.part_number ?? '')
        .trim()
        .toUpperCase();

    if (
      !pn ||
      pn.length > 150 ||
      !this.form.name.trim() ||
      !this.form.brand.trim() ||
      !this.form.category.trim()
    ) {

      await this.popupService.warning(
        'Datos incompletos',
        'Completa el nombre, Part Number, marca y categoría.'
      );

      return;

    }


    // VALIDAR PRECIO

    if (
      !Number.isFinite(this.form.price) ||
      this.form.price < 0
    ) {

      await this.popupService.warning(
        'Precio inválido',
        'Ingresa un precio de venta válido.'
      );

      return;

    }


    // VALIDAR STOCK

    if (
      !Number.isInteger(this.form.stock) ||
      this.form.stock < 0
    ) {

      await this.popupService.warning(
        'Stock inválido',
        'Ingresa una cantidad válida.'
      );

      return;

    }


    // VALIDAR PRECIO ANTERIOR

    if (
      this.form.reference_price !== null &&
      (
        !Number.isFinite(this.form.reference_price) ||
        this.form.reference_price <= this.form.price
      )
    ) {

      await this.popupService.warning(
        'Precio anterior inválido',
        'El precio anterior debe superar al precio final.'
      );

      return;

    }


    this.form.part_number = pn;

    this.busy.set(true);

    this.mensaje.set('');

    this.error.set(false);


    try {

      const editando = this.form.id > 0;

      await this.productosService.guardarPrecioFinal(
        this.form,
        this.archivo
      );

      await this.popupService.success(

        editando
          ? '¡Producto actualizado!'
          : '¡Producto registrado!',

        'Los datos se guardaron correctamente.'

      );

      await this.volver();

    } catch (error) {

      this.mostrarError(error);

      await this.popupService.error(
        'Error al guardar',
        this.mensaje()
      );

    } finally {

      this.busy.set(false);

    }

  }


  // ==========================================
  // NAVEGACIÓN
  // ==========================================

  async volver(): Promise<void> {

    await this.router.navigate(['/admin/productos']);

  }


  // ==========================================
  // ERRORES
  // ==========================================

  private mostrarError(error: unknown): void {

    this.error.set(true);

    this.mensaje.set(
      (error as { message?: string })?.message ||
      'No se pudo completar la operación.'
    );

  }

}