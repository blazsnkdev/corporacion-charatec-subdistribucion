import { Component, EventEmitter, Input, Output, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Workbook, Cell } from 'exceljs';
import { ProductosService, ProductoImportacion } from '../../../../core/services/productos.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PopupService } from '../../../../core/services/popup.service';
import { Product } from '../../../../core/models/product.model';
import { calcularPrecioVenta, IGV } from '../../../../shared/utils/price.utils';

const HEADERS = ['NOMBRE DEL ARTICULO', 'PART NUMBER', 'CATEGORIA', 'MARCA', 'STOCK', 'COSTO USD SIN IGV', 'COSTO USD CON IGV', 'GANANCIA %', 'COSTO PEN CON IGV', 'VENTA USD CON IGV', 'VENTA PEN CON IGV','CARACTERISTICAS'];
@Component({ selector: 'app-importacion', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './importacion.component.html', styleUrl: './importacion.component.css' })
export class ImportacionComponent {
  @Input({ required: true }) productos: Product[] = [];
  @Input({ required: true }) rate = 0;
  @Output() cerrar = new EventEmitter<void>();
  @Output() importado = new EventEmitter<void>();
  private readonly service = inject(ProductosService);
  private readonly auth = inject(AuthService);
  private readonly popup = inject(PopupService);
  readonly busy = signal(false);
  readonly filas = signal<ProductoImportacion[]>([]);
  readonly errores = signal<string[]>([]);
  readonly archivo = signal('');
  readonly pagina = signal(1);
  readonly existentes = computed(() => this.filas().filter(p => this.existe(p)).length);
  readonly nuevos = computed(() => this.filas().length - this.existentes());
  readonly visibles = computed(() => this.filas().slice((this.pagina() - 1) * 20, this.pagina() * 20));
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.filas().length / 20)));
  anterior(): void { if (this.pagina() > 1) this.pagina.update(p => p - 1); }
  siguiente(): void { if (this.pagina() < this.paginas()) this.pagina.update(p => p + 1); }
  existe(p: ProductoImportacion): boolean { return this.productos.some(x => (x.part_number ?? '').trim().toUpperCase() === p.part_number); }
  venta(p: ProductoImportacion): number { return calcularPrecioVenta(p.purchase_cost, p.profit_percentage) * (1 + IGV); }
  private normal(t: string): string { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase().replace(/\s+/g, ' '); }
  private valor(cell: Cell): unknown { const v = cell.value; if (v && typeof v === 'object' && 'formula' in v) return v.result; if (v && typeof v === 'object' && 'sharedFormula' in v) return v.result; return v; }
  private texto(cell: Cell): string { const v = this.valor(cell); if (typeof v !== 'string' && typeof v !== 'number') return ''; return String(v).trim(); }
  private numero(cell: Cell): number { const v = this.valor(cell); if (typeof v === 'number') return v; if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v); return NaN; }
  private centavos(v: number): boolean { return Number.isFinite(v) && Math.abs(v - Math.round(v * 100) / 100) < 1e-8; }




