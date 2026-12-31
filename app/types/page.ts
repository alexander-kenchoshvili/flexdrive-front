import type { HomeLocale, HomeTranslations } from "~/utils/homeCopy";
export interface ImageAsset {
  desktop: string | null;
  mobile: string | null;
  tablet?: string | null;
}

export interface BlogMetaData {
  excerpt: string | null;
  read_time_minutes: number | null;
  author_name: string | null;
  author_role: string | null;
  category: string | null;
  tags: string[];
  status: string | null;
  published_at: string | null;
  is_featured: boolean;
  teaser_image: ImageAsset;
  cover_image: ImageAsset;
}

export interface SmartComponentConf {
  unicId: string;
  enabled: "0" | "1";
  componentName: string;
  useHeader: string;
  listLayout: string;
  singleLayout: string;
}

export interface CatalogCategoryLink {
  id: number;
  name: string;
  slug: string;
}

export interface VehiclePageLink {
  url: string;
  make_slug: string;
}

export interface VehicleModelCardData {
  id: number | string;
  name: string;
  slug: string;
  years?: number[];
  product_count: number;
  image_url?: string | null;
  catalog_url: string;
  url?: string | null;
}

export type ListingSeo = Partial<Record<"ka" | "en" | "ru", Pick<SeoPayload, "title" | "description">>>;

export interface VehicleModelCatalogContext {
  listing_seo?: ListingSeo;
  year?: number | null;
  part?: string;
  part_name?: string;
  localized_part_names?: Partial<Record<HomeLocale, string>>;
  category?: string;
  url: string;
  make: { id: number; name: string; slug: string };
  model: { id: number; name: string; slug: string };
  breadcrumbs: Array<{ name: string; url: string }>;
}

export interface VehicleMakePageData {
  listing_seo?: ListingSeo;
  make: { id: number; name: string; slug: string };
  url: string;
  catalog_url: string;
  models: VehicleModelCardData[];
  product_count: number;
  breadcrumbs: Array<{ name: string; url: string }>;
}

export interface ContentItemData {
  home_translations?: HomeTranslations;
  id: number;
  title: string | null;
  description: string | null;
  image: ImageAsset;
  slug: string | null;
  singlePageRoute: number | null;
  content_type: string | null;
  position?: number | null;
  icon_svg?: string | null;
  catalog_category?: CatalogCategoryLink | null;
  editor: string | null;
  created_at: string | null;
  updated_at?: string | null;
  blog_meta?: BlogMetaData | null;
  related_posts?: ContentItemData[] | null;
  vehicle_page?: VehiclePageLink | null;
  vehicle?: VehicleMakePageData | null;
}

export interface ContentData {
  id: number;
  name: string;
  listcount: number;
  list: ContentItemData[];
}

export interface SmartComponentData {
  listing_seo?: ListingSeo;
  home_translations?: HomeTranslations;
  displayLocale?: HomeLocale;
  vehicle?: VehicleMakePageData | null;
  vehicle_model?: VehicleModelCatalogContext | null;
  title?: string | null;
  subtitle?: string | null;
  buttonText?: string | null;
  image?: ImageAsset | null;
  contentData?: ContentData | null;
  created_at?: string | null;
  updated_at?: string | null;
  [key: string]: unknown;
}

export interface HeroBannerTranslation {
  title: string;
  subtitle: string;
  buttonText: string;
}

type HeroTranslations = Partial<Record<"ru" | "en", HeroBannerTranslation>>;

export interface HeroSlideData {
  translations?: HeroTranslations;
  id: number;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonUrl: string;
  image: ImageAsset;
}

export interface HeroSectionData extends SmartComponentData {
  translations?: HeroTranslations;
  slides?: HeroSlideData[];
  title: string | null;
  subtitle: string | null;
  buttonText: string | null;
  image: ImageAsset | null;
}

export interface SmartComponentPayload {
  conf: SmartComponentConf;
  data: SmartComponentData;
}

export type ComponentsMap = Record<string, SmartComponentPayload>;

export type SmartComponentRenderData = SmartComponentData & {
  conf: SmartComponentConf;
};

export interface SeoPayload {
  listing_seo?: ListingSeo;
  title?: string | null;
  description?: string | null;
  image?: string | null;
  noindex?: boolean;
   canonical?: string | null;
}

export interface CurrentContentResponse {
  secondary: ComponentsMap;
  seo: SeoPayload;
  canonical_path?: string | null;
}
