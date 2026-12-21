import type { CatalogCategoryRef, CatalogImageAsset } from "~/types/catalog";

export type CommerceCartAvailabilityIssue =
  | "available"
  | "out_of_stock"
  | "unavailable";

export type CommercePriceChangeDirection =
  | "increase"
  | "decrease"
  | "same";

export type CommerceCheckoutCartIssueType =
  | "quantity_adjusted"
  | "out_of_stock"
  | "unavailable";

export interface CommerceCheckoutCartIssue {
  cart_item_id: number;
  product_id: number;
  issue_type: CommerceCheckoutCartIssueType;
  requested_quantity: number;
  available_quantity: number;
}

export type CommerceLocalizedLabels = Partial<Record<"en" | "ru", { name: string; category: string; product_localized: boolean; short_description?: string }>>;

export interface CommerceCartItem {
  localized_labels?: CommerceLocalizedLabels;
  id: number;
  product_id: number;
  slug: string;
  name: string;
  sku: string;
  display_sku?: string;
  category: CatalogCategoryRef;
  price: string;
  price_snapshot: string;
  old_price: string | null;
  on_sale: boolean;
  in_stock: boolean;
  stock_qty: number;
  is_purchasable: boolean;
  availability_issue: CommerceCartAvailabilityIssue;
  price_changed: boolean;
  price_change_direction: CommercePriceChangeDirection;
  primary_image: CatalogImageAsset;
  quantity: number;
  line_total: string;
}

export interface CommerceCheckoutSummaryItem {
  localized_labels?: CommerceLocalizedLabels;
  id: number | string;
  product_id: number;
  slug: string;
  name: string;
  sku: string;
  display_sku?: string;
  price: string;
  price_snapshot: string;
  quantity: number;
  line_total: string;
  price_changed: boolean;
  price_change_direction: CommercePriceChangeDirection;
  primary_image: CatalogImageAsset;
}

export interface CommerceCart {
  id: number | null;
  item_count: number;
  subtotal: string;
  total: string;
  has_price_changes: boolean;
  price_change_count: number;
  price_change_message: string | null;
  items: CommerceCartItem[];
}

export type CommerceBuyNowIssueType =
  | "price_changed"
  | "quantity_adjusted"
  | "out_of_stock"
  | "unavailable";

export interface CommerceBuyNowIssue {
  product_id: number;
  issue_type: CommerceBuyNowIssueType;
  requested_quantity: number;
  available_quantity: number;
  price_snapshot: string;
  current_price: string;
}

export type CommerceBuyNowRecommendedAction =
  | "confirm_updates"
  | "return_to_product"
  | "restart_buy_now";

export type CommerceBuyNowErrorCode =
  | "buy_now_price_changed"
  | "buy_now_availability_changed"
  | "buy_now_session_not_found"
  | "buy_now_session_expired";

export interface CommerceBuyNowSession {
  localized_labels?: CommerceLocalizedLabels;
  id: number;
  product_id: number;
  slug: string;
  name: string;
  sku: string;
  display_sku?: string;
  price: string;
  price_snapshot: string;
  quantity: number;
  line_total: string;
  subtotal: string;
  total: string;
  in_stock: boolean;
  stock_qty: number;
  is_purchasable: boolean;
  availability_issue: CommerceCartAvailabilityIssue;
  price_changed: boolean;
  price_change_direction: CommercePriceChangeDirection;
  primary_image: CatalogImageAsset;
  issues: CommerceBuyNowIssue[];
  requires_confirmation: boolean;
  is_checkout_available: boolean;
}

export interface WishlistItem {
  localized_labels?: CommerceLocalizedLabels;
  product_id: number;
  saved_at: string;
  name: string;
  slug: string;
  short_description: string;
  price: string;
  old_price: string | null;
  on_sale: boolean;
  is_new: boolean;
  is_featured: boolean;
  in_stock: boolean;
  stock_qty: number;
  category: CatalogCategoryRef;
  primary_image: CatalogImageAsset;
}

export interface WishlistResponse {
  count: number;
  results: WishlistItem[];
}