async leer(event: Event): Promise<void> {

  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  input.value = '';

  if (!file || this.busy()) return;

  this.filas.set([]);
  this.errores.set([]);
  this.pagina.set(1);
  this.archivo.set(file.name);
  this.busy.set(true);

  try {

    // ==========================================
    // VALIDAR ARCHIVO Y PERMISOS
    // ==========================================

    if (!this.auth.admin()) {
      throw new Error('No autorizado.');
    }

    if (
      !file.name.toLowerCase().endsWith('.xlsx') ||
      file.size > 10 * 1024 * 1024
    ) {
      throw new Error(
        'Selecciona un archivo .xlsx de hasta 10 MB.'
      );
    }

    if (!Number.isFinite(this.rate) || this.rate <= 0) {
      throw new Error('Tipo de cambio inválido.');
    }

    // ==========================================
    // LEER EXCEL
    // ==========================================

    const wb = new Workbook();

    await wb.xlsx.load(await file.arrayBuffer());

    const ws = wb.worksheets[0];

    if (!ws) {
      throw new Error('El archivo no contiene hojas.');
    }

    if (ws.rowCount > 10001) {
      throw new Error('El archivo tiene demasiadas filas.');
    }

    // ==========================================
    // VALIDAR ENCABEZADOS
    // ==========================================

    const cols = new Map<string, number>();

    ws.getRow(1).eachCell((c, i) => {

      const h = this.normal(c.text);

      if (cols.has(h)) {
        throw new Error('Encabezado duplicado: ' + h);
      }

      cols.set(h, i);

    });

    for (const h of HEADERS) {

      if (!cols.has(h)) {
        throw new Error('Falta la columna ' + h);
      }

    }

    const rows: ProductoImportacion[] = [];
    const errors: string[] = [];
    const seen = new Set<string>();

    let count = 0;

    // ==========================================
    // PROCESAR FILAS
    // ==========================================

    ws.eachRow((row, i) => {

      if (i === 1) return;

      const cell = (n: number) =>
        row.getCell(cols.get(HEADERS[n])!);

      // IGNORAR FILAS VACIAS

      if (
        [0, 1, 2, 3, 4, 5, 7, 11].every(
          n =>
            cell(n).value === null ||
            cell(n).value === ''
        )
      ) {
        return;
      }

      count++;

      // ==========================================
      // DATOS DEL PRODUCTO
      // ==========================================

      const p: ProductoImportacion = {

        name: this.texto(cell(0)),

        part_number:
          this.texto(cell(1)).toUpperCase(),


        category: this.texto(cell(2)),

        brand:
          this.texto(cell(3)).toUpperCase(),

        stock: this.numero(cell(4)),

        purchase_cost: this.numero(cell(5)),

        profit_percentage: this.numero(cell(7)),

        // CARACTERISTICAS TECNICAS

        specs: this.texto(cell(11))
          .replace(/\r\n?/g, '\n')
          .split('\n')
          .map(linea => linea.trim())
          .filter(Boolean)
          .join('\n')

      };

      // ==========================================
      // NORMALIZAR PORCENTAJE DE GANANCIA
      // ==========================================

      if ((cell(7).numFmt || '').includes('%')) {

        p.profit_percentage =
          Math.round(
            p.profit_percentage * 100 * 100
          ) / 100;

      }

      const err: string[] = [];

      // ==========================================
      // VALIDAR DATOS DEL ARTICULO
      // ==========================================

      if (
        !p.name ||
        !p.part_number ||
        p.part_number.length > 150 ||
        !p.category ||
        !p.brand
      ) {

        err.push('datos del artículo incompletos');

      }

      // VALIDAR PART NUMBER DUPLICADO

      if (seen.has(p.part_number)) {

        err.push('Part Number duplicado');

      }

      seen.add(p.part_number);

      // VALIDAR STOCK

      if (
        !Number.isInteger(p.stock) ||
        p.stock < 0 ||
        p.stock > 2147483647
      ) {

        err.push('stock inválido');

      }

      // VALIDAR COSTO

      if (
        !this.centavos(p.purchase_cost) ||
        p.purchase_cost <= 0 ||
        p.purchase_cost > 999999999999.99
      ) {

        err.push('costo inválido');

      }

      // VALIDAR GANANCIA

      if (
        !this.centavos(p.profit_percentage) ||
        p.profit_percentage < 0 ||
        p.profit_percentage > 999999.99
      ) {

        err.push('ganancia inválida');

      }

      // ==========================================
      // VALIDAR PRECIOS CALCULADOS
      // ==========================================

      if (err.length === 0) {

        const expected = [

          [
            6,
            p.purchase_cost * (1 + IGV)
          ],

          [
            8,
            p.purchase_cost * (1 + IGV) * this.rate
          ],

          [
            9,
            this.venta(p)
          ],

          [
            10,
            this.venta(p) * this.rate
          ]

        ];

        for (const [n, v] of expected) {

          const c = cell(n);

          const raw = this.valor(c);

          if (
            raw === null ||
            raw === undefined ||
            raw === ''
          ) {
            continue;
          }

          const actual = this.numero(c);

          if (
            !Number.isFinite(actual) ||
            Math.abs(
              actual - Math.round(v * 100) / 100
            ) > 0.011
          ) {

            err.push(
              HEADERS[n] +
              ' no coincide con cálculo actual'
            );

          }

        }

      }

      // ==========================================
      // REGISTRAR FILA O ERROR
      // ==========================================

      if (err.length) {

        errors.push(
          `Fila ${i}: ${err.join(', ')}`
        );

      } else {

        rows.push(p);

      }

    });

    // ==========================================
    // VALIDAR CANTIDAD DE PRODUCTOS
    // ==========================================

    if (count < 1 || count > 1000) {

      throw new Error(
        'Importa entre 1 y 1000 productos.'
      );

    }

    // MOSTRAR VISTA PREVIA

    this.filas.set(rows);
    this.errores.set(errors);

  } catch (e) {

    this.errores.set([

      (e as { message?: string })?.message ||
      'No se pudo leer el Excel.'

    ]);

  } finally {

    this.busy.set(false);

  }

}




