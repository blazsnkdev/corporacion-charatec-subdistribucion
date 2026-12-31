import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
  effect,
  untracked
} from '@angular/core';
import {
  ProductCarouselComponent
} from '../../shared/component/product-carousel/product-carousel.component';
import {
  BrandsCarouselComponent
} from '../../shared/component/brands-carousel/brands-carousel.component';

import {
  esProductoNuevo,
  fechaCatalogo
} from '../../shared/utils/product-tags.utils';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogoPortadaService } from '../../core/services/catalogo-portada.service';

import {
  Router
} from '@angular/router';

import {
  AuthService
} from '../../core/services/auth.service';

import {
  ProductosService
} from '../../core/services/productos.service';

import {
  ConfiguracionService
} from '../../core/services/configuracion.service';

import {
  Product
} from '../../core/models/product.model';

import {
  FeaturedCarouselComponent
} from '../../shared/component/featured-carousel/featured-carousel.component';

import {
  convertirPrecio
} from '../../shared/utils/price.utils';

@Component({
  selector: 'app-catalogo',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    FeaturedCarouselComponent,
    ProductCarouselComponent,
    BrandsCarouselComponent
  ],
  templateUrl: './catalogo.component.html',
  styleUrl: './catalogo.component.css'
})

export class CatalogoComponent implements OnInit, OnDestroy {

  readonly portada = inject(CatalogoPortadaService);

  readonly authService = inject(AuthService);
readonly productosPorPagina = 12;
  private readonly productosService =
    inject(ProductosService);

  private readonly configuracionService =
    inject(ConfiguracionService);

  private readonly router = inject(Router);

  readonly productos = signal<Product[]>([]);

  readonly rate = this.portada.rate;

  readonly cargando = signal(true);
  readonly error = signal('');

  readonly busqueda = this.portada.busqueda;
readonly categoria = this.portada.categoria;
readonly marca = this.portada.marca;
  readonly orden = signal('recent');
  readonly soloStock = this.portada.soloStock;

  readonly pagina = this.portada.pagina;

readonly vista = this.portada.vistaCatalogo;

  readonly mostrarPortada = computed(() =>
    this.vista() === 'inicio' && !this.busqueda().trim() && !this.categoria() &&
    !this.marca() && !this.soloStock() && this.orden() === 'recent'
  );
readonly portadaRecientes = computed(() => {

  const utilizados = new Set(
    this.portadaDestacados().map(p => p.id)
  );

  return this.recientes().filter(
    p => !utilizados.has(p.id)
  );

});
readonly puedeVerPrecios = this.authService.puedeVerPrecios;

private cargaVersion = 0;

constructor() {

  effect(() => {

    if (!this.authService.ready()) return;

    const accesoPrivado = this.puedeVerPrecios();

    untracked(() => {

      void this.cargarCatalogo(accesoPrivado);

    });

  });

}
abrirVista(
  vista:
    'inicio' |
    'todos' |
    'destacados' |
    'ofertas' |
    'recientes'
): void {

  this.limpiarFiltros();

  this.vista.set(vista);

  if (vista !== 'inicio') {

    requestAnimationFrame(() =>

      document.getElementById('catalogo-productos')
        ?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        })

    );

  }

}

ngOnDestroy(): void {
  this.portada.reset();
  this.categoria.set('');
  this.marca.set('');
  this.vista.set('inicio');
}

readonly portadaDestacados = computed(() =>
  this.destacados()
);
// ==========================================
// CLASIFICACION ORIGINAL DE PRODUCTOS
// ==========================================

readonly recientes = computed<Product[]>(() =>
  this.productos()
    .filter(p => p.active && esProductoNuevo(p))
    .sort((a, b) => fechaCatalogo(b) - fechaCatalogo(a))
);

readonly destacados = computed<Product[]>(() =>
  this.productos()
    .filter(p => p.active && p.offer)
    .sort((a, b) => b.id - a.id)
);