export interface CommerceDeliveryRegion {
  id: number;
  name: string;
  is_internal_delivery: boolean;
}

export interface CommerceDeliveryCity {
  id: number;
  name: string;
}

export interface CommerceDeliveryRegionList {
  provider: "wingo";
  results: CommerceDeliveryRegion[];
}

export interface CommerceDeliveryCityList {
  provider: "wingo";
  region: CommerceDeliveryRegion;
  results: CommerceDeliveryCity[];
}

export type CommerceDeliveryProvider = "wingo" | "redcap" | "internal" | "easyway";

export type DeliveryServiceSlug = "standard" | "fast";

export interface CommerceDeliverySummary {
  service_slug: DeliveryServiceSlug;
  label: string;
  estimated_delivery_date: string | null;
  estimate_label: string;
}

export interface CommerceDeliveryOption extends CommerceDeliverySummary {
  delivery_type_id: number;
  available: boolean;
  unavailable_reason: string;
  unavailable_code?: string;
  price: string | null;
  booking_deadline_at: string | null;
  checkout_deadline_at: string | null;
}

export interface CommerceDeliveryQuote {
  version: number;
  source: "cart" | "buy_now";
  provider: CommerceDeliveryProvider;
  region_id: number;
  region_name: string;
  city_id: number;
  city_name: string;
  carrier_delivery_cost: string;
  delivery_margin: string;
  customer_delivery_price: string;
  package_id: number | null;
  delivery_type_id?: number;
  weight_range_id?: number;
  service_slug?: DeliveryServiceSlug;
  options?: CommerceDeliveryOption[];
  schedule?: { estimated_delivery_date: string | null; estimate_label: string; booking_deadline_at: string | null; checkout_deadline_at: string | null };
  expires_at?: string;
  server_time?: string;
  tariff_revision?: string;
  measurements: {
    length: string | null;
    width: string | null;
    height: string | null;
    weight: string;
  };
  quote_token: string;
}

export type CheckoutPaymentMethod = "cash_on_delivery" | "card" | "credo_installment" | "credo_dayavi";
export type CommerceStoredPaymentMethod = "cash_on_delivery" | "card" | "credo";
export type CredoOffer = "installment" | "dayavi";
export interface CommerceCredoAvailability {
  minimum_amount?: string;
  enabled: boolean;
  provider: "credo";
  currency: "GEL";
  offers: CredoOffer[];
  redirect_checkout: boolean;
}
export interface CommerceCredoApplication {
  application_token: string;
  stage: "identification" | "processing" | "approved" | "awaiting_signature"
    | "ready_to_ship" | "funding_completed" | "rejected" | "cancelled" | "review" | "start_failed" | "not_found";
  label: string;
  amount: string;
  currency: "GEL";
  requested_offer: CredoOffer;
  source: "cart" | "buy_now";
  ready_to_ship: boolean;
  funding_completed: boolean;
  can_restart_checkout: boolean;
  redirect_url: string | null;
  order_public_token: string | null;
  order_number: string | null;
  checked_at: string | null;
  automatic_check_paused?: boolean;
  updated_at: string;
}
export type CredoCheckoutPayload = Omit<CheckoutPayload, "payment_method"> & {
  payment_method: "credo";
  requested_offer: CredoOffer;
};
export type CommerceCardPaymentResult =
  | CommercePaymentStatus
  | "verification_pending";

export interface CommerceCardPaymentAvailability {
  enabled: boolean;
  payment_method: "card";
  provider: "bog";
  currency: "GEL";
  capture: "automatic";
  redirect_checkout: boolean;
}

export interface CommerceReceiptAccess {
  receipt_order_token?: string | null;
  receipt_url?: string | null;
  receipt_access_token?: string | null;
}

export interface CommerceCardPayment extends CommerceReceiptAccess {
  payment_token: string;
  status: CommercePaymentStatus;
  result: CommerceCardPaymentResult;
  amount: string;
  currency: "GEL";
  redirect_url: string | null;
  expires_at: string | null;
  can_retry_start: boolean;
  is_terminal: boolean;
  order_public_token: string | null;
  order_number: string | null;
  status_url: string;
  created_at: string;
  updated_at: string;
}

