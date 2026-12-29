import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  inject,
  PLATFORM_ID
} from '@angular/core';

import { isPlatformBrowser } from '@angular/common';

@Component({
  selector: 'app-brands-carousel',
  standalone: true,
  templateUrl: './brands-carousel.component.html',
  styleUrl: './brands-carousel.component.css'
})
export class BrandsCarouselComponent implements AfterViewInit, OnDestroy {

  @ViewChild('carousel')
  carousel!: ElementRef<HTMLDivElement>;

  private platformId = inject(PLATFORM_ID);
  private interval?: ReturnType<typeof setInterval>;

  brands = [
    'ASUS',
    'HP',
    'LENOVO',
    'ACER',
    'MSI',
    'INTEL',
    'AMD',
    'KINGSTON',
    'LOGITECH',
    'SAMSUNG'
  ];

  paused = false;
  dragging = false;

  private startX = 0;
  private scrollStart = 0;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.interval = setInterval(() => {
      if (!this.paused && !this.dragging) {
        this.move(1);
      }
    }, 3000);
  }

  move(direction: number): void {
    const el = this.carousel.nativeElement;

    const card = el.querySelector<HTMLElement>('.brand-card');
    if (!card) return;

    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = card.offsetWidth + gap;

    const max = el.scrollWidth - el.clientWidth;

    if (max <= 1) return;

    if (direction > 0 && el.scrollLeft >= max - 2) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (direction < 0 && el.scrollLeft <= 1) {
      el.scrollTo({ left: max, behavior: 'smooth' });
    } else {
      el.scrollBy({
        left: step * direction,
        behavior: 'smooth'
      });
    }
  }

  startDrag(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;

    const el = this.carousel.nativeElement;

    this.dragging = true;
    this.startX = event.clientX;
    this.scrollStart = el.scrollLeft;

    el.setPointerCapture(event.pointerId);
  }

  onDrag(event: PointerEvent): void {
    if (!this.dragging) return;

    event.preventDefault();

    this.carousel.nativeElement.scrollLeft =
      this.scrollStart - (event.clientX - this.startX);
  }

  stopDrag(): void {
    this.dragging = false;
  }

  ngOnDestroy(): void {
    clearInterval(this.interval);
  }
}