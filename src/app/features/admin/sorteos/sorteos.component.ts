import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  ElementRef,
  ViewChild,
  inject,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import * as XLSX from 'xlsx';
import confetti from 'canvas-confetti';

import {
  Sorteo,
  ClienteRuleta,
  ParticipanteExcel
} from '../../../core/models/sorteo.model';

import {
  SorteosService
} from '../../../core/services/sorteos.service';

import {
  PopupService
} from '../../../core/services/popup.service';


@Component({
  selector: 'app-sorteos',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './sorteos.component.html',
  styleUrl: './sorteos.component.css'
})
export class SorteosComponent
  implements OnInit, AfterViewInit, OnDestroy {

  private readonly sorteosService =
    inject(SorteosService);

  private readonly popupService =
    inject(PopupService);


  @ViewChild('ruletaCanvas')
  canvas!: ElementRef<HTMLCanvasElement>;

  @ViewChild('panelRuleta')
  panelRuleta!: ElementRef<HTMLElement>;


  // ==========================================
  // ESTADOS GENERALES
  // ==========================================

  readonly sorteos = signal<Sorteo[]>([]);

  readonly sorteoActual = signal<Sorteo | null>(null);

  readonly participantes = signal<ClienteRuleta[]>([]);

  readonly nombreSorteo = signal('');

  readonly duracionSegundos = signal(20);

  readonly cargando = signal(false);

  readonly procesando = signal(false);

  readonly girando = signal(false);

  readonly mostrarNuevoSorteo = signal(false);

  readonly mostrarGanador = signal(false);

  readonly ganador = signal<ClienteRuleta | null>(null);

  readonly tiempoRestante = signal(0);

  readonly mensajeError = signal('');

  readonly totalParticipantes = computed(
    () => this.participantes().length
  );

  readonly ocupado = computed(() =>
    this.cargando() ||
    this.procesando() ||
    this.girando()
  );

  readonly puedeGirar = computed(() =>
    this.sorteoActual() !== null &&
    this.totalParticipantes() > 0 &&
    !this.ocupado() &&
    !this.mostrarGanador()
  );


  // ==========================================
  // CONFIGURACION DE RULETA
  // ==========================================

  private rotacion = 0;

  private animationId = 0;

  private destruido = false;

  private readonly vueltaCompleta = Math.PI * 2;


  // ==========================================
  // 40 COLORES PASTEL
  // ==========================================

  readonly colores = [

    '#F8C8DC',
    '#B9DDF7',
    '#BCE8CE',
    '#FFE7A3',
    '#D6C4F3',

    '#FFCEAE',
    '#B7E8E8',
    '#F4B9DA',
    '#DDEBB3',
    '#C5CBF9',

    '#F8D9A8',
    '#C2E1D4',
    '#F4C4BE',
    '#C5D7F2',
    '#DFD4FA',

    '#D1EDB9',
    '#FFBFC5',
    '#BEE3F8',
    '#FFF0B3',
    '#E7C6FF',

    '#B8E0D2',
    '#FFD6A5',
    '#FDCAE1',
    '#CDEAC0',
    '#C7CEEA',

    '#FFDAC1',
    '#AEE1E1',
    '#E2F0CB',
    '#F6C6EA',
    '#D4E4FF',

    '#FAE1DD',
    '#D8F3DC',
    '#FDE2A7',
    '#DECDF5',
    '#BDE0FE',

    '#FFC8A2',
    '#C8E7FF',
    '#F1C0E8',
    '#E4E9B2',
    '#D0F0E8'

  ];


  // ==========================================
  // INICIALIZACION
  // ==========================================

  ngOnInit(): void {

    void this.cargarSorteos();

  }


  ngAfterViewInit(): void {

    this.dibujarRuleta();

  }


  ngOnDestroy(): void {

    this.destruido = true;

    cancelAnimationFrame(this.animationId);

  }


  // ==========================================
  // CARGAR SORTEOS
  // ==========================================

  async cargarSorteos(): Promise<void> {

    this.cargando.set(true);

    this.mensajeError.set('');

    try {

      const registros =
        await this.sorteosService.listarSorteos();

      this.sorteos.set(registros);

      if (registros.length > 0) {

        await this.cargarSeleccion(registros[0]);

      } else {

        this.sorteoActual.set(null);

        this.participantes.set([]);

        this.dibujarRuleta();

      }

    } catch (error) {

      this.mensajeError.set(
        this.obtenerError(error)
      );

    } finally {

      this.cargando.set(false);

    }

  }


  // ==========================================
  // SELECCIONAR SORTEO
  // ==========================================

  async seleccionarSorteo(
    id: number | string
  ): Promise<void> {

    if (this.ocupado()) return;

    const sorteo = this.sorteos().find(
      item => item.id === Number(id)
    );

    if (!sorteo) return;

    this.cargando.set(true);

    try {

      await this.cargarSeleccion(sorteo);

    } catch (error) {

      this.mensajeError.set(
        this.obtenerError(error)
      );

    } finally {

      this.cargando.set(false);

    }

  }


  private async cargarSeleccion(
    sorteo: Sorteo
  ): Promise<void> {

    const clientes =
      await this.sorteosService.listarParticipantes(
        sorteo.id
      );

    this.sorteoActual.set(sorteo);

    this.duracionSegundos.set(
      sorteo.duracion_segundos
    );

    this.participantes.set(clientes);

    this.ganador.set(null);

    this.mostrarGanador.set(false);

    this.tiempoRestante.set(0);

    this.mensajeError.set('');

    this.rotacion = 0;

    this.dibujarRuleta();

  }


  // ==========================================
  // CREAR NUEVO SORTEO
  // ==========================================

  abrirNuevoSorteo(): void {

    if (this.ocupado()) return;

    this.nombreSorteo.set('');

    this.mostrarNuevoSorteo.set(true);

  }


  cerrarNuevoSorteo(): void {

    if (this.procesando()) return;

    this.mostrarNuevoSorteo.set(false);

  }


  async crearSorteo(): Promise<void> {

    if (this.ocupado()) return;

    const nombre = this.nombreSorteo().trim();

    if (!nombre) {

      await this.popupService.error(
        'Nombre requerido',
        'Ingrese el nombre del sorteo.'
      );

      return;

    }

    this.procesando.set(true);

    try {

      const sorteo =
        await this.sorteosService.crearSorteo({
          nombre
        });

      this.sorteos.update(
        lista => [sorteo, ...lista]
      );

      await this.cargarSeleccion(sorteo);

      this.mostrarNuevoSorteo.set(false);

      await this.popupService.success(
        'Sorteo creado',
        'El sorteo fue creado correctamente.'
      );

    } catch (error) {

      await this.popupService.error(
        'Error al crear sorteo',
        this.obtenerError(error)
      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // GUARDAR DURACION EN SEGUNDOS
  // ==========================================

  async guardarDuracion(): Promise<void> {

    if (this.ocupado()) return;

    const sorteo = this.sorteoActual();

    const segundos = Number(
      this.duracionSegundos()
    );

    if (!sorteo) return;

    if (
      !Number.isInteger(segundos) ||
      segundos < 1 ||
      segundos > 3600
    ) {

      await this.popupService.error(
        'Duración incorrecta',
        'Ingrese entre 1 y 3600 segundos.'
      );

      return;

    }

    this.procesando.set(true);

    try {

      await this.sorteosService.actualizarDuracion(
        sorteo.id,
        segundos
      );

      const actualizado = {
        ...sorteo,
        duracion_segundos: segundos
      };

      this.sorteoActual.set(actualizado);

      this.sorteos.update(lista =>
        lista.map(item =>
          item.id === sorteo.id
            ? actualizado
            : item
        )
      );

    } catch (error) {

      await this.popupService.error(
        'Error al guardar duración',
        this.obtenerError(error)
      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // IMPORTAR EXCEL
  // ==========================================

  async importarExcel(
    evento: Event
  ): Promise<void> {

    const input =
      evento.target as HTMLInputElement;

    const archivo = input.files?.[0];

    const sorteo = this.sorteoActual();

    input.value = '';

    if (!archivo || !sorteo || this.ocupado()) {
      return;
    }

    this.procesando.set(true);

    try {

      const buffer = await archivo.arrayBuffer();

      const libro = XLSX.read(buffer, {
        type: 'array'
      });

      const hoja =
        libro.Sheets[libro.SheetNames[0]];

      if (!hoja) {
        throw new Error('El Excel no contiene hojas.');
      }

      const filas =
        XLSX.utils.sheet_to_json<unknown[]>(
          hoja,
          {
            header: 1,
            defval: '',
            raw: false,
            blankrows: false
          }
        );

      if (filas.length <= 1) {

        throw new Error(
          'El archivo no contiene participantes.'
        );

      }

      if (
        this.normalizar(
          String(filas[0][9] ?? '')
        ) !== 'ESTADO'
      ) {

        throw new Error(
          'Formato incorrecto. La columna J debe ser ESTADO.'
        );

      }

      const nombres =
        this.validarParticipantes(filas);

      if (!nombres.length) {

        throw new Error(
          'No existen participantes aprobados y válidos.'
        );

      }

      const confirmar =
        await this.popupService.confirm(

          'Importar participantes',

          `Se importarán ${nombres.length} participantes. ` +
          'Esta operación reemplazará la lista anterior ' +
          'del sorteo seleccionado.',

          'Importar'

        );

      if (!confirmar) return;

      await this.sorteosService.importarParticipantes(
        sorteo.id,
        nombres
      );

      await this.cargarSeleccion(sorteo);

      await this.popupService.success(

        'Importación completada',

        `Se cargaron ${nombres.length} participantes correctamente.`

      );

    } catch (error) {

      await this.popupService.error(

        'Error de importación',

        this.obtenerError(error)

      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // VALIDAR PARTICIPANTES DEL EXCEL
  // ==========================================

  private validarParticipantes(
    filas: unknown[][]
  ): string[] {

    const candidatos: ParticipanteExcel[] = [];

    for (let i = 1; i < filas.length; i++) {

      const fila = filas[i];

      const estado = this.normalizar(
        String(fila[9] ?? '')
      );

      if (estado !== 'APROBADO') continue;

      const nombres = String(fila[1] ?? '')
        .trim();

      const apellidos = String(fila[2] ?? '')
        .trim();

      const tipo = this.normalizar(
        String(fila[3] ?? '')
      );

      const documento = String(fila[4] ?? '')
        .toUpperCase()
        .replace(/[\s.-]/g, '');

      const boleta =
        this.normalizarComprobante(
          String(fila[7] ?? '')
        );

      const comprobante =
        this.normalizarComprobante(
          String(fila[8] ?? '')
        );

      if (
        !nombres ||
        !apellidos ||
        !documento ||
        !tipo
      ) continue;

      if (!boleta && !comprobante) continue;

      candidatos.push({

        nombre_completo:
          `${nombres} ${apellidos}`
            .replace(/\s+/g, ' ')
            .trim()
            .toUpperCase(),

        documento: `${tipo}:${documento}`,

        boleta,

        comprobante,

        estado

      });

    }


    // DETECTAR COMPROBANTES COMPARTIDOS
    // ENTRE DOCUMENTOS DIFERENTES

    const propietarios =
      new Map<string, Set<string>>();

    for (const candidato of candidatos) {

      const referencias = [

        candidato.boleta,

        candidato.comprobante

      ].filter(Boolean);

      for (const referencia of referencias) {

        if (!propietarios.has(referencia)) {

          propietarios.set(
            referencia,
            new Set<string>()
          );

        }

        propietarios
          .get(referencia)!
          .add(candidato.documento);

      }

    }


    // EXCLUIR COMPROBANTES EN CONFLICTO

    const documentosConflictivos =
      new Set<string>();

    for (const documentos of propietarios.values()) {

      if (documentos.size > 1) {

        for (const documento of documentos) {

          documentosConflictivos.add(documento);

        }

      }

    }


    // UNA PARTICIPACION POR DOCUMENTO

    const documentosUsados =
      new Set<string>();

    const participantes: string[] = [];

    for (const candidato of candidatos) {

      if (
        documentosConflictivos.has(
          candidato.documento
        )
      ) continue;

      if (
        documentosUsados.has(
          candidato.documento
        )
      ) continue;

      documentosUsados.add(
        candidato.documento
      );

      participantes.push(
        candidato.nombre_completo
      );

    }

    return participantes;

  }


  // ==========================================
  // NORMALIZACION
  // ==========================================

  private normalizar(valor: string): string {

    return valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase();

  }


  private normalizarComprobante(
    valor: string
  ): string {

    const texto = valor.trim();

    if (!texto) return '';

    const coincidencia = texto.match(
      /(?:\/d\/|[?&]id=)([a-zA-Z0-9_-]+)/
    );

    if (coincidencia) {

      return `DRIVE:${coincidencia[1]}`;

    }

    if (/^https?:\/\//i.test(texto)) {

      return texto;

    }

    return this.normalizar(texto)
      .replace(/\s+/g, '');

  }


  // ==========================================
  // DIBUJAR RULETA
  // ==========================================

  private dibujarRuleta(): void {

    if (!this.canvas?.nativeElement) return;

    const canvas = this.canvas.nativeElement;

    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    const ancho = canvas.width;

    const alto = canvas.height;

    const centroX = ancho / 2;

    const centroY = alto / 2;

    const radio = Math.min(ancho, alto) / 2 - 10;

    const lista = this.participantes();

    const cantidad = lista.length;

    ctx.clearRect(0, 0, ancho, alto);


    // RULETA SIN PARTICIPANTES

    if (!cantidad) {

      ctx.beginPath();

      ctx.arc(
        centroX,
        centroY,
        radio,
        0,
        this.vueltaCompleta
      );

      ctx.fillStyle = '#E8ECF2';

      ctx.fill();

      ctx.strokeStyle = '#CDD5E0';

      ctx.lineWidth = 5;

      ctx.stroke();

      return;

    }


    // SEGMENTOS DE IGUAL TAMANO

    const angulo =
      this.vueltaCompleta / cantidad;

    ctx.save();

    ctx.translate(centroX, centroY);

    ctx.rotate(this.rotacion);

    for (let i = 0; i < cantidad; i++) {

      const inicio = i * angulo;

      const final = inicio + angulo;

      ctx.beginPath();

      ctx.moveTo(0, 0);

      ctx.arc(
        0,
        0,
        radio,
        inicio,
        final
      );

      ctx.closePath();

      ctx.fillStyle =
        this.colores[i % this.colores.length];

      ctx.fill();

      if (cantidad <= 180) {

        ctx.strokeStyle = '#FFFFFF';

        ctx.lineWidth = 1.5;

        ctx.stroke();

      }


      // NOMBRE ABREVIADO EN EL SEGMENTO

      if (cantidad <= 180) {

        const texto =
          this.abreviarNombre(
            lista[i].nombre_completo
          );

        const fuente = Math.min(
          22,
          Math.max(
            8,
            Math.floor(
              radio * 0.9 * angulo * 0.65
            )
          )
        );

        ctx.save();

        ctx.rotate(inicio + angulo / 2);

        ctx.font = `600 ${fuente}px Arial`;

        ctx.fillStyle = '#263244';

        ctx.textAlign = 'right';

        ctx.textBaseline = 'middle';

        ctx.fillText(
          texto,
          radio - 18,
          0,
          radio * 0.65
        );

        ctx.restore();

      }

    }

    ctx.restore();


    // BORDE EXTERIOR

    ctx.beginPath();

    ctx.arc(
      centroX,
      centroY,
      radio,
      0,
      this.vueltaCompleta
    );

    ctx.strokeStyle = '#CBD5E1';

    ctx.lineWidth = 5;

    ctx.stroke();

  }


  // ==========================================
  // ABREVIAR NOMBRE VISUALMENTE
  // ==========================================

  private abreviarNombre(
    nombre: string
  ): string {

    const partes = nombre
      .trim()
      .split(/\s+/);

    if (partes.length === 1) {

      return partes[0];

    }

    return `${partes[0]} ${partes[1][0]}.`;

  }


  // ==========================================
  // SELECCION ALEATORIA SIN SESGO
  // ==========================================

  private numeroAleatorio(
    cantidad: number
  ): number {

    const maximo = 4294967296;

    if (
      !Number.isInteger(cantidad) ||
      cantidad < 1 ||
      cantidad > maximo
    ) {

      throw new Error(
        'Cantidad de participantes inválida.'
      );

    }

    const limite =
      maximo - (maximo % cantidad);

    const valores = new Uint32Array(1);

    do {

      crypto.getRandomValues(valores);

    } while (valores[0] >= limite);

    return valores[0] % cantidad;

  }


  // ==========================================
  // GIRAR RULETA
  // ==========================================

  girarRuleta(): void {

    if (!this.puedeGirar()) return;

    const lista = [...this.participantes()];

    const cantidad = lista.length;

    const segundos = Number(
      this.duracionSegundos()
    );

    if (
      !Number.isInteger(segundos) ||
      segundos < 1 ||
      segundos > 3600
    ) {

      void this.popupService.error(
        'Duración incorrecta',
        'Ingrese entre 1 y 3600 segundos.'
      );

      return;

    }

    this.girando.set(true);

    this.ganador.set(null);

    this.mostrarGanador.set(false);

    this.tiempoRestante.set(segundos);


    // SELECCION IMPARCIAL DEL GANADOR

    const indiceGanador =
      this.numeroAleatorio(cantidad);

    const participanteGanador =
      lista[indiceGanador];


    // CALCULAR POSICION EXACTA

    const angulo =
      this.vueltaCompleta / cantidad;

    const centroSegmento =
      indiceGanador * angulo + angulo / 2;

    const posicionFlecha = -Math.PI / 2;

    const rotacionObjetivo =
      posicionFlecha - centroSegmento;

    const inicio = this.rotacion;

    const diferencia =
      (
        (
          rotacionObjetivo -
          inicio
        ) % this.vueltaCompleta +
        this.vueltaCompleta
      ) % this.vueltaCompleta;

    const vueltas = Math.max(
      3,
      Math.ceil(segundos * 1.2)
    );

    const desplazamiento =
      vueltas * this.vueltaCompleta +
      diferencia;

    const duracion = segundos * 1000;

    const tiempoInicio = performance.now();


    // ANIMACION PROGRESIVA

    const animar = (tiempo: number) => {

      if (this.destruido) return;

      const transcurrido =
        tiempo - tiempoInicio;

      const progreso = Math.min(
        transcurrido / duracion,
        1
      );

      const suavizado =
        progreso * progreso *
        (3 - 2 * progreso);

      this.rotacion =
        inicio +
        desplazamiento * suavizado;

      this.tiempoRestante.set(

        Math.max(
          0,
          Math.ceil(
            (duracion - transcurrido) / 1000
          )
        )

      );

      this.dibujarRuleta();

      if (progreso < 1) {

        this.animationId =
          requestAnimationFrame(animar);

      } else {

        this.rotacion =
          (
            this.rotacion % this.vueltaCompleta +
            this.vueltaCompleta
          ) % this.vueltaCompleta;

        this.dibujarRuleta();

        this.tiempoRestante.set(0);

        this.girando.set(false);

        this.ganador.set(
          participanteGanador
        );

        this.mostrarGanador.set(true);

        this.lanzarConfeti();

      }

    };

    this.animationId =
      requestAnimationFrame(animar);

  }


  // ==========================================
  // CONFETI DEL GANADOR
  // ==========================================

  private lanzarConfeti(): void {

    const opciones = {
      particleCount: 150,
      spread: 100,
      startVelocity: 45,
      zIndex: 99999
    };

    confetti({
      ...opciones,
      origin: { x: 0.25, y: 0.6 }
    });

    confetti({
      ...opciones,
      origin: { x: 0.75, y: 0.6 }
    });

  }


  // ==========================================
  // CERRAR POPUP DEL GANADOR
  // ==========================================

  cerrarGanador(): void {

    this.mostrarGanador.set(false);

  }


  // ==========================================
  // PANTALLA COMPLETA
  // ==========================================

  async pantallaCompleta(): Promise<void> {

    try {

      if (document.fullscreenElement) {

        await document.exitFullscreen();

      } else {

        await this.panelRuleta
          .nativeElement
          .requestFullscreen();

      }

    } catch (error) {

      await this.popupService.error(
        'Pantalla completa',
        this.obtenerError(error)
      );

    }

  }


  // ==========================================
  // ELIMINAR SORTEO
  // ==========================================

  async eliminarSorteo(): Promise<void> {

    if (this.ocupado()) return;

    const sorteo = this.sorteoActual();

    if (!sorteo) return;

    this.procesando.set(true);

    try {

      const confirmar =
        await this.popupService.confirm(

          'Eliminar sorteo',

          `¿Desea eliminar "${sorteo.nombre}" ` +
          'y todos sus participantes?',

          'Eliminar'

        );

      if (!confirmar) return;

      await this.sorteosService.eliminarSorteo(
        sorteo.id
      );

      this.sorteoActual.set(null);

      this.participantes.set([]);

      this.ganador.set(null);

      this.mostrarGanador.set(false);

      this.dibujarRuleta();

      await this.cargarSorteos();

    } catch (error) {

      await this.popupService.error(
        'Error al eliminar sorteo',
        this.obtenerError(error)
      );

    } finally {

      this.procesando.set(false);

    }

  }


  // ==========================================
  // MANEJO DE ERRORES
  // ==========================================

  private obtenerError(
    error: unknown
  ): string {

    return (

      (error as { message?: string })?.message ||

      'No se pudo completar la operación.'

    );

  }
  // ==========================================
// LIMPIAR RULETA Y ELIMINAR PARTICIPANTES
// ==========================================

async limpiarRuleta(): Promise<void> {

  if (this.ocupado()) return;

  const sorteo = this.sorteoActual();

  if (!sorteo) return;

  if (!this.totalParticipantes()) return;

  this.procesando.set(true);

  try {

    const confirmar =
      await this.popupService.confirm(

        '¿Limpiar ruleta?',

        `Se eliminarán permanentemente los ${
          this.totalParticipantes()
        } participantes de este sorteo.`,

        'Limpiar ruleta'

      );

    if (!confirmar) return;

    // ELIMINAR REGISTROS DE SUPABASE

    await this.sorteosService.limpiarParticipantes(
      sorteo.id
    );

    // REINICIAR ESTADOS

    this.participantes.set([]);

    this.ganador.set(null);

    this.mostrarGanador.set(false);

    this.tiempoRestante.set(0);

    this.mensajeError.set('');

    this.rotacion = 0;

    // REDIBUJAR RULETA VACIA

    this.dibujarRuleta();

    await this.popupService.success(

      'Ruleta limpia',

      'Todos los participantes fueron eliminados correctamente.'

    );

  } catch (error) {

    await this.popupService.error(

      'Error al limpiar ruleta',

      this.obtenerError(error)

    );

  } finally {

    this.procesando.set(false);

  }

}

}