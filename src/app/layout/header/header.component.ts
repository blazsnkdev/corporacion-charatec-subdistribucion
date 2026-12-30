import { ConfiguracionService } from '../../core/services/configuracion.service';
import {
  Component,
  inject,
  signal,
  computed,
  effect,
  HostListener,
  ElementRef,
  DestroyRef
} from '@angular/core';

import {
  Router,
  RouterLink,
  RouterLinkActive,
  NavigationEnd
} from '@angular/router';

import {
  takeUntilDestroyed
} from '@angular/core/rxjs-interop';

import { filter } from 'rxjs';
import { DecimalPipe } from '@angular/common';
import { CatalogoPortadaService } from '../../core/services/catalogo-portada.service';

import {
  AuthService
} from '../../core/services/auth.service';

import {
  PopupService
} from '../../core/services/popup.service';


interface NavChild {

  label: string;
  route: string;
  icon?: string;
  exact?: boolean;

}

interface NavItem {
  id: string;
  label: string;
  route?: string;
  icon?: string;
  exact?: boolean;
  children?: NavChild[];
  placeholder?: boolean;
  showArrow?: boolean;
}


@Component({
  selector: 'app-header',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    DecimalPipe
  ],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent {
  private readonly configuracionService = inject(ConfiguracionService);

  readonly tipoCambio = this.configuracionService.tipoCambio;
  readonly headerB2B = computed(() =>
    this.authService.ready() &&
    this.authService.autenticado() &&
    !this.authService.bloqueado() &&
    !this.authService.sinPerfil() &&
    this.authService.allowed()
  );
  readonly authService = inject(AuthService);
  readonly portada = inject(CatalogoPortadaService);
  readonly esPortada = computed(() => this.rutaActual().split(/[?#]/)[0] === '/catalogo');

  async irAResultados(event: Event): Promise<void> {

    event.preventDefault();



    if (!this.esPortada()) {
      this.cerrarMenu();
      await this.router.navigate(['/catalogo']);
      return;
    }

    document
      .getElementById('catalogo-productos')
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

  }


  private readonly router = inject(Router);

  private readonly popupService =
    inject(PopupService);

  private readonly elementRef =
    inject(ElementRef<HTMLElement>);

  private readonly destroyRef =
    inject(DestroyRef);


  readonly menuAbierto = signal(false);

  readonly submenuAbierto =
    signal<string | null>(null);

  readonly cerrandoSesion = signal(false);

  readonly mensajeError = signal('');

  readonly rutaActual = signal(this.router.url);

  constructor() {

    effect(() => {
      if (this.headerB2B()) {
        void this.configuracionService
          .obtenerTipoCambio()
          .catch(console.error);
      }
    });

    this.router.events
      .pipe(
        filter(evento => evento instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(evento => {
        this.rutaActual.set(evento.urlAfterRedirects);
        this.cerrarMenu();
      });

  }


  readonly rutaLogo = computed(() =>

    this.authService.rutaInicio()

  );

  abrirCatalogoDesdeMenu(
    categoria = '',
    marca = '',
    vista: 'todos' | 'ofertas' | 'recientes' | 'destacados' = 'todos'
  ): void {

    this.portada.busqueda.set('');
    this.portada.soloStock.set(false);

    this.portada.categoria.set(categoria);
    this.portada.marca.set(marca);
    this.portada.vistaCatalogo.set(vista);

    this.portada.pagina.set(1);

    this.cerrarMenu();

    requestAnimationFrame(() => {

      document
        .getElementById('catalogo-productos')
        ?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });

    });

  }
  // ==========================================
  // SUBTITULO SEGUN TIPO DE CUENTA
  // ==========================================

  readonly subtitulo = computed(() => {
    if (!this.authService.ready()) {
      return '';
    }
    if (this.authService.admin()) {

      return 'PORTAL DE ADMINISTRACIÓN';

    }

    if (this.authService.distributor()) {

      return 'PORTAL DE SUBDISTRIBUCIÓN';

    }

    if (this.authService.customer()) {

      return 'PORTAL DE CLIENTES';

    }

    return 'TECNOLOGÍA Y NEGOCIOS';

  });


  // ==========================================
  // NOMBRE VISIBLE DEL ROL
  // ==========================================

  readonly nombreRol = computed(() => {

    if (this.authService.distributor()) {

      return 'Cliente empresa';

    }

    return this.authService.rol();

  });


  // ==========================================
  // MENU DINAMICO SEGUN EL ROL
  // ==========================================

  readonly menuItems = computed<NavItem[]>(() => {
    const auth = this.authService;

    if (!auth.ready()) {
      return [];
    }
    // USUARIO SIN SESION

    if (!auth.autenticado()) {

      return [
        {
          id: 'catalogo',
          label: 'Catálogo',
          icon: 'package',
          children: [
            {
              label: 'Ver catálogo',
              route: '/catalogo',
              icon: 'grid'
            }
          ]
        },
        {
          id: 'manuales',
          label: 'Manuales',
          placeholder: true,
          showArrow: true
        },
        {
          id: 'servicio-tecnico',
          label: 'Servicio técnico',
          placeholder: true
        },
        {
          id: 'nosotros',
          label: 'Nosotros',
          placeholder: true,
          showArrow: true
        }
      ];

    }
    // CUENTAS BLOQUEADAS O SIN PERFIL
    if (auth.bloqueado() || auth.sinPerfil()) {
      return [];
    }

    // ADMINISTRADOR
    if (auth.admin()) {
      return [
        {
          id: 'catalogo',
          label: 'Catálogo',
          icon: 'package',
          children: [
            { label: 'Ver catálogo', route: '/catalogo', icon: 'grid' },
            { label: 'Productos y stock', route: '/admin/productos', icon: 'package' }
          ]
        },
        {
          id: 'usuarios',
          label: 'Usuarios',
          route: '/admin/usuarios',
          icon: 'users',
          exact: true
        },
        // SORTEOS

        {
          id: 'sorteos',
          label: 'Sorteos',
          route: '/admin/sorteos',
          icon: 'gift',
          exact: true
        },
        {
          id: 'configuracion',
          label: 'Configuración',
          icon: 'settings',
          children: [
            { label: 'Tipo de cambio', route: '/admin/tipo-cambio', icon: 'exchange' }
          ]
        }
      ];
    }
    // CLIENTE EMPRESA

    if (auth.distributor()) {

      if (auth.allowed()) {

        return [
          {
            id: 'catalogo',
            label: 'Catálogo',
            icon: 'package',
            children: [
              {
                label: 'Ver catálogo',
                route: '/catalogo',
                icon: 'grid'
              }
            ]
          },
          {
            id: 'manuales',
            label: 'Manuales',
            placeholder: true,
            showArrow: true
          },
          {
            id: 'servicio-tecnico',
            label: 'Servicio técnico',
            placeholder: true
          },
          {
            id: 'nosotros',
            label: 'Nosotros',
            placeholder: true,
            showArrow: true
          }
        ];

      }

      if (auth.pendiente()) {

        return [
          {
            id: 'estado-cuenta',
            label: 'Estado de mi cuenta',
            route: '/pendiente',
            icon: 'user'
          }
        ];

      }

    }

    // Los clientes particulares ya no tienen opciones de sorteos.
    return [];
  });



  // ==========================================
  // VERIFICAR SI UNA RUTA ESTA ACTIVA
  // ==========================================

  esRutaActiva(
    ruta: string,
    exacta = false
  ): boolean {

    const actual = this.rutaActual()

      .split('?')[0]

      .split('#')[0];

    if (exacta) {

      return actual === ruta;

    }

    return actual === ruta ||

      actual.startsWith(ruta + '/');

  }


  // ==========================================
  // VERIFICAR MENU PRINCIPAL ACTIVO
  // ==========================================

  esMenuActivo(item: NavItem): boolean {

    if (item.children?.length) {

      return item.children.some(hijo =>

        this.esRutaActiva(
          hijo.route,
          hijo.exact
        )

      );

    }

    return item.route

      ? this.esRutaActiva(
        item.route,
        item.exact
      )

      : false;

  }


  // ==========================================
  // ABRIR / CERRAR SUBMENU
  // ==========================================

  alternarSubmenu(id: string): void {

    this.submenuAbierto.update(actual =>

      actual === id ? null : id

    );

  }


  cerrarSubmenu(): void {

    this.submenuAbierto.set(null);

  }


  // ==========================================
  // VERIFICAR SI EL SUBMENU ESTA ABIERTO
  // ==========================================

  esSubmenuAbierto(id: string): boolean {

    return this.submenuAbierto() === id;

  }


  // ==========================================
  // MENU RESPONSIVE
  // ==========================================

  alternarMenu(): void {

    this.menuAbierto.update(
      valor => !valor
    );

    if (!this.menuAbierto()) {

      this.cerrarSubmenu();

    }

  }


  cerrarMenu(): void {

    this.menuAbierto.set(false);

    this.cerrarSubmenu();

  }


  // ==========================================
  // CERRAR AL HACER CLIC FUERA DEL HEADER
  // ==========================================

  @HostListener('document:click', ['$event'])
  detectarClickExterior(evento: MouseEvent): void {

    const elemento = evento.target;

    if (
      elemento instanceof Node &&
      !this.elementRef.nativeElement.contains(elemento)
    ) {

      this.cerrarMenu();

    }

  }


  // ==========================================
  // CERRAR CON TECLA ESCAPE
  // ==========================================

  @HostListener('document:keydown.escape')
  cerrarMenuEscape(): void {

    if (this.submenuAbierto()) {

      this.cerrarSubmenu();

      return;

    }

    this.cerrarMenu();

  }


  // ==========================================
  // CERRAR MENU AL CAMBIAR RESOLUCION
  // ==========================================

  @HostListener('window:resize')
  verificarResolucion(): void {

    if (window.innerWidth > 850) {

      this.cerrarMenu();

    }

  }


  // ==========================================
  // CERRAR SESION
  // ==========================================
  readonly headerPublico = computed(() =>
    this.authService.ready() &&
    (
      !this.authService.autenticado() ||
      this.headerB2B()
    )
  );
  async cerrarSesion(): Promise<void> {

    if (this.cerrandoSesion()) {

      return;

    }

    this.cerrandoSesion.set(true);

    this.mensajeError.set('');

    this.cerrarMenu();

    try {

      const confirmar =

        await this.popupService.confirm(

          '¿Cerrar sesión?',

          '¿Estás seguro de que deseas cerrar tu sesión en Corporación Charatec?',

          'Cerrar sesión'

        );

      if (!confirmar) {

        return;

      }

      await this.authService.logout();

      this.cerrarMenu();

      await this.router.navigate(
        ['/catalogo'],
        {
          replaceUrl: true
        }
      );

    } catch (error) {

      const mensaje =

        'No se pudo cerrar la sesión correctamente. Inténtalo nuevamente.';

      this.mensajeError.set(mensaje);

      await this.popupService.error(

        'Error al cerrar sesión',

        mensaje

      );

    } finally {

      this.cerrandoSesion.set(false);

    }

  }

}
