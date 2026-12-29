import { Product } from '../../core/models/product.model';

export function normalizarEtiqueta(valor: string): string {

  const etiqueta = valor.trim().toUpperCase();

  const equivalencias: Record<string, string> = {
    'GAMING': 'GAMER',
    'LAPTOPS': 'LAPTOP',
    'MONITORES': 'MONITOR',
    'TABLETS': 'TABLET',
    'IMPRESORAS': 'IMPRESORA',
    'COMPONENTES': 'COMPONENTE',
    'ACCESORIOS': 'ACCESORIO'
  };

  return equivalencias[etiqueta] ?? etiqueta;

}


export function etiquetasProducto(product: Product): string[] {

  const etiquetas = [
    product.category,
    ...(product.tags ?? [])
  ];

  if (/\b(laptop|notebook)\b/i.test(product.name)) {
    etiquetas.push('LAPTOP');
  }

  return [...new Set(
    etiquetas
      .filter(Boolean)
      .map(normalizarEtiqueta)
      .filter(Boolean)
  )];

}


export function fechaCatalogo(product: Product): number {

  const fechas = [
    product.created_at,
    product.catalog_updated_at
  ]
    .map(fecha => fecha ? Date.parse(fecha) : 0)
    .filter(Number.isFinite);

  return Math.max(0, ...fechas);

}


export function esProductoNuevo(product: Product): boolean {

  const fecha = fechaCatalogo(product);

  const diferencia = Date.now() - fecha;

  const sieteDias = 7 * 24 * 60 * 60 * 1000;

  return fecha > 0 &&
    diferencia >= 0 &&
    diferencia < sieteDias;

}