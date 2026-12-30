export type Currency = 'USD' | 'PEN';

export interface Product {

  id: number;

  name: string;

  part_number?: string | null;

  model?: string | null;

  brand: string;

  category: string;

  price: number;

  currency: string;

  stock: number;

  image: string;

  specs: string;

  active: boolean;

  offer: boolean;

  reference_price: number | null;

  photo?: string;

  // ETIQUETAS Y FECHAS

  tags?: string[];

  created_at?: string | null;

  updated_at?: string | null;

  catalog_updated_at?: string | null;
  publico?: boolean;

}

export function createEmptyProduct(): Product {

  return {

    id: 0,

    name: '',

    part_number: null,

    model: null,

    brand: '',

    category: 'LAPTOP',
    price: 0,

    currency: 'USD',

    stock: 0,

    image: '',

    specs: '',

    active: true,

    offer: false,

    reference_price: null,

    tags: [],
    

  };

}