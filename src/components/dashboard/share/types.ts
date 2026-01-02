// src/components/dashboard/share/types.ts
export type ViewMode = "grid" | "table";

export interface TableSetting {
  id: string;
  table_title: string;
  table_row_title: string;
  table_col_title: string;
  // 加上這一行，允許 TS 將此介面視為一般的 JSON 物件
  [key: string]: any; 
}
export interface Product {
  id: string;
  name: string;
  brand?: string | null;
  series?: string | null;
  model?: string | null;
  color?: string | null;
  description: string | null;
  price: number;
  retail_price?: number | null;
  barcode?: string | null;
  dealer_price?: number | null;
  unit: string;
  stock: number;
  image_url: string | null;
  status: '上架中' |'售完停產' | '預購中' | '停產';
  category: string | null;
  parent_product_id: string | null;
   table_settings?: TableSetting[] |  any;
  created_at: string;
  updated_at: string;
}
