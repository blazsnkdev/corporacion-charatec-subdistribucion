import {
  Component,
  input,
  signal,
  computed,
  OnDestroy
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
export class ProductCarouselComponent implements OnDestroy {

  readonly productos = input.required<Product[]>();

  readonly rate = input.required<number>();

  readonly filtro = signal('');

  readonly dragging = signal(false);

  private pointerId: number | null = null;

  private startX = 0;
  private startScroll = 0;

  private ultimaPosicion = 0;
  private ultimoTiempo = 0;
  private velocidad = 0;

  private bloquearClick = false;

  private animationFrame: number | null = null;

  private destinoAnimacion: number | null = null;

  // ==========================================
  // FILTROS
  // ==========================================

  readonly filtros = computed(() =>

    [...new Set(
      this.productos().flatMap(etiquetasProducto)
    )].sort()

  );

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

    this.cancelarAnimacion();

    this.filtro.set(filtro);

    track.scrollLeft = 0;
    track.style.removeProperty('scroll-snap-type');

  }

  // ==========================================
  // DIMENSIONES DEL CARRUSEL
  // ==========================================

  private obtenerPaso(track: HTMLDivElement): number {

    const card =
      track.querySelector<HTMLElement>('app-product-card');

    if (!card) return 0;

    const gap =
      parseFloat(getComputedStyle(track).columnGap) || 0;

    return card.getBoundingClientRect().width + gap;

  }

  private limitar(
    track: HTMLDivElement,
    posicion: number
  ): number {

    return Math.max(
      0,
      Math.min(
        posicion,
        track.scrollWidth - track.clientWidth
      )
    );

  }

  private posicionCercana(
    track: HTMLDivElement,
    posicion: number
  ): number {

    const paso = this.obtenerPaso(track);

    if (!paso) return 0;

    const posicionLimitada = this.limitar(track, posicion);

    const maximo = Math.max(
      0,
      track.scrollWidth - track.clientWidth
    );

    const destino = this.limitar(
      track,
      Math.round(posicionLimitada / paso) * paso
    );

    return Math.abs(maximo - posicionLimitada) <
           Math.abs(destino - posicionLimitada)
      ? maximo
      : destino;

  }

  // ==========================================
  // FLECHAS LATERALES
  // ==========================================

  mover(
    track: HTMLDivElement,
    direccion: number
  ): void {

    const paso = this.obtenerPaso(track);

    if (!paso) return;

    const origen =
      this.destinoAnimacion ?? track.scrollLeft;

    const destino = this.posicionCercana(
      track,
      origen + paso * direccion
    );

    this.animarScroll(track, destino, 450);

  }

  // ==========================================
  // INICIAR ARRASTRE
  // ==========================================

  iniciarArrastre(
    event: PointerEvent,
    track: HTMLDivElement
  ): void {

    if (!event.isPrimary) return;

    this.cancelarAnimacion();

    this.bloquearClick = false;

    if (
      event.pointerType !== 'mouse' ||
      event.button !== 0
    ) {

      track.style.removeProperty('scroll-snap-type');

      return;

    }

    this.pointerId = event.pointerId;

    this.startX = event.clientX;

    this.startScroll = track.scrollLeft;

    this.ultimaPosicion = track.scrollLeft;

    this.ultimoTiempo = performance.now();

    this.velocidad = 0;

    this.dragging.set(false);

    track.style.scrollSnapType = 'none';

  }

  // ==========================================
  // ARRASTRAR PRODUCTOS
  // ==========================================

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

    track.scrollLeft = this.limitar(
      track,
      this.startScroll - distancia
    );

    const ahora = performance.now();

    const tiempo = ahora - this.ultimoTiempo;

    if (tiempo > 0) {

      const velocidadActual =
        (track.scrollLeft - this.ultimaPosicion) / tiempo;

      this.velocidad =
        this.velocidad * 0.35 +
        velocidadActual * 0.65;

    }

    this.ultimaPosicion = track.scrollLeft;

    this.ultimoTiempo = ahora;

  }

  // ==========================================
  // SOLTAR CON INERCIA
  // ==========================================

  finalizarArrastre(
    event: PointerEvent,
    track: HTMLDivElement
  ): void {

    if (this.pointerId !== event.pointerId) return;

    const estabaArrastrando = this.dragging();

    this.pointerId = null;

    this.dragging.set(false);

    if (!estabaArrastrando) {

      track.style.removeProperty('scroll-snap-type');

      return;

    }

    const tiempoSinMover =
      performance.now() - this.ultimoTiempo;

    const velocidad =
      event.type === 'pointerup' && tiempoSinMover < 100
        ? Math.max(-2.5, Math.min(2.5, this.velocidad))
        : 0;

    const proyeccion = track.scrollLeft + velocidad * 220;

    const destino = this.posicionCercana(
      track,
      proyeccion
    );

    const distancia = Math.abs(
      destino - track.scrollLeft
    );

    const duracion = Math.min(
      650,
      Math.max(300, distancia * 0.8)
    );

    this.animarScroll(track, destino, duracion);

    this.velocidad = 0;

  }

  // ==========================================
  // ANIMACION SUAVE
  // ==========================================

  private animarScroll(
    track: HTMLDivElement,
    destino: number,
    duracion = 500
  ): void {

    this.cancelarAnimacion();

    track.style.scrollSnapType = 'none';

    const origen = track.scrollLeft;

    const objetivo = this.limitar(track, destino);

    this.destinoAnimacion = objetivo;

    const distancia = objetivo - origen;

    if (
      Math.abs(distancia) < 1 ||
      window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches
    ) {

      track.scrollLeft = objetivo;

      this.destinoAnimacion = null;

      track.style.removeProperty('scroll-snap-type');

      return;

    }

    const inicio = performance.now();

    const animar = (ahora: number): void => {

      const progreso = Math.min(
        (ahora - inicio) / duracion,
        1
      );

      // Desaceleración cúbica

      const easing = 1 - Math.pow(1 - progreso, 3);

      track.scrollLeft = origen + distancia * easing;

      if (progreso < 1) {

        this.animationFrame =
          requestAnimationFrame(animar);

      } else {

        track.scrollLeft = this.limitar(track, objetivo);

        this.animationFrame = null;

        this.destinoAnimacion = null;

        track.style.removeProperty('scroll-snap-type');

      }

    };

    this.animationFrame =
      requestAnimationFrame(animar);

  }

  // ==========================================
  // CANCELAR ANIMACION
  // ==========================================

  private cancelarAnimacion(): void {

    if (this.animationFrame !== null) {

      cancelAnimationFrame(this.animationFrame);

      this.animationFrame = null;

    }

    this.destinoAnimacion = null;

  }

  // ==========================================
  // INTERRUPCIONES
  // ==========================================

  salirArrastre(track: HTMLDivElement): void {

    if (!this.dragging() && this.pointerId !== null) {

      this.pointerId = null;

      track.style.removeProperty('scroll-snap-type');

    }

  }

  interrumpirScroll(track: HTMLDivElement): void {

    if (this.animationFrame !== null) {

      this.cancelarAnimacion();

      track.style.removeProperty('scroll-snap-type');

    }

  }

  // ==========================================
  // EVITAR CLICS ACCIDENTALES
  // ==========================================

  controlarClick(event: MouseEvent): void {

    if (this.bloquearClick && event.detail !== 0) {

      event.preventDefault();

      event.stopImmediatePropagation();

      this.bloquearClick = false;

    }

  }

  ngOnDestroy(): void {

    this.cancelarAnimacion();

  }

}