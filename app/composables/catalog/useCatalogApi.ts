import type {
  CatalogCategoryItem,
  CatalogListParams,
  CatalogListResponse,
  CatalogProductDetail,
  CatalogProductSuggestion,
  CatalogVehicleEngine,
  CatalogVinContext,
  CatalogVinResult,
  CatalogVehicleModel,
  CatalogVehicleYear,
} from "~/types/catalog";
import type { HomeLocale } from "~/utils/homeCopy";
import type { ProductTrace } from "~/utils/productRequestDiagnostics";
import { apiFetchRaw } from "~/composables/apiFetch";
import { useCatalogVehicleMakes } from "~/composables/catalog/useCatalogVehicleMakes";

const BOOL_PARAM_KEYS: Array<keyof CatalogListParams> = [
  "is_new",
  "is_featured",
  "in_stock",
  "on_sale",
];

const NUMBER_PARAM_KEYS: Array<keyof CatalogListParams> = [
  "page",
  "page_size",
  "year",
  "min_price",
  "max_price",
];

const toQueryValue = (value: unknown): string => {
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
};

const buildListQuery = (params: CatalogListParams = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([rawKey, rawValue]) => {
    if (rawValue === undefined || rawValue === null || rawValue === "") return;
    const key = rawKey as keyof CatalogListParams;

    if (BOOL_PARAM_KEYS.includes(key) && typeof rawValue !== "boolean") return;
    if (NUMBER_PARAM_KEYS.includes(key) && typeof rawValue !== "number") return;

    query.set(rawKey, toQueryValue(rawValue));
  });

  return query.toString();
};

const buildQuery = (
  params: Record<string, string | number | null | undefined> = {},
) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    query.set(key, String(value));
  });

  return query.toString();
};

// Numeric route parameters are IDs, including when a model has a numeric slug.
const findVehicle = <T extends { id: number; slug: string }>(items: T[], value: string | number) => {
  const key = String(value).trim();
  return /^\d+$/.test(key)
    ? items.find((item) => item.id === Number(key))
    : items.find((item) => item.slug === key);
};

export const usePreparedCatalogProduct = () =>
  useState<{ fullPath: string; product: CatalogProductDetail } | null>("prepared-catalog-product", () => null);

const catalogProductEndpoint = (slug: string, context?: CatalogVinContext, locale?: HomeLocale) => {
  const query = buildQuery({ ...context, locale });
  return `/catalog/products/${slug}/${query ? `?${query}` : ""}`;
};

export const prepareCatalogProduct = (
  slug: string,
  context: CatalogVinContext | undefined,
  locale: HomeLocale | undefined,
  signal: AbortSignal,
) => apiFetchRaw<CatalogProductDetail>(catalogProductEndpoint(slug, context, locale), { signal, timeout: 10000, retry: 0 });

const catalogReadOptions = (requestId?: string) => ({
  headers: requestId ? { "X-FlexDrive-Request-Id": requestId } : {},
  timeout: 10000,
  retry: 1,
  retryDelay: ({ options }: { options: { signal?: AbortSignal | null } }) => {
    // These reads have no caller signal. ofetch copies its internal timeout
    // signal into retries, so reset it before the next timer is created.
    delete options.signal;
    return 450 + Math.floor(Math.random() * 400);
  },
  // ofetch uses 500 when a network failure has no HTTP response.
  retryStatusCodes: [500, 502, 503, 504],
});