async plantilla(): Promise<void> {

  if (this.busy()) return;

  this.busy.set(true);

  try {

    // ==========================================
    // VALIDAR TIPO DE CAMBIO
    // ==========================================

    if (!Number.isFinite(this.rate) || this.rate <= 0) {

      throw new Error('Tipo de cambio inválido.');

    }

    // ==========================================
    // CREAR ARCHIVO EXCEL
    // ==========================================

    const wb = new Workbook();

    const ws = wb.addWorksheet('Productos');

    ws.addRow(HEADERS);

    ws.views = [

      {
        state: 'frozen',
        ySplit: 1
      }

    ];

    // ==========================================
    // ANCHO DE COLUMNAS
    // ==========================================

    const anchos = [

      48, // A - Nombre del artículo
      24, // B - Part Number

      20, // C - Categoría
      20, // D - Marca
      12, // E - Stock
      23, // F - Costo USD sin IGV
      23, // G - Costo USD con IGV
      18, // H - Ganancia %
      23, // I - Costo PEN con IGV
      23, // J - Venta USD con IGV
      23, // K - Venta PEN con IGV
      50  // L - Características

    ];

    anchos.forEach((ancho, i) => {

      ws.getColumn(i + 1).width = ancho;

    });

    // ==========================================
    // FORMATO DE COLUMNAS
    // ==========================================

    // PART NUMBER COMO TEXTO

    ws.getColumn(2).numFmt = '@';


    // STOCK ENTERO

    ws.getColumn(5).numFmt = '0';

    // CARACTERISTICAS CON SALTOS DE LINEA

    ws.getColumn(12).numFmt = '@';

    ws.getColumn(12).alignment = {

      wrapText: true,

      vertical: 'top',

      horizontal: 'left'

    };

    // ==========================================
    // ENCABEZADOS CORPORATIVOS
    // ==========================================

    ws.getRow(1).eachCell(c => {

      c.fill = {

        type: 'pattern',

        pattern: 'solid',

        fgColor: {
          argb: 'FF003BFF'
        }

      };

      c.font = {

        name: 'Poppins',

        bold: true,

        size: 10,

        color: {
          argb: 'FFFFFFFF'
        }

      };

      c.alignment = {

        vertical: 'middle',

        horizontal: 'center',

        wrapText: true

      };

    });

    ws.getRow(1).height = 32;

    // ==========================================
    // NOTA DE CARACTERISTICAS
    // ==========================================

    ws.getCell('L1').note =
      'Escribe cada característica en una línea utilizando Alt + Enter.\n\n' +
      'Ejemplo:\n' +
      'INTEL CORE i5-13420H\n' +
      'RAM 16GB DDR5\n' +
      'SSD 512GB\n' +
      'PANTALLA 15.6 FHD\n' +
      'WINDOWS 11';

    ws.getCell('H1').note =
      'Ingresa el porcentaje como número.\n' +
      'Ejemplo: 3 para una ganancia del 3%.';

    // ==========================================
    // FORMULAS AUTOMATICAS
    // ==========================================

    for (let i = 2; i <= 1001; i++) {

      // FORMATO NUMERICO

      for (const col of [6, 7, 8, 9, 10, 11]) {

        ws.getCell(i, col).numFmt = '0.00';

      }

      // COSTO USD CON IGV

      ws.getCell(i, 7).value = {

        formula:
          `IF(F${i}="","",ROUND(F${i}*1.18,2))`

      };

      // COSTO PEN CON IGV

      ws.getCell(i, 9).value = {

        formula:
          `IF(F${i}="","",ROUND(F${i}*1.18*${this.rate},2))`

      };

      // PRECIO FINAL USD CON IGV

      ws.getCell(i, 10).value = {

        formula:
          `IF(OR(F${i}="",H${i}=""),"",ROUND(ROUND(F${i}*(1+H${i}/100),2)*1.18,2))`

      };

      // PRECIO FINAL PEN CON IGV

      ws.getCell(i, 11).value = {

        formula:
          `IF(OR(F${i}="",H${i}=""),"",ROUND(ROUND(F${i}*(1+H${i}/100),2)*1.18*${this.rate},2))`

      };

      // RESALTAR COLUMNAS CALCULADAS

      for (const col of [7, 9, 10, 11]) {

        ws.getCell(i, col).fill = {

          type: 'pattern',

          pattern: 'solid',

          fgColor: {
            argb: 'FFF0F4FF'
          }

        };

      }

    }

    // ==========================================
    // FILTROS
    // ==========================================

    ws.autoFilter = 'A1:L1';

    // RECALCULAR FORMULAS AL ABRIR

    wb.calcProperties.fullCalcOnLoad = true;

    // ==========================================
    // DESCARGAR ARCHIVO
    // ==========================================

    const buf = await wb.xlsx.writeBuffer();

    const url = URL.createObjectURL(

      new Blob(

        [new Uint8Array(buf)],

        {
          type:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }

      )

    );

    const a = document.createElement('a');

    a.href = url;

    a.download = 'plantilla_productos.xlsx';

    a.click();

    setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  } catch (e) {

    await this.popup.error(

      'Error',

      (e as { message?: string })?.message ||
      'No se pudo generar la plantilla.'

    );

  } finally {

    this.busy.set(false);

  }

}





  async confirmar(): Promise<void> {
    if (this.busy() || !this.auth.admin() || this.errores().length || !this.filas().length) return;
    this.busy.set(true);
    try {
      const ok = await this.popup.confirm('Confirmar importación', `${this.nuevos()} nuevos y ${this.existentes()} existentes según el listado actual. Los nuevos quedarán ocultos. ¿Continuar?`, 'Importar'); if (!ok) return;
      const r = await this.service.importarExcel(this.filas()); await this.popup.success('Importación completada', `${r.nuevos} nuevos y ${r.actualizados} actualizados.`); this.importado.emit();
    } catch (e) { await this.popup.error('Error de importación', (e as { message?: string })?.message || 'No se pudo importar.'); } finally { this.busy.set(false); }
  }
}
