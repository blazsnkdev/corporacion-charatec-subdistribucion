import {
  Component,
  input,
  computed,
  inject
} from '@angular/core';
import {
  esProductoNuevo,
  etiquetasProducto
} from '../../utils/product-tags.utils';
import { CommonModule } from '@angular/common';

import {
  AuthService
} from '../../../core/services/auth.service';

import {
  Product
} from '../../../core/models/product.model';

import {
  convertirPrecio,
  calcularDescuento
} from '../../utils/price.utils';

import {
  generarWhatsApp
} from '../../utils/whatsapp.utils';


@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './product-card.component.html',
  styleUrl: './product-card.component.css'
})
export class ProductCardComponent {

  private readonly authService =
    inject(AuthService);


  readonly product = input.required<Product>();

  readonly rate = input.required<number>();
readonly esNuevo = computed(() =>
  esProductoNuevo(this.product())
);

readonly etiquetas = computed(() =>
  etiquetasProducto(this.product())
);

  // ==========================================
  // PRECIOS
  // ==========================================
readonly etiquetasVisibles = computed(() =>

  this.etiquetas().filter(
    tag => tag !== this.tipoProducto()
  )

);
  readonly precioUSD = computed(() =>
    convertirPrecio(
      this.product(),
      'USD',
      this.rate()
    )
  );

  readonly precioPEN = computed(() =>
    convertirPrecio(
      this.product(),
      'PEN',
      this.rate()
    )
  );
  readonly nombreVisible = computed(() => {

  const producto = this.product();

  let nombre = producto.name.trim();

  const prefijos = [
    this.tipoProducto(),
    'NOTEBOOK',
    producto.brand
  ];

  for (const prefijo of prefijos) {

    const inicio = prefijo.trim() + ' ';

    if (
      nombre.toUpperCase()
        .startsWith(inicio.toUpperCase())
    ) {

      nombre = nombre.substring(inicio.length).trim();

    }

  }

  return nombre;

});
readonly tipoProducto = computed(() => {

  const categoria = this.product()
    .category.trim().toUpperCase();

  if (this.etiquetas().includes('LAPTOP')) {
    return 'LAPTOP';
  }

  return categoria;

});
  readonly precioAnterior = computed(() =>
    convertirPrecio(
      this.product(),
      'USD',
      this.rate(),
      true
    )
  );

  readonly descuento = computed(() =>
    calcularDescuento(this.product())
  );


  // ==========================================
  // ESPECIFICACIONES
  // ==========================================

  readonly especificaciones = computed(() => {

    const pn = (this.product().part_number ?? '')
      .trim()
      .toUpperCase();

    return (this.product().specs || '')

      .split(/\r?\n/)

      .map(s => s.trim())

      .filter(Boolean)

      .filter(spec => {

        const texto = spec
          .replace(
            /^(PN|P\/N|PART NUMBER|NÚMERO DE PARTE)\s*:\s*/i,
            ''
          )
          .trim()
          .toUpperCase();

        return !pn || texto !== pn;

      });

  });


  // ==========================================
  // COTIZACION POR WHATSAPP
  // ==========================================

  readonly whatsapp = computed(() =>

    generarWhatsApp(

      this.product(),

      this.rate(),

      this.authService.nombreCompleto(),

      this.authService.user()

    )

  );


  // ==========================================
  // OCULTAR IMAGEN NO DISPONIBLE
  // ==========================================

  ocultarImagen(event: Event): void {

    const imagen =
      event.target as HTMLImageElement;

    imagen.style.display = 'none';

  }

}