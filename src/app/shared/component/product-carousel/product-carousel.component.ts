import {
  Component,
  input,
  signal,
  computed
} from '@angular/core';

import {
  Product
} from '../../../core/models/product.model';

import {
  ProductCardComponent
} from '../product-card/product-card.component';

import {
  etiquetasProducto
} from '../../utils/product-tags.utils';


@Component({
  selector: 'app-product-carousel',
  standalone: true,
  imports: [ProductCardComponent],
  templateUrl: './product-carousel.component.html',
  styleUrl: './product-carousel.component.css'
})
export class ProductCarouselComponent {

  readonly productos = input.required<Product[]>();

  readonly rate = input.required<number>();

  readonly filtro = signal('');

  readonly dragging = signal(false);

  private pointerId: number | null = null;

  private startX = 0;

  private startScroll = 0;

  private bloquearClick = false;


  // FILTROS DISPONIBLES

  readonly filtros = computed(() =>

    [...new Set(
      this.productos().flatMap(etiquetasProducto)
    )].sort()

  );


  // PRODUCTOS FILTRADOS

  readonly filtrados = computed(() => {

    const filtro = this.filtro();

    return this.productos().filter(producto =>
      !filtro ||
      !this.filtros().includes(filtro) ||
      etiquetasProducto(producto).includes(filtro)
    );

  });


  seleccionarFiltro(
    filtro: string,
    track: HTMLDivElement
  ): void {

    this.filtro.set(filtro);

    track.scrollLeft = 0;

  }


  // FLECHAS LATERALES

  mover(
    track: HTMLDivElement,
    direccion: number
  ): void {

    const card =
      track.querySelector<HTMLElement>('app-product-card');

    if (!card) return;

    const gap =
      parseFloat(getComputedStyle(track).columnGap) || 0;

    track.scrollBy({
      left: (card.offsetWidth + gap) * direccion,
      behavior: 'smooth'
    });

  }


  // ARRASTRAR CON EL MOUSE

  iniciarArrastre(
    event: PointerEvent,
    track: HTMLDivElement
  ): void {

    if (
      event.pointerType !== 'mouse' ||
      event.button !== 0
    ) {
      return;
    }

    this.pointerId = event.pointerId;

    this.startX = event.clientX;

    this.startScroll = track.scrollLeft;

    this.bloquearClick = false;

    this.dragging.set(false);

  }


  arrastrar(
    event: PointerEvent,
    track: HTMLDivElement
  ): void {

    if (this.pointerId !== event.pointerId) {
      return;
    }

    const distancia = event.clientX - this.startX;

    if (!this.dragging() && Math.abs(distancia) < 7) {
      return;
    }

    if (!this.dragging()) {

      track.setPointerCapture(event.pointerId);

      this.dragging.set(true);

      this.bloquearClick = true;

    }

    event.preventDefault();

    track.scrollLeft = this.startScroll - distancia;

  }


  finalizarArrastre(): void {

    this.pointerId = null;

    this.dragging.set(false);

  }


  salirArrastre(): void {

    if (!this.dragging()) {

      this.pointerId = null;

    }

  }


  controlarClick(event: MouseEvent): void {

    if (this.bloquearClick && event.detail !== 0) {

      event.preventDefault();

      event.stopPropagation();

      this.bloquearClick = false;

    }

  }

}