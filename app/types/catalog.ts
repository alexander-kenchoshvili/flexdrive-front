import type { ListingSeo, SeoPayload } from "./page";

export type CatalogSort =
  | "recommended"
  | "newest"
  | "oldest"
  | "price_asc"
  | "price_desc"
  | "name_asc"
  | "name_desc";

export interface CatalogListParams {
  locale?: "en" | "ru";
  part?: string;
  page?: number;
  page_size?: number;
  q?: string;
  category?: string | number;
  categories?: string;
  make?: string | number;
  model?: string | number;
  year?: number;
  engine?: string | number;
  variant?: string;
  brand?: string | number;
  placement?: string;
  side?: string;
  min_price?: number;
  max_price?: number;
  is_new?: boolean;
  is_featured?: boolean;
  in_stock?: boolean;
  on_sale?: boolean;
  ordering?: CatalogSort;
}

export interface CatalogImageAsset {
  desktop: string | null;
  tablet: string | null;
  mobile: string | null;
  alt_text?: string;
}

export interface CatalogCategoryRef {
  ancestors?: Array<{ id: number; name: string; slug: string; url: string }>;
  id: number;
  name: string;
  slug: string;
}

export interface CatalogBrandRef {
  id: number;
  name: string;
  slug: string;
}

export type CatalogCompatibilityMatchType =
  | "universal"
  | "engine"
  | "vehicle_year"
  | "none";

export interface CatalogProductCompatibility {
  matched: boolean;
  match_type: CatalogCompatibilityMatchType;
  notes: string;
  variant?: { status: "mentioned" | "unverified" | "different"; labels: string[] };
}

export interface CatalogProductCardContent {
  description: string;
  fitment: string;
  additional_models: number;
}

export interface CatalogProductListItem {
  localized_cards?: Partial<Record<"en" | "ru", { name: string; subtitle: string; category: string }>>;
  id: number;
  name: string;
  slug: string;
  sku: string;
  display_sku?: string;
  manufacturer_part_number: string;
  short_description: string;
  card?: CatalogProductCardContent;
  price: string;
  old_price: string | null;
  on_sale: boolean;
  price_available: boolean;
  purchasable: boolean;
  is_new: boolean;
  is_featured: boolean;
  is_universal_fitment: boolean;
  in_stock: boolean;
  brand: CatalogBrandRef | null;
  category: CatalogCategoryRef;
  placement: string;
  placement_label?: string;
  side: string;
  side_label?: string;
  primary_image: CatalogImageAsset;
  compatibility: CatalogProductCompatibility | null;
  seo?: SeoPayload | null;
}

export interface CatalogFacetCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface CatalogFacetBrand {
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface CatalogFacetOption {
  value: string;
  label: string;
  count: number;
}

export interface CatalogFacets {
  categories: CatalogFacetCategory[];
  brands?: CatalogFacetBrand[];
  placements?: CatalogFacetOption[];
  sides?: CatalogFacetOption[];
  price: {
    min: string | null;
    max: string | null;
  };
}

export type CatalogVinContext = { make: string; model: string; year: string; variant: string };

export interface CatalogListResponse {
  vehicle_variant_label?: string | null;
  part_name?: string | null;
  count: number;
  next: string | null;
  previous: string | null;
  current_page: number;
  total_pages: number;
  page_size: number;
  results: CatalogProductListItem[];
  facets: CatalogFacets;
}

export interface CatalogCategoryItem {
  listing_seo?: ListingSeo;
  catalog_subtitle?: string | null;
  localized_names?: Partial<Record<"en" | "ru", string>>;
  available_locales?: Array<"en" | "ru">;
  indexable_locales?: Array<"en" | "ru">;
  ancestors?: Array<{ id: number; name: string; slug: string; url: string }>;
  id: number;
  name: string;
  slug: string;
  parent: number | null;
  sort_order: number;
  product_count: number;
  image?: CatalogImageAsset | null;
  seo?: SeoPayload | null;
}

export interface CatalogVehicleMake {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

export interface CatalogVehicleModel {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
  make: CatalogVehicleMake;
}

export interface CatalogVehicleEngine {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

export interface CatalogVehicleYear {
  year: number;
}

export interface CatalogVehicleSelection {
  make: string;
  model: string;
  year: string;
  engine: string;
}

export interface CatalogProductSpec {
  code?: "manufacturer" | "vehicle" | "generation" | "placement" | "side";
  key: string;
  value: string;
  sort_order: number;
}

export interface CatalogProductImage {
  id: number;
  alt_text: string;
  is_primary: boolean;
  sort_order: number;
  image: CatalogImageAsset;
}

export interface CatalogProductFitment {
  id: number;
  make: { id: number; name: string; slug: string };
  model: { id: number; name: string; slug: string };
  engine: { id: number; name: string; slug: string } | null;
  year_from: number;
  year_to: number;
  notes: string;
}

export interface CatalogProductDetail extends CatalogProductListItem {
  available_locales?: Array<"en" | "ru">;
  description: string;
  sku: string;
  display_sku?: string;
  stock_qty: number;
  status: string;
  images: CatalogProductImage[];
  specs: CatalogProductSpec[];
  fitments: CatalogProductFitment[];
  related_products: CatalogProductListItem[];
  created_at: string;
  updated_at: string;
  seo?: SeoPayload | null;
}

export interface CatalogFilterCategory {
  parent?: number | null;
  id: number;
  name: string;
  slug: string;
  count: number;
}

export interface CatalogProductCardData {
  id: number;
  slug: string;
  name: string;
  sku?: string;
  manufacturerPartNumber?: string;
  subtitle?: string;
  card?: CatalogProductCardContent;
  category?: string;
  brand?: string;
  placement?: string;
  side?: string;
  price: number;
  priceAvailable?: boolean;
  purchasable?: boolean;
  oldPrice?: number | null;
  image?: CatalogImageAsset | null;
  isNew?: boolean;
  inStock?: boolean;
  onSale?: boolean;
  isUniversalFitment?: boolean;
  compatibility?: CatalogProductCompatibility | null;
}

export interface CatalogProductSuggestion {
  id: number;
  slug: string;
  name: string;
  sku: string;
  display_sku?: string;
  manufacturer_part_number: string;
  price: string;
  price_available?: boolean;
  purchasable?: boolean;
  in_stock: boolean;
  brand: CatalogBrandRef | null;
  category: CatalogCategoryRef;
  primary_image: CatalogImageAsset;
  fitment_summary: string;
}


export type CatalogVinResult = {
  status: "matched";
  interest_token?: string;
  vehicle: { make: string; model: string; year: number; trim?: string; trim2?: string; series?: string; series2?: string; variant_label?: string };
  filters: Omit<CatalogVinContext, "variant"> & { variant?: string };
} | {
  status: "not_in_catalog" | "no_coverage";
  interest_token?: string;
  vehicle: { make: string; model: string; year: number; trim?: string; trim2?: string; series?: string; series2?: string; variant_label?: string };
} | { status: "invalid_vin" | "unrecognized" | "unavailable" };
