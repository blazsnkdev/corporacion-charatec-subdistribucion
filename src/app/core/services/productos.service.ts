import {
  ProductCost,
  ProductCostInput
} from '../models/product-cost.model';
import { Injectable, inject } from '@angular/core';

import { SupabaseService } from './supabase.service';

import {
  Product
} from '../models/product.model';

import { demo } from '../../../data';

export interface ProductoImportacion {

  name: string;

  part_number: string;

  brand: string;

  category: string;

  stock: number;

  purchase_cost: number;

  profit_percentage: number;

  specs?: string;

}

export interface ResultadoImportacion {

  total: number;

  nuevos: number;

  actualizados: number;

}
export interface PrecioExportado {
  id: number;
  name: string;
  part_number: string;
  currency: 'USD' | 'PEN';
  price: number;
  modo: 'AUTOMATICO' | 'MANUAL';
  purchase_cost: number | null;
  profit_percentage: number | null;
  snapshot: string;
}
export interface CambioPrecio {
  id: number;
  modo: 'AUTOMATICO' | 'MANUAL';
  currency: 'USD' | 'PEN';
  purchase_cost: number | null;
  profit_percentage: number | null;
  manual: number | null;
  snapshot: string;
}

@Injectable({
  providedIn: 'root'
})
export class ProductosService {

  private readonly db =
    inject(SupabaseService).client;

  private readonly bucket = 'b2b-products';

  // =====================================
  // LISTAR PRODUCTOS
  // =====================================

  async listar(): Promise<Product[]> {

    const { data, error } = await this.db
      .from('products')
      .select('*')
      .order('id');

    if (error) {
      throw error;
    }

    return Promise.all(
      (data as Product[]).map(async product => ({
        ...product,
        photo: await this.obtenerImagen(product.image)
      }))
    );

  }
  async obtenerPorId(id: number): Promise<Product> {

    const { data, error } = await this.db
      .from('products')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      throw error;
    }

    const producto = data as Product;

