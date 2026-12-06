export type ProductCategory = 'Fruits' | 'Vegetables' | 'Wet Seafood' | 'Dry Seafood';
export type SeafoodState = 'N/A' | 'Wet' | 'Dry';
export type OrderStatus = 'Confirmed' | 'Packing' | 'Dispatched' | 'Delivered';
export type PaymentMethod = 'card' | 'gcash' | 'maya' | 'cod';

export interface ProductVariant {
  label: string;
  multiplier: number;
}

export interface Product {
  id: number;
  vendor_id: number;
  vendor_name: string;
  vendor_region: string;
  vendor_specialty?: string;
  sku: string;
  name: string;
  slug: string;
  category: ProductCategory;
  seafood_state: SeafoodState;
  storage_type: string;
  origin: string;
  unit_label: string;
  variants: ProductVariant[];
  price: number;
  compare_at_price: number | null;
  stock: number;
  low_stock_threshold: number;
  image_url: string | null;
  artwork_key: string;
  description: string;
  harvest_note: string;
  is_featured: number;
  is_active: number;
  avg_rating?: number;
  review_count?: number;
}

export interface Review {
  id: number;
  product_id: number;
  author_name: string;
  rating: number;
  comment: string;
  verified_purchase: number;
  created_at: string;
}

export interface CartItem {
  product: Product;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: 'customer' | 'vendor';
  vendorId: number | null;
  vendorName: string | null;
}

export interface VendorClaimable {
  id: number;
  name: string;
  region: string;
  specialty: string;
  claimed_by_user_id: number | null;
  product_count: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  vendor_id: number;
  vendor_name?: string;
  product_name: string;
  sku: string;
  category: string;
  seafood_state: string;
  variant_label: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  fulfillment_status: OrderStatus;
}

export interface Order {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_address: string;
  city: string;
  postal_code: string;
  delivery_window: string;
  payment_method: PaymentMethod;
  payment_status: 'paid' | 'pending_cod';
  payment_reference: string;
  promo_code: string | null;
  subtotal: number;
  discount_amount: number;
  shipping_fee: number;
  total_amount: number;
  status: OrderStatus;
  created_at: string;
  items?: OrderItem[];
}

export interface VendorAnalytics {
  summary: {
    total_revenue: number;
    units_sold: number;
    order_count: number;
    avg_order_value: number;
    active_skus: number;
    total_units_in_stock: number;
    low_stock_count: number;
  };
  dailyRevenue: Array<{ day: string; revenue: number; units: number }>;
  categoryBreakdown: Array<{ category: string; revenue: number; units: number }>;
  topProducts: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    seafood_state: string;
    stock: number;
    low_stock_threshold: number;
    units_sold: number;
    revenue: number;
  }>;
}

export interface InventoryLog {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  change_qty: number;
  resulting_stock: number;
  reason: string;
  reference_id: string | null;
  note: string;
  created_at: string;
}

export interface VendorOrderItem extends OrderItem {
  order_number: string;
  customer_name: string;
  city: string;
  delivery_window: string;
  payment_method: PaymentMethod;
  payment_status: string;
  order_date: string;
}