export interface CommerceCardPaymentErrorPayload {
  detail?: string;
  code?: string;
  retryable?: boolean;
  payment?: CommerceCardPayment;
}

export type CheckoutBuyerType = "individual" | "legal_entity";
export type CommercePaymentStatus =
  | "pending"
  | "authorized"
  | "paid"
  | "failed"
  | "cancelled"
  | "refund_pending"
  | "refunded"
  | "partially_refunded";

export interface CommerceRefundSummary {
  status: "refunded" | "refund_pending" | "failed";
  amount: string;
  retained_return_fee: string | null;
}

export type CommerceOrderStatus =
  | "new"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface CheckoutPayload {
  buyer_type: CheckoutBuyerType;
  personal_number?: string;
  company_name?: string;
  company_identification_code?: string;
  company_is_vat_registered?: boolean | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  delivery_region_id: number;
  delivery_city_id: number;
  delivery_quote_token: string;
  delivery_service_slug: DeliveryServiceSlug;
  city: string;
  address_line: string;
  note?: string;
  terms_accepted: boolean;
  payment_method: CheckoutPaymentMethod;
  recaptcha_token?: string;
}

export interface CommerceOrderLookupPayload {
  order_number: string;
  phone: string;
  recaptcha_token: string;
}

export interface CommerceOrderItem {
  id: number;
  product_name: string;
  sku: string;
  display_sku?: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  primary_image: CatalogImageAsset;
}

export interface CommerceOrderLookupItem {
  product_name: string;
  sku: string;
  display_sku?: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  primary_image: CatalogImageAsset;
}

export interface CommerceOrderSummary extends CommerceReceiptAccess {
  purchase_eligible?: boolean;
  receipt_available?: boolean;
  id: number;
  public_token: string;
  order_number: string;
  buyer_type: CheckoutBuyerType;
  company_name: string;
  company_identification_code: string;
  company_is_vat_registered: boolean | null;
  payment_method: CommerceStoredPaymentMethod;
  payment_status: CommercePaymentStatus;
  refund_summary?: CommerceRefundSummary | null;
  delivery_summary?: CommerceDeliverySummary | null;
  status: CommerceOrderStatus;
  subtotal: string;
  delivery_price: string;
  total: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  city: string;
  delivery_provider: CommerceDeliveryProvider;
  delivery_region_id: number | null;
  delivery_region_name: string;
  delivery_city_id: number | null;
  delivery_city_name: string;
  address_line: string;
  note: string;
  items: CommerceOrderItem[];
  created_at: string;
}

export interface CommerceOrderLookupSummary extends CommerceReceiptAccess {
  order_number: string;
  status: CommerceOrderStatus;
  payment_status: CommercePaymentStatus;
  refund_summary?: CommerceRefundSummary | null;
  delivery_summary?: CommerceDeliverySummary | null;
  payment_method: CommerceStoredPaymentMethod;
  checkout_source: "cart" | "buy_now";
  total: string;
  created_at: string;
  item_count: number;
  total_quantity: number;
  items: CommerceOrderLookupItem[];
}

export interface OwnedOrderListItem {
  public_token: string;
  order_number: string;
  status: CommerceOrderStatus;
  payment_method: CommerceStoredPaymentMethod;
  payment_status: CommercePaymentStatus;
  refund_summary?: CommerceRefundSummary | null;
  delivery_summary?: CommerceDeliverySummary | null;
  total: string;
  created_at: string;
  item_count: number;
  total_quantity: number;
}

export interface OwnedOrdersSummary {
  total_orders: number;
  total_spent: string;
  last_order_at: string | null;
}

export interface OwnedOrdersResponse {
  count: number;
  next: string | null;
  previous: string | null;
  summary: OwnedOrdersSummary;
  results: OwnedOrderListItem[];
}

export type OwnedOrderDetail = CommerceOrderSummary;