    return {
      ...producto,
      photo: await this.obtenerImagen(producto.image)
    };

  }
  // =====================================
  // OBTENER IMAGEN
  // =====================================

  async obtenerImagen(image: string): Promise<string> {

    if (!image) {
      return '';
    }

    if (image.startsWith('/img/')) {
      return image;
    }

    const { data, error } = await this.db
      .storage
      .from(this.bucket)
      .createSignedUrl(image, 3600);

    if (error) {
      return '';
    }

    return data.signedUrl;

  }

  // =====================================
  // VALIDAR IMAGEN
  // =====================================

  validarImagen(file: File): void {

    const formatos = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (
      file.size > 2097152 ||
      !formatos.includes(file.type)
    ) {

      throw new Error(
        'Imagen inválida o superior a 2 MB.'
      );

    }

  }
  async exportarPrecios(): Promise<PrecioExportado[]> {
    const { data, error } = await this.db.rpc('exportar_precios_excel');
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Respuesta inválida.');
    return data as PrecioExportado[];
  }

  async actualizarPrecios(filas: CambioPrecio[], rate: number): Promise<number> {
    const { data, error } = await this.db.rpc('actualizar_precios_excel', { p_filas: filas, p_rate: rate });
    if (error) throw error;
    return Number(data);
  }


  // =====================================
  // SUBIR IMAGEN
  // =====================================

  async subirImagen(file: File): Promise<string> {

    this.validarImagen(file);

    const extension = file.type
      .split('/')[1]
      .replace('jpeg', 'jpg');

    const nombre =
      `${crypto.randomUUID()}.${extension}`;

    const { error } = await this.db
      .storage
      .from(this.bucket)
      .upload(nombre, file);

    if (error) {
      throw error;
    }

    return nombre;

  }

  // =====================================
  // GUARDAR PRODUCTO
  // =====================================

  async guardar(
    product: Product,
    file: File | null = null
  ): Promise<void> {

    const { id, photo, ...payload } = product;

    if (
      !payload.name.trim() ||
      !payload.brand.trim() ||
      !payload.category.trim() ||
      !Number.isFinite(payload.price) ||
      payload.price < 0 ||
      !Number.isInteger(payload.stock) ||
      payload.stock < 0 ||
      !['USD', 'PEN'].includes(payload.currency)
    ) {
      throw new Error(
        'Revisa los datos del producto.'
      );
    }

    if (
      payload.reference_price !== null &&
      (
        !Number.isFinite(payload.reference_price) ||
        payload.reference_price <= payload.price
      )
    ) {
      throw new Error(
        'El precio referencial real debe superar el final.'
      );
    }

    let uploaded = '';

    try {

      if (file) {

        uploaded = await this.subirImagen(file);

        payload.image = uploaded;

      }

      const result = id

        ? await this.db
          .from('products')
          .update(payload)
          .eq('id', id)
          .select()
          .single()

        : await this.db
          .from('products')
          .insert(payload)
          .select()
          .single();

      if (result.error) {
        throw result.error;
      }

    } catch (error) {

      if (uploaded) {

        await this.db
          .storage
          .from(this.bucket)
          .remove([uploaded]);

      }

      throw error;

    }

  }

  // ==========================================
  // OBTENER COSTOS PRIVADOS DEL PRODUCTO
  // ==========================================

  async obtenerCosto(
    productId: number
  ): Promise<ProductCost | null> {

    const { data, error } = await this.db

      .from('product_costs')

      .select('*')

      .eq('product_id', productId)

      .maybeSingle();

    if (error) {

      throw error;

    }

    return data as ProductCost | null;

  }

  // ==========================================
  // GUARDAR PRODUCTO CON COSTOS
  // ==========================================

  async guardarConCostos(

    product: Product,

    costo: ProductCostInput | null,

    file: File | null = null,

    modo: 'automatico' | 'manual' = 'automatico'

  ): Promise<number> {

    const {

      id,
      photo,
      ...payload

    } = product;


    // VALIDAR COSTOS

    if (costo !== null) {

      if (

        !Number.isFinite(costo.purchase_cost) ||

        !Number.isFinite(costo.profit_percentage) ||

        costo.purchase_cost < 0 ||

        costo.profit_percentage < 0

      ) {

        throw new Error(
          'Revisa el costo de compra y la ganancia.'
        );

      }

    }


    // VALIDAR COSTO EN MODO MANUAL

    if (

      modo === 'manual' &&

      (
        costo === null ||
        costo.purchase_cost <= 0
      )

    ) {

      throw new Error(
        'Ingresa el costo de compra.'
      );

    }


    // SUBIR IMAGEN

    let uploaded = '';

    if (file) {

      uploaded = await this.subirImagen(file);

      payload.image = uploaded;

    }


    // GUARDAR PRODUCTO

    const { data, error } =

      modo === 'manual'

        ? await this.db.rpc(

          'guardar_producto_manual_con_costos',

          {

            p_id: id || 0,

            p_producto: payload,

            p_costo:
              costo?.purchase_cost ?? null

          }

        )

        : await this.db.rpc(

          'guardar_producto_con_costos',

          {

            p_id: id || 0,

            p_producto: payload,

            p_costo:
              costo?.purchase_cost ?? null,

            p_ganancia:
              costo?.profit_percentage ?? null

          }

        );


    if (error) {

      throw error;

    }

    return Number(data);

  }
  // =====================================
  // ELIMINAR PRODUCTO
  // =====================================

  async eliminar(id: number): Promise<void> {

    const { error } = await this.db
      .from('products')
      .delete()
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw error;
    }

  }

  // ==========================================
  // IMPORTAR PRODUCTOS DESDE EXCEL
  // ==========================================

  async importarExcel(

    productos: ProductoImportacion[]

  ): Promise<ResultadoImportacion> {

    if (
      !Array.isArray(productos) ||
      productos.length === 0 ||
      productos.length > 1000
    ) {

      throw new Error(
        'Debes importar entre 1 y 1000 productos.'
      );

    }

    const { data, error } = await this.db.rpc(

      'importar_productos_excel',

      {
        p_productos: productos
      }

    );

    if (error) {

      throw error;

    }

    return data as ResultadoImportacion;

  }

  // =====================================
  // IMPORTAR PRODUCTOS DE EJEMPLO
  // =====================================

  async importarEjemplos(): Promise<void> {

    const productos = demo.map(
      ({ id, ...product }) => ({
        ...product,
        currency: 'PEN',
        stock: 0,
        active: false,
        reference_price: null
      })
    );

    const { error } = await this.db
      .from('products')
      .insert(productos);

    if (error) {
      throw error;
    }

  }
  async actualizarPublicacion(
    id: number,
    active: boolean
  ): Promise<void> {

    const { error } = await this.db
      .from('products')
      .update({ active })
      .eq('id', id)
      .select('id')
      .single();

    if (error) {
      throw error;
    }

  }
  async listarCatalogo(): Promise<Product[]> {

    const { data, error } = await this.db
      .from('products')
      .select(`
      id,
      name,
      brand,
      category,
      price,
      currency,
      stock,
      image,
      active,
      offer,
      reference_price,
      part_number,
      model,
      tags
    `)
      .eq('active', true)
      .order('id');

    if (error) {
      throw error;
    }

    return Promise.all(
      (data ?? []).map(async product => ({
        ...product,
        specs: '',
        photo: await this.obtenerImagen(product.image)
      } as Product))
    );

  }
  // ==========================================
  // GUARDAR PRODUCTO CON PRECIO FINAL MANUAL
  // ==========================================

  async guardarPrecioFinal(
    product: Product,
    file: File | null = null
  ): Promise<number> {

    const payload = {
      name: product.name,
      part_number: product.part_number,
      model: product.model,
      brand: product.brand,
      category: product.category,
      price: product.price,
      currency: product.currency,
      stock: product.stock,
      image: product.image,
      specs: product.specs,
      active: product.active,
      offer: product.offer,
      reference_price: product.reference_price,
      tags: product.tags ?? []
    };

    let uploaded = '';

    if (file) {

      uploaded = await this.subirImagen(file);

      payload.image = uploaded;

    }

    const { data, error } = await this.db.rpc(
      'guardar_producto_precio_final',
      {
        p_id: product.id || 0,
        p_producto: payload
      }
    );

    if (error) {

      if (uploaded) {
        await this.db.storage
          .from(this.bucket)
          .remove([uploaded]);
      }

      throw error;

    }

    return Number(data);

  }
  async listarCatalogoPublico(): Promise<Product[]> {

  const { data, error } = await this.db
    .from('catalogo_publico')
    .select(`
      id,
      name,
      part_number,
      model,
      brand,
      category,
      image,
      active,
      offer,
      tags,
      created_at
    `)
    .order('id');

  if (error) throw error;

  return Promise.all(

    (data ?? []).map(p =>
      this.adaptarProductoPublico(p)
    )

  );

}
async listarSimilares(
  producto: Product,
  privado: boolean
): Promise<Product[]> {

  const tabla = privado
    ? 'products'
    : 'catalogo_publico';

  const columnas = privado
    ? 'id,name,brand,category,price,currency,stock,image,active,offer,reference_price,part_number,model,tags,created_at'
    : 'id,name,brand,category,image,active,offer,part_number,model,tags,created_at';

  const consultar = async (
    mismaMarca: boolean,
    limite: number
  ): Promise<Product[]> => {

    const consulta = this.db
      .from(tabla)
      .select(columnas)
      .eq('active', true)
      .eq('category', producto.category)
      .neq('id', producto.id);

    const { data, error } = await (
      mismaMarca
        ? consulta.eq('brand', producto.brand)
        : consulta.neq('brand', producto.brand)
    )
      .order('id')
      .limit(limite);

    if (error) throw error;

    return Promise.all(

      ((data ?? []) as unknown as Product[])
        .map(async p => {

          if (!privado) {

            return this.adaptarProductoPublico(p);

          }

          return {

            ...p,

            specs: '',

            photo: await this.obtenerImagen(p.image)

          };

        })

    );

  };

  const mismaMarca = await consultar(true, 12);

  if (mismaMarca.length >= 12) {

    return mismaMarca;

  }

  const otrasMarcas = await consultar(
    false,
    12 - mismaMarca.length
  );

  return [...mismaMarca, ...otrasMarcas];

}

async obtenerDetallePublico(id: number): Promise<Product> {

  const { data, error } = await this.db
    .from('catalogo_publico')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;

  return this.adaptarProductoPublico(data);

}

private async adaptarProductoPublico(
  producto: Omit<
    Product,
    'price' |
    'stock' |
    'currency' |
    'reference_price' |
    'specs'
  > & { specs?: string }
): Promise<Product> {

  return {

    ...producto,

    publico: true,

    specs: producto.specs ?? '',

    price: 0,
    stock: 0,
    currency: 'USD',
    reference_price: null,

    photo: await this.obtenerImagen(producto.image)

  };

}


}


