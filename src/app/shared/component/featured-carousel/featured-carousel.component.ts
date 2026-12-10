import {
  Component,
  signal,
  computed,
  OnInit,
  OnDestroy
} from '@angular/core';

import { CommonModule } from '@angular/common';

interface Banner {
  imagen: string;
  alt: string;
}

@Component({
  selector: 'app-featured-carousel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './featured-carousel.component.html',
  styleUrl: './featured-carousel.component.css'
})

export class FeaturedCarouselComponent
  implements OnInit, OnDestroy {

  // ==========================================
  // IMAGENES PUBLICITARIAS
  // ==========================================

  readonly banners: Banner[] = [

    {
      imagen: '/banners/1ebd38cd-a805-4dca-a3ab-b1bd417cc79f.png',
      alt: 'Promoción Corporación Charatec 01'
    },

    {
      imagen: '/banners/8645c48d-f299-4a9e-9ba0-39c9ca6b8cc6.png',
      alt: 'Promoción Corporación Charatec 02'
    },

    {
      imagen: '/banners/26586abf-785b-418c-bd56-683ae30153c5.png',
      alt: 'Promoción Corporación Charatec 03'
    }

  ];

  readonly indice = signal(0);

  readonly pausado = signal(false);

  readonly mouseEncima = signal(false);

  readonly focoDentro = signal(false);

  private timer?: ReturnType<typeof setInterval>;

  readonly bannerActual = computed(() =>
    this.banners[this.indice()] ?? null
  );

  // ==========================================
  // REPRODUCCION AUTOMATICA
  // ==========================================

  ngOnInit(): void {

    this.timer = setInterval(() => {

      if (
        !this.pausado() &&
        !this.mouseEncima() &&
        !this.focoDentro()
      ) {

        this.siguiente();

      }

    }, 6000);

  }

  ngOnDestroy(): void {

    clearInterval(this.timer);

  }

  // ==========================================
  // NAVEGACION
  // ==========================================

  anterior(): void {

    const total = this.banners.length;

    if (total <= 1) return;

    this.indice.update(i =>
      (i - 1 + total) % total
    );

  }

  siguiente(): void {

    const total = this.banners.length;

    if (total <= 1) return;

    this.indice.update(i =>
      (i + 1) % total
    );

  }

  seleccionar(index: number): void {

    if (
      index >= 0 &&
      index < this.banners.length
    ) {

      this.indice.set(index);

    }

  }

  cambiarPausa(): void {

    this.pausado.update(valor => !valor);

  }

}