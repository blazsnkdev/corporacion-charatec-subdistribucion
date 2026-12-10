import {
  Component,
  OnInit,
  inject,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  UsuariosService
} from '../../../core/services/usuarios.service';

import {
  AuthService
} from '../../../core/services/auth.service';

import {
  PopupService
} from '../../../core/services/popup.service';

import {
  Usuario,
  UsuarioStatus,
  CrearUsuarioInput,
  CredencialesUsuario
} from '../../../core/models/usuario.model';

type FiltroEstado = 'all' | UsuarioStatus;

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.css'
})
export class UsuariosComponent implements OnInit {

  private readonly servicio =
    inject(UsuariosService);

  private readonly auth =
    inject(AuthService);

  private readonly popup =
    inject(PopupService);


  // ==========================================
  // ESTADOS
  // ==========================================

  readonly usuarios = signal<Usuario[]>([]);

  readonly cargando = signal(false);

  readonly procesando = signal(false);

  readonly mensajeError = signal('');

  readonly busqueda = signal('');

  readonly filtro = signal<FiltroEstado>('all');

  readonly mostrarFormulario = signal(false);

  readonly usuarioEditar = signal<Usuario | null>(null);

  readonly credenciales =
    signal<CredencialesUsuario | null>(null);

  readonly mostrarPassword = signal(false);

  formulario: CrearUsuarioInput =
    this.formularioVacio();

  readonly pagina = signal(1);

  readonly tamanioPagina = signal(10);

  readonly opcionesPagina = [10, 20, 50];


  // ==========================================
  // ESTADISTICAS
  // ==========================================

  readonly total = computed(() =>
    this.usuarios().length
  );

  readonly activos = computed(() =>
    this.usuarios().filter(
      u => u.status === 'approved'
    ).length
  );

  readonly pendientes = computed(() =>
    this.usuarios().filter(
      u => u.status === 'pending'
    ).length
  );

  readonly bloqueados = computed(() =>
    this.usuarios().filter(
      u => u.status === 'blocked'
    ).length
  );


  // ==========================================
  // BUSCADOR Y FILTROS
  // ==========================================

  readonly filtrados = computed(() => {

    const texto =
      this.normalizar(this.busqueda());

    const estado = this.filtro();

    return this.usuarios().filter(u => {

      const informacion = this.normalizar(
        `${u.ruc} ${u.company} ${u.email} ${u.phone ?? ''}`
      );

      return (
        (!texto || informacion.includes(texto)) &&
        (estado === 'all' || u.status === estado)
      );

    });

  });


  readonly totalPaginas = computed(() =>

    Math.max(
      1,
      Math.ceil(
        this.filtrados().length /
        this.tamanioPagina()
      )
    )

  );


  readonly paginados = computed(() => {

    const inicio =
      (this.pagina() - 1) *
      this.tamanioPagina();

    return this.filtrados().slice(
      inicio,
      inicio + this.tamanioPagina()
    );

  });


  readonly primerRegistro = computed(() =>

    this.filtrados().length
      ? (this.pagina() - 1) *
        this.tamanioPagina() + 1
      : 0

  );


  readonly ultimoRegistro = computed(() =>

    Math.min(
      this.pagina() * this.tamanioPagina(),
      this.filtrados().length
    )

  );


  ngOnInit(): void {

    void this.cargarUsuarios();

  }


  // ==========================================
  // CARGAR USUARIOS
  // ==========================================

  async cargarUsuarios(): Promise<void> {

    if (
      this.cargando() ||
      this.procesando()
    ) return;

    this.cargando.set(true);
    this.mensajeError.set('');

    try {

      await this.auth.inicializar();

      if (!this.auth.puedeAdministrar()) {

        throw new Error(
          'No tienes permisos de administrador.'
        );

      }

      const data = await this.servicio.listar();

      this.usuarios.set(data);

      this.pagina.set(1);

    } catch (error) {

      this.usuarios.set([]);

      this.mensajeError.set(
        this.obtenerError(error)
      );

    } finally {

      this.cargando.set(false);

    }

  }


  // ==========================================
  // FORMULARIO
  // ==========================================

  private formularioVacio(): CrearUsuarioInput {

    return {
      ruc: '',
      company: '',
      email: '',
      phone: null
    };

  }


