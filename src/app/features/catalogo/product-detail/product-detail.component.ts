import { CommonModule, ViewportScroller } from '@angular/common';

import {
  Component,
  inject,
  signal,
  computed,
  effect
} from '@angular/core';

import {
  ActivatedRoute,
  RouterLink
} from '@angular/router';

import { toSignal } from '@angular/core/rxjs-interop';

import {
  Product
} from '../../../core/models/product.model';

import {
  ProductosService
} from '../../../core/services/productos.service';

import {
  ConfiguracionService
} from '../../../core/services/configuracion.service';

import {
  AuthService
} from '../../../core/services/auth.service';

import {
  ProductCarouselComponent
} from '../../../shared/component/product-carousel/product-carousel.component';

import {
  convertirPrecio,
  calcularDescuento
} from '../../../shared/utils/price.utils';

import {
  generarWhatsApp
} from '../../../shared/utils/whatsapp.utils';


@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ProductCarouselComponent
  ],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.css'
})
export class ProductDetailComponent {

  private readonly route = inject(ActivatedRoute);

  private readonly productosService =
    inject(ProductosService);

  private readonly authService =
    inject(AuthService);

  private readonly configuracionService =
    inject(ConfiguracionService);

  private readonly viewport =
    inject(ViewportScroller);

  private readonly parametros = toSignal(
    this.route.paramMap,
    {
      initialValue: this.route.snapshot.paramMap
    }
  );

  readonly producto = signal<Product | null>(null);

  readonly similares = signal<Product[]>([]);

  readonly cargando = signal(true);

  readonly error = signal('');

  readonly errorSimilares = signal('');

readonly tabActiva = signal<'descripcion' | 'especificaciones'>(
  'descripcion'
);
  readonly imagenValida = signal(true);

  readonly rate = this.configuracionService.tipoCambio;


  // ==========================================
  // PERMISOS
  // ==========================================

  readonly accesoPrivado = computed(() =>

    this.authService.puedeVerPrecios() &&
    this.producto() !== null &&
    !this.producto()?.publico

  );

  readonly puedeVerPrecios = computed(() =>

    this.accesoPrivado() &&
    this.rate() > 0

  );


  // ==========================================
  // PRECIOS
  // ==========================================

  readonly precioUSD = computed(() => {

    const p = this.producto();

    return p && this.puedeVerPrecios()
      ? convertirPrecio(p, 'USD', this.rate())
      : 0;

  });

  readonly precioPEN = computed(() => {

    const p = this.producto();

    return p && this.puedeVerPrecios()
      ? convertirPrecio(p, 'PEN', this.rate())
      : 0;

  });

  readonly precioAnterior = computed(() => {

    const p = this.producto();

    return p && this.puedeVerPrecios()
      ? convertirPrecio(p, 'USD', this.rate(), true)
      : 0;

  });

  readonly descuento = computed(() => {

    const p = this.producto();

    return p && this.puedeVerPrecios()
      ? calcularDescuento(p)
      : 0;

  });


  // ==========================================
  // WHATSAPP
  // ==========================================

  readonly whatsapp = computed(() => {

    const p = this.producto();

    if (!p || !this.puedeVerPrecios()) return '';

    return generarWhatsApp(

      p,

      this.rate(),

      this.authService.nombreCompleto(),

      this.authService.user()

    );

  });


  // ==========================================
  // ESPECIFICACIONES TECNICAS
  // ==========================================

  readonly especificaciones = computed(() => {

    const specs = this.producto()?.specs ?? '';

    return specs
      .split(/\r?\n/)
      .map(linea => linea.trim())
      .filter(Boolean)
      .map(linea => {

        const separador = linea.indexOf(':');

        return {

          nombre: separador >= 0
            ? linea.substring(0, separador).trim()
            : '',

          valor: separador >= 0
            ? linea.substring(separador + 1).trim()
            : linea

        };

      });

  });


  // ==========================================
  // CARGAR PRODUCTO Y SIMILARES
  // ==========================================

  constructor() {

    effect(onCleanup => {

      const id = Number(
        this.parametros().get('id')
      );

      const privado =
        this.authService.puedeVerPrecios();

      let cancelado = false;

      onCleanup(() => {

        cancelado = true;

      });

      this.producto.set(null);
      this.similares.set([]);
      this.error.set('');
      this.errorSimilares.set('');
      this.cargando.set(true);
      this.imagenValida.set(true);
      this.tabActiva.set('descripcion');

      if (!Number.isSafeInteger(id) || id <= 0) {

        this.error.set('Producto no válido.');
        this.cargando.set(false);

        return;

      }

      if (privado) {

        void this.configuracionService
          .obtenerTipoCambio()
          .catch(console.error);

      }

      void (async () => {

        try {

          const p = privado

            ? await this.productosService.obtenerPorId(id)

            : await this.productosService.obtenerDetallePublico(id);

          if (cancelado) return;

          if (!p.active) {

            throw new Error('Producto no disponible.');

          }

          this.producto.set(p);

          this.cargando.set(false);

          this.viewport.scrollToPosition([0, 0]);

          try {

            const relacionados =
              await this.productosService.listarSimilares(
                p,
                privado
              );

            if (!cancelado) {

              this.similares.set(relacionados);

            }

          } catch {

            if (!cancelado) {

              this.errorSimilares.set(
                'No se pudieron cargar los productos similares.'
              );

            }

          }

        } catch {

          if (!cancelado) {

            this.error.set(
              'El producto no está disponible.'
            );

          }

        } finally {

          if (!cancelado) {

            this.cargando.set(false);

          }

        }

      })();

    });

  }

}