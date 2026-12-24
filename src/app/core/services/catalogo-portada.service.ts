import { Injectable, signal } from '@angular/core';

/** Estado de presentación compartido únicamente entre cabecera y catálogo. */
@Injectable({ providedIn: 'root' })
export class CatalogoPortadaService {
  readonly busqueda = signal('');
  readonly soloStock = signal(false);
  readonly pagina = signal(1);
  readonly rate = signal(0);

  buscar(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(1);
  }

  filtrarStock(valor: boolean): void {
    this.soloStock.set(valor);
    this.pagina.set(1);
  }

  reset(): void {
    this.busqueda.set('');
    this.soloStock.set(false);
    this.pagina.set(1);
    this.rate.set(0);
  }
}