  nuevoUsuario(): void {

    if (
      this.procesando() ||
      this.cargando() ||
      this.credenciales()
    ) return;

    this.usuarioEditar.set(null);

    this.formulario = this.formularioVacio();

    this.mensajeError.set('');

    this.mostrarFormulario.set(true);

  }


  editarUsuario(usuario: Usuario): void {

    if (
      this.procesando() ||
      this.cargando() ||
      this.credenciales()
    ) return;

    this.usuarioEditar.set(usuario);

    this.formulario = {

      ruc: usuario.ruc,

      company: usuario.company,

      email: usuario.email,

      phone: usuario.phone

    };

    this.mensajeError.set('');

    this.mostrarFormulario.set(true);

  }


  cerrarFormulario(): void {

    if (this.procesando()) return;

    this.mostrarFormulario.set(false);

    this.usuarioEditar.set(null);

    this.formulario = this.formularioVacio();

  }


  // ==========================================
  // VALIDACIONES
  // ==========================================

  private validarFormulario(): string {

    const f = this.formulario;

    if (!/^\d{11}$/.test(f.ruc.trim())) {

      return 'Ingresa un RUC de 11 dígitos.';

    }

    if (
      f.company.trim().length < 2 ||
      f.company.trim().length > 150
    ) {

      return 'Ingresa una razón social válida.';

    }

    if (
      !this.usuarioEditar() &&
      (
        f.email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
          .test(f.email.trim())
      )
    ) {

      return 'Ingresa un correo electrónico válido.';

    }

    if (
      f.phone?.trim() &&
      !/^9\d{8}$/.test(f.phone.trim())
    ) {

      return 'Ingresa un celular válido de 9 dígitos.';

    }

    return '';

  }


  // ==========================================
  // GUARDAR USUARIO
  // ==========================================