export const useCatalogApi = () => {
  const { getVehicleMakes } = useCatalogVehicleMakes();
  const getCatalogProducts = async (params: CatalogListParams = {}, requestId?: string, trace?: ProductTrace) => {
    const query = buildListQuery(params);
    const endpoint = query ? `/catalog/products/?${query}` : "/catalog/products/";
    return apiFetch<CatalogListResponse>(endpoint, catalogReadOptions(requestId), trace);
  };

  const getCatalogProductsRaw = async (params: CatalogListParams = {}, requestId?: string, trace?: ProductTrace) => {
    const query = buildListQuery(params);
    const endpoint = query ? `/catalog/products/?${query}` : "/catalog/products/";
    return apiFetchRaw<CatalogListResponse>(endpoint, catalogReadOptions(requestId), trace);
  };

  const getCatalogCategory = (slug: string, locale?: HomeLocale, trace?: ProductTrace) =>
    apiFetch<CatalogCategoryItem>(`/catalog/categories/${encodeURIComponent(slug)}/${locale ? `?locale=${locale}` : ""}`, catalogReadOptions(), trace);
  const getCatalogCategoryRaw = (slug: string, locale?: HomeLocale, trace?: ProductTrace) =>
    apiFetchRaw<CatalogCategoryItem>(`/catalog/categories/${encodeURIComponent(slug)}/${locale ? `?locale=${locale}` : ""}`, catalogReadOptions(), trace);

  const getCatalogCategories = async (includeEmpty = false, locale?: HomeLocale) => {
    const query = buildQuery({ include_empty: includeEmpty ? "true" : undefined, locale });
    return apiFetch<CatalogCategoryItem[]>(query ? `/catalog/categories/?${query}` : "/catalog/categories/");
  };

  const getCatalogCategoriesRaw = async (includeEmpty = false, locale?: HomeLocale) => {
    const query = buildQuery({ include_empty: includeEmpty ? "true" : undefined, locale });
    return apiFetchRaw<CatalogCategoryItem[]>(query ? `/catalog/categories/?${query}` : "/catalog/categories/");
  };

  const getMakeOptions = async (make: string | number) => {
    // Join the initial request on deep links. Keep the dedicated endpoints as
    // fallback for old servers, unknown route values and failed make requests.
    const makes = await getVehicleMakes().catch(() => []);
    return findVehicle(makes, make);
  };

  const getVehicleModels = async (make: string | number) => {
    const options = await getMakeOptions(make);
    if (options?.models) {
      const parent = { id: options.id, name: options.name, slug: options.slug, sort_order: options.sort_order };
      return options.models.map(({ id, name, slug, sort_order }) => ({
        id, name, slug, sort_order, make: parent,
      }));
    }
    const query = buildQuery({ make });
    return apiFetchRaw<CatalogVehicleModel[]>(
      `/catalog/vehicles/models/?${query}`,
    );
  };

  const getVehicleYears = async (
    make: string | number,
    model?: string | number,
  ) => {
    const options = await getMakeOptions(make);
    if (options?.models) {
      const years = model === undefined || model === ""
        ? [...new Set(options.models.flatMap((item) => item.years))].sort((a, b) => a - b)
        : findVehicle(options.models, model)?.years;
      if (years) return years.map((year) => ({ year }));
    }
    const query = buildQuery({ make, model });
    return apiFetchRaw<CatalogVehicleYear[]>(
      `/catalog/vehicles/years/?${query}`,
    );
  };

  const getVehicleEngines = async (
    make: string | number,
    model: string | number,
    year: number,
  ) => {
    const query = buildQuery({ make, model, year });
    return apiFetchRaw<CatalogVehicleEngine[]>(
      `/catalog/vehicles/engines/?${query}`,
    );
  };

  const getCatalogProductSuggestions = async (query: string, filters: Pick<CatalogListParams, "make" | "model" | "year" | "variant" | "categories" | "locale"> = {}) => {
    const normalizedQuery = query.trim();
    const endpoint = normalizedQuery
      ? `/catalog/products/suggestions/?${buildListQuery({ ...filters, q: normalizedQuery })}`
      : "/catalog/products/suggestions/";

    return apiFetchRaw<CatalogProductSuggestion[]>(endpoint);
  };

  const getCatalogProduct = async (
    slug: string, context?: CatalogVinContext, locale?: HomeLocale, requestId?: string, trace?: ProductTrace,
  ) => {
    return apiFetch<CatalogProductDetail>(catalogProductEndpoint(slug, context, locale), catalogReadOptions(requestId), trace);
  };

  // Event-driven POST: VIN is not a search URL, SSR payload or analytics term.
  const decodeVehicleVin = (vin: string, signal?: AbortSignal) =>
    apiFetchRaw<CatalogVinResult>("/catalog/vehicles/vin/", {
      method: "POST", body: { vin }, signal, timeout: 12000, retry: 0,
    });

  return {
    decodeVehicleVin,
    getCatalogProducts,
    getCatalogProductsRaw,
    getCatalogCategories,
    getCatalogCategory,
    getCatalogCategoryRaw,
    getCatalogCategoriesRaw,
    getVehicleMakes,
    getVehicleModels,
    getVehicleYears,
    getVehicleEngines,
    getCatalogProductSuggestions,
    getCatalogProduct,
  };
};