readonly ofertas = computed<Product[]>(() =>
  this.productos()
    .filter(p => p.active && this.esOferta(p))
    .sort((a, b) => {

      const descuentoA =
        (1 - a.price / a.reference_price!) * 100;

      const descuentoB =
        (1 - b.price / b.reference_price!) * 100;

      return descuentoB - descuentoA;

    })
);
esOferta(p: Product): boolean {

  return this.puedeVerPrecios() &&
    !p.publico &&
    p.reference_price !== null &&
    p.reference_price > p.price;

}

// ==========================================
// TODOS LOS PRODUCTOS PUBLICADOS
// ==========================================

readonly todosActivos = computed(() =>

  this.productos()

    .filter(p => p.active)

    .sort((a, b) => b.id - a.id)

);
  private normalizarTexto(valor: unknown): string {

    return String(valor ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  }


  // ==========================================
  // CATEGORIAS
  // ==========================================

  readonly categorias = computed(() =>
    [...new Set(
      this.productos().map(p => p.category)
    )].sort()
  );


  // ==========================================
  // MARCAS
  // ==========================================

  readonly marcas = computed(() =>
    [...new Set(
      this.productos().map(p => p.brand)
    )].sort()
  );


readonly portadaOfertas = computed(() => {

  const utilizados = new Set([
    ...this.portadaDestacados().map(p => p.id),
    ...this.portadaRecientes().map(p => p.id)
  ]);

  return this.ofertas().filter(
    p => !utilizados.has(p.id)
  );

});
  // ==========================================
  // BUSCADOR INTELIGENTE Y FILTROS
  // ==========================================

  readonly filtrados = computed(() => {

    const palabras = this.normalizarTexto(
      this.busqueda()
    )
      .split(/\s+/)
      .filter(Boolean);

    const categoria = this.categoria();

    const marca = this.marca();

    const orden = this.orden();

    const stock =
  this.puedeVerPrecios() && this.soloStock();

    const rate = this.rate();

    const lista = this.productos().filter(p => {

      // CAMPOS DISPONIBLES PARA BUSCAR

      const contenido = this.normalizarTexto([

        p.id,
        p.name,
        p.part_number,
        p.brand,
        p.category

      ].join(' '));


      // TODAS LAS PALABRAS DEBEN COINCIDIR

      const coincideBusqueda = palabras.every(
        palabra => contenido.includes(palabra)
      );


      // FILTROS DEL CATALOGO

      const coincideCategoria =
        !categoria || p.category === categoria;

      const coincideMarca =
        !marca || p.brand === marca;

      const coincideStock =
        !stock || p.stock > 0;


return p.active &&

  (this.vista() !== 'destacados' || p.offer) &&

  (this.vista() !== 'ofertas' || this.esOferta(p)) &&

  (this.vista() !== 'recientes' || esProductoNuevo(p)) &&

  coincideBusqueda &&
  coincideCategoria &&
  coincideMarca &&
  coincideStock;

    });


    // ==========================================
    // ORDENAMIENTO DE PRODUCTOS
    // ==========================================

    switch (orden) {

      case 'price-asc':

        if (rate > 0) {

          lista.sort((a, b) =>
            convertirPrecio(a, 'USD', rate) -
            convertirPrecio(b, 'USD', rate)
          );

        }

        break;

      case 'price-desc':

        if (rate > 0) {

          lista.sort((a, b) =>
            convertirPrecio(b, 'USD', rate) -
            convertirPrecio(a, 'USD', rate)
          );

        }

        break;

      case 'name':

        lista.sort((a, b) =>
          a.name.localeCompare(b.name)
        );

        break;

      case 'stock':

        lista.sort((a, b) =>
          b.stock - a.stock
        );

        break;


      // ==========================================
      // DESTACADOS PRIMERO Y LUEGO MÁS RECIENTES
      // ==========================================

      default:

        lista.sort((a, b) => {

          const prioridad = this.vista() === 'recientes' ? 0 : Number(b.offer) - Number(a.offer);
if (this.vista() === 'recientes') {
  return fechaCatalogo(b) - fechaCatalogo(a);
}
          if (prioridad !== 0) {

            return prioridad;

          }

          return b.id - a.id;

        });

        break;

    }

    return lista;

  });


  // ==========================================
  // TOTAL DE PAGINAS
  // ==========================================

  readonly totalPaginas = computed(() =>
    Math.max(
      1,
      Math.ceil(
        this.filtrados().length /
        this.productosPorPagina
      )
    )
  );


  // ==========================================
  // PRODUCTOS PAGINADOS
  // ==========================================

  readonly paginados = computed(() => {

    const inicio =
      (this.pagina() - 1) *
      this.productosPorPagina;

    return this.filtrados().slice(
      inicio,
      inicio + this.productosPorPagina
    );

  });


  // ==========================================
  // INICIALIZACION
  // ==========================================

async ngOnInit(): Promise<void> {

  try {

    await this.authService.inicializar();

  } catch {

    await this.cargarCatalogo(false);

  }

}

  // ==========================================
  // CARGAR CATALOGO
  // ==========================================
async cargarCatalogo(
  accesoPrivado = this.puedeVerPrecios()
): Promise<void> {

  const version = ++this.cargaVersion;

  this.cargando.set(true);
  this.error.set('');
  this.productos.set([]);
  this.rate.set(0);

  try {

    let productos: Product[];

    if (accesoPrivado) {

      const resultado = await Promise.all([

        this.productosService.listarCatalogo(),

        this.configuracionService.obtenerTipoCambio()

      ]);

      if (
        version !== this.cargaVersion ||
        !this.puedeVerPrecios()
      ) return;

      productos = resultado[0];

      const rate = resultado[1];

      if (!Number.isFinite(rate) || rate <= 0) {

        throw new Error('Tipo de cambio inválido.');

      }

      this.rate.set(rate);

    } else {

      // LIMPIAR FILTROS EXCLUSIVOS DE DISTRIBUIDORES

      this.soloStock.set(false);

      if (
        ['price-asc', 'price-desc', 'stock']
          .includes(this.orden())
      ) {

        this.orden.set('recent');

      }

      if (this.vista() === 'ofertas') {
        this.vista.set('inicio');
      }

      productos =
        await this.productosService.listarCatalogoPublico();

    }

    if (version !== this.cargaVersion) return;

    this.productos.set(
      productos.filter(p => p.active)
    );

    this.portada.categoriasMenu.set(
      this.categorias().filter(Boolean)
    );

    this.portada.marcasMenu.set(
      this.marcas().filter(Boolean)
    );

    this.pagina.set(1);

  } catch (error) {

    if (version !== this.cargaVersion) return;

    this.error.set(
      (error as { message?: string })?.message ||
      'No se pudo cargar el catálogo.'
    );

  } finally {

    if (version === this.cargaVersion) {

      this.cargando.set(false);

    }

  }

}

  // ==========================================
  // SELECCIONAR CATEGORIA
  // ==========================================

  seleccionarCategoria(value: string): void {

    this.categoria.set(value);
    this.pagina.set(1);

  }


  // ==========================================
  // BUSCADOR
  // ==========================================

  buscar(value: string): void {

    this.busqueda.set(value);
    this.pagina.set(1);

  }


  // ==========================================
  // SELECCIONAR MARCA
  // ==========================================

  seleccionarMarca(value: string): void {

    this.marca.set(value);
    this.pagina.set(1);

  }


  // ==========================================
  // ORDENAR PRODUCTOS
  // ==========================================

  ordenar(value: string): void {

    this.orden.set(value);
    this.pagina.set(1);

  }


  // ==========================================
  // FILTRAR POR STOCK
  // ==========================================

  cambiarStock(value: boolean): void {

    this.soloStock.set(value);
    this.pagina.set(1);

  }


  // ==========================================
  // LIMPIAR FILTROS
  // ==========================================

  limpiarFiltros(): void {
    this.vista.set('inicio');

    this.busqueda.set('');
    this.categoria.set('');
    this.marca.set('');
    this.orden.set('recent');
    this.soloStock.set(false);
    this.pagina.set(1);

  }


  // ==========================================
  // CAMBIAR PAGINA
  // ==========================================

  cambiarPagina(value: number): void {

    if (
      value < 1 ||
      value > this.totalPaginas()
    ) {

      return;

    }

    this.pagina.set(value);

    document
      .getElementById('catalogo-productos')
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

  }

}