  async guardarUsuario(): Promise<void> {

    if (// da
      this.procesando() ||
      !this.mostrarFormulario()
    ) return;

    const error = this.validarFormulario();

    if (error) {

      await this.popup.error(
        'Revisa los datos',
        error
      );

      return;

    }

    this.procesando.set(true);

    this.mensajeError.set('');

    try {

      const editar = this.usuarioEditar();

      if (editar) {

        await this.servicio.editar(
          editar.id,
          {
            ruc: this.formulario.ruc,
            company: this.formulario.company,
            phone: this.formulario.phone
          }
        );

        this.usuarios.update(lista =>
          lista.map(u =>
            u.id === editar.id
              ? {
                  ...u,
                  ruc: this.formulario.ruc.trim(),
                  company: this.formulario.company.trim(),
                  phone: this.formulario.phone?.trim() || null
                }
              : u
          )
        );

      } else {

        const resultado =
          await this.servicio.crear(
            this.formulario
          );

        this.usuarios.update(lista => [
          resultado.usuario,
          ...lista
        ]);

        this.pagina.set(1);

        this.busqueda.set('');

        this.filtro.set('all');

        this.mostrarPassword.set(false);

        this.credenciales.set({
          email: resultado.usuario.email,
          password: resultado.password
        });

      }

      this.mostrarFormulario.set(false);

      this.usuarioEditar.set(null);

      this.formulario = this.formularioVacio();

      this.ajustarPagina();

    } catch (error) {

      await this.popup.error(
        'No se pudo guardar el usuario',
        this.obtenerError(error)
      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // BLOQUEAR O ACTIVAR
  // ==========================================

  async cambiarEstado(usuario: Usuario): Promise<void> {

    if (
      this.procesando() ||
      this.cargando()
    ) return;

    const bloquear =
      usuario.status === 'approved';

    this.procesando.set(true);

    try {

      const confirmar =
        await this.popup.confirm(

          bloquear
            ? '¿Bloquear usuario?'
            : '¿Activar usuario?',

          bloquear
            ? `${usuario.company} perderá el acceso al catálogo B2B.`
            : `${usuario.company} podrá acceder al catálogo B2B.`,

          bloquear
            ? 'Bloquear'
            : 'Activar'

        );

      if (!confirmar) return;

      if (bloquear) {// si bloquear es tru , cambia elestado en el id del servicio a la bd de supabasae

        await this.servicio.bloquear(usuario.id);

      } else {

        await this.servicio.activar(usuario.id);

      }

      const status: UsuarioStatus =
        bloquear ? 'blocked' : 'approved'// si es true bloquea ;

      this.usuarios.update(lista =>

        lista.map(u =>
          u.id === usuario.id
            ? { ...u, status }
            : u
        )

      );

      this.ajustarPagina();

      await this.popup.success(
        'Estado actualizado',
        bloquear
          ? 'Usuario bloqueado correctamente.'
          : 'Usuario activado correctamente.'
      );

    } catch (error) {

      await this.popup.error(
        'Error al actualizar',
        this.obtenerError(error)
      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // REGENERAR CONTRASEÑA
  // ==========================================

  async regenerarPassword(
    usuario: Usuario
  ): Promise<void> {

    if (
      this.procesando() ||
      this.cargando() ||
      this.credenciales()
    ) return;

    this.procesando.set(true);

    try {

      const confirmar =
        await this.popup.confirm(

          '¿Generar nueva contraseña?',

          `La contraseña anterior de ${usuario.company} dejará de ser válida para nuevos inicios de sesión.`,

          'Generar contraseña'

        );

      if (!confirmar) return;

      const resultado =
        await this.servicio.regenerarPassword(
          usuario.id
        );

      this.mostrarPassword.set(false);

      this.credenciales.set(resultado);

    } catch (error) {

      await this.popup.error(
        'No se pudo generar la contraseña',
        this.obtenerError(error)
      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // COPIAR CREDENCIALES
  // ==========================================

  async copiarCredenciales(): Promise<void> {

    const datos = this.credenciales();

    if (!datos) return;

    const texto =

      'CORPORACIÓN CHARATEC B2B\n\n' +

      'Tus credenciales de acceso:\n\n' +

      `Correo: ${datos.email}\n` +

      `Contraseña: ${datos.password}\n\n` +

      `Portal: ${window.location.origin}\n\n` +

      'Guarda estos datos de forma segura.';

    try {

      await navigator.clipboard.writeText(texto);

      await this.popup.success(
        'Credenciales copiadas',
        'Puedes compartirlas con el titular de la cuenta.'
      );

    } catch {

      await this.popup.error(
        'No se pudo copiar',
        'Puedes seleccionar y copiar los datos manualmente.'
      );

    }

  }


  cerrarCredenciales(): void {

    this.credenciales.set(null);

    this.mostrarPassword.set(false);

  }


  // ==========================================
  // FILTROS Y PAGINACION
  // ==========================================

  cambiarBusqueda(valor: string): void {

    this.busqueda.set(valor);

    this.pagina.set(1);

  }


  cambiarFiltro(valor: FiltroEstado): void {

    this.filtro.set(valor);

    this.pagina.set(1);

  }


  limpiarFiltros(): void {

    this.busqueda.set('');

    this.filtro.set('all');

    this.pagina.set(1);

  }


  cambiarTamanioPagina(valor: number): void {

    const cantidad = Number(valor);

    if (!this.opcionesPagina.includes(cantidad)) {
      return;
    }

    this.tamanioPagina.set(cantidad);

    this.pagina.set(1);

  }


  paginaAnterior(): void {

    if (this.pagina() > 1) {

      this.pagina.update(p => p - 1);

    }

  }


  paginaSiguiente(): void {

    if (this.pagina() < this.totalPaginas()) {

      this.pagina.update(p => p + 1);

    }

  }


  private ajustarPagina(): void {

    if (this.pagina() > this.totalPaginas()) {

      this.pagina.set(this.totalPaginas());

    }

  }


  // ==========================================
  // UTILIDADES
  // ==========================================

  nombreEstado(status: UsuarioStatus): string {

    switch (status) {

      case 'approved':
        return 'Activo';

      case 'blocked':
        return 'Bloqueado';

      default:
        return 'Pendiente';

    }

  }


  iniciales(usuario: Usuario): string {

    return usuario.company
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p.charAt(0))
      .join('')
      .toUpperCase() || 'U';

  }


  private normalizar(texto: string): string {

    return texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  }


  private obtenerError(error: unknown): string {

    return (
      error as { message?: string }
    )?.message || 'No se pudo completar la operación.';

  }

}