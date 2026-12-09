export interface ProductCost {

  product_id: number;

  purchase_cost: number;

  profit_percentage: number;

  pricing_mode?: 'automatico' | 'manual';

  updated_at?: string;

}

export interface ProductCostInput {

  purchase_cost: number;

  profit_percentage: number;

}