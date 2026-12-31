<script setup lang="ts">
import { vehicleCopy, vehicleLocale, vehicleLocalePath, vehicleSourcePath } from "~/utils/vehicleLocale";
import { catalogCopy } from "~/utils/catalogCopy";
import { enabledStorefrontLocales, uiText } from "~/utils/uiLocale";
import { catalogLocale, catalogLocalePath, catalogSourcePath } from "~/utils/catalogLocale";
import { markPagePending, markPageReady } from "~/utils/pageScrollCoordinator";
import { useMediaQuery } from "@vueuse/core";
import type { LocationQuery, LocationQueryValue } from "vue-router";
import AppBreadcrumbs from "~/components/common/AppBreadcrumbs.vue";
import { captureException } from "@sentry/nuxt";
import { createProductTrace } from "~/utils/productRequestDiagnostics";
import { publicPageError } from "~/utils/publicPageError";
import AppPagination from "~/components/common/AppPagination.vue";
import { useIndexingPolicy } from "~/composables/useIndexingPolicy";
import { useCatalogApi } from "~/composables/catalog/useCatalogApi";
import { useVehicleInterestTracking } from "~/composables/catalog/useVehicleInterestTracking";
import { useCatalogSearchText } from "~/composables/catalog/useCatalogSearchText";
import { useCatalogSearchAnalytics } from "~/composables/catalog/useCatalogSearchAnalytics";
import { languageAlternateLinks, localizedCanonical } from "~/utils/seoIndexing";
import { categoryMetadata, resolveCmsCollectionSeoPolicy, vehicleMetadata } from "~/utils/cmsCollectionSeo";
import {
  buildCatalogCategoryPath,
  getCatalogCategorySlugFromPath,
} from "~/utils/routePaths";
import { buildBreadcrumbStructuredData, serializeStructuredData } from "~/utils/structuredData";
import type { SmartComponentData } from "~/types/page";
import type {
  CatalogCategoryItem,
  CatalogFacetBrand,
  CatalogFacetOption,
  CatalogFilterCategory,
  CatalogListParams,
  CatalogListResponse,
  CatalogProductCardData,
  CatalogSort,
  CatalogVehicleEngine,
  CatalogVehicleMake,
  CatalogVehicleModel,
  CatalogVehicleSelection,
  CatalogVehicleYear,
  CatalogVinContext,
} from "~/types/catalog";
import CatalogFilters from "./parts/CatalogFilters.vue";
import CatalogMobileFilterSheet from "./parts/CatalogMobileFilterSheet.vue";
import CatalogMobileToolbar from "./parts/CatalogMobileToolbar.vue";
import CatalogToolbar from "./parts/CatalogToolbar.vue";
import ProductGrid from "./parts/ProductGrid.vue";

type CatalogSortOption = {
  label: string;
  value: CatalogSort;
  disabled?: boolean;
};
type CatalogActiveFilterKey =
  | "part"
  | "vehicle"
  | "category"
  | `category:${string}`
  | "brand"
  | "placement"
  | "side"
  | "price"
  | "in_stock"
  | "on_sale";
type CatalogActiveFilter = {
  key: CatalogActiveFilterKey;
  label: string;
  value?: string;
};

const props = defineProps<{
  data?: SmartComponentData;
}>();

const route = useRoute();
const locale = computed(() => catalogLocale(route.path) ?? (props.data?.vehicle_model ? vehicleLocale(route.path) : undefined));
const localizedPath = (path: string) => catalogLocalePath(path, locale.value);
const copy = computed(() => catalogCopy[locale.value ?? "ka"]);
const previewAvailability = useState<{ path: string; locales: string[] } | null>("catalog-preview-availability", () => null);
const modelContext = computed(() => props.data?.vehicle_model);
const onModelPage = computed(() => Boolean(modelContext.value && vehicleSourcePath(route.path) === modelContext.value.url));
const router = useRouter();
const config = useRuntimeConfig();
const {
  getCatalogProducts,
  getCatalogProductsRaw,
  getCatalogCategories,
  getCatalogCategoriesRaw,
  getCatalogCategory,
  getCatalogCategoryRaw,
  getVehicleMakes,
  getVehicleModels,
  getVehicleYears,
  getVehicleEngines,
} = useCatalogApi();
const { captureSearch, recordSearchResults } = useCatalogSearchAnalytics();
const vehicleInterest = useVehicleInterestTracking();
let loadedSearch: { snapshot: ReturnType<typeof captureSearch>; count: number } | null = null;

const PAGE_SIZE = 15;
const SORT_VALUES: CatalogSort[] = [
  "recommended",
  "newest",
  "oldest",
  "price_asc",
  "price_desc",
  "name_asc",
  "name_desc",
];
const sortOptions = computed<CatalogSortOption[]>(() => [
  { value: "recommended", label: copy.value.recommended },
  { value: "newest", label: copy.value.newest },
  { value: "price_asc", label: copy.value.priceAsc },
  { value: "price_desc", label: copy.value.priceDesc },
]);
const PLACEMENT_LABELS: Record<string, string> = {
  front: "წინა",
  rear: "უკანა",
  upper: "ზედა",
  lower: "ქვედა",
  inner: "შიდა",
  outer: "გარე",
};
const SIDE_LABELS: Record<string, string> = {
  left: "მარცხენა",
  right: "მარჯვენა",
  both: "ორივე",
  center: "ცენტრი",
};

const productsResponse = ref<CatalogListResponse | null>(null);
const categoriesResponse = ref<CatalogCategoryItem[]>([]);
const vehicleMakesResponse = ref<CatalogVehicleMake[]>([]);
const vehicleModelsResponse = ref<CatalogVehicleModel[]>([]);
const vehicleYearsResponse = ref<CatalogVehicleYear[]>([]);
const vehicleEnginesResponse = ref<CatalogVehicleEngine[]>([]);

const productsPending = ref(false);
const categoriesPending = ref(false);
const vehicleOptionsPending = ref(false);
const desktopVehicleUpdatePending = ref(false);
const catalogRoutePending = ref(false);
const desktopFiltersDisabled = computed(() =>
  productsPending.value || desktopVehicleUpdatePending.value || catalogRoutePending.value,
);
// Models and years don't depend on the product grid or its facets.
const canRefineVehicle = computed(() =>
  productsPending.value && !desktopVehicleUpdatePending.value && !vehicleOptionsPending.value,
);
const vehicleMakesPending = ref(false);
const vehicleMakesError = ref<unknown>(null);
let catalogDisposed = false;
onBeforeUnmount(() => { catalogDisposed = true; });

const productsError = ref<unknown>(null);
const invalidFilter = ref("");
const validationFields = ["q", "min_price", "max_price", "categories", "category", "make", "model",
  "year", "engine", "variant", "placement", "side", "brand", "ordering", "part"] as const;

function rejectedFilter(error: unknown, params: CatalogListParams) {
  // useAsyncData wraps ofetch errors. Only treat field-specific API validation as user input.
  let current = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const e = current as { cause?: unknown; statusCode?: number; status?: number; data?: unknown;
      response?: { status?: number; _data?: unknown } };
    const body = e.response?._data ?? e.data;
    if ((e.response?.status ?? e.statusCode ?? e.status) === 400 && body && typeof body === "object") {
      return validationFields.find(field => params[field] != null && Object.hasOwn(body, field));
    }
    current = e.cause;
  }
}

function showInvalidFilter(field: string) {
  productsPending.value = false;
  productsResponse.value = null;
  loadedSearch = null;
  invalidFilter.value = field;
}
const categoriesError = ref<unknown>(null);
const vehicleOptionsError = ref<unknown>(null);
const latestProductsRequestId = ref(0);
const latestCategoriesRequestId = ref(0);
const latestVehicleOptionsRequestId = ref(0);
const hasInitialized = ref(false);

const selectedSort = ref<CatalogSort>("recommended");
const searchQuery = ref("");
const searchDraft = useCatalogSearchText();
const selectedCategoryId = ref<number | null>(null);
const selectedCategorySlug = ref<string | null>(null);
const selectedCategorySlugs = ref<string[]>([]);
const selectedPart = ref("");
const selectedPartLabel = computed(() => {
  const context = modelContext.value;
  if (context && context.part === selectedPart.value) {
    if (locale.value && context.localized_part_names?.[locale.value]) return context.localized_part_names[locale.value];
    if (context.part_name) return context.part_name;
  }
  return productsResponse.value?.part_name || copy.value.part;
});
const selectedBrand = ref("");
const selectedPlacement = ref("");
const selectedSide = ref("");
const selectedInStock = ref(false);
const selectedOnSale = ref(false);
const selectedVehicleMake = ref("");
const selectedVehicleModel = ref("");
const selectedVehicleYear = ref("");
const selectedVehicleEngine = ref("");
const selectedVehicleVariant = ref("");
const draftVehicleMake = ref("");
const draftVehicleModel = ref("");
const draftVehicleYear = ref("");
const draftVehicleEngine = ref("");
const minPrice = ref("");
const maxPrice = ref("");
const currentPage = ref(1);
const routeCategory = ref<CatalogCategoryItem | null>(null);
let categoryDetailRevision = 0;
const isDesktopCatalogLayout = useMediaQuery("(min-width: 1024px)");
const isMobileFilterSheetOpen = ref(false);
const hasHydrated = ref(false);
const resultsStartRef = ref<HTMLElement | null>(null);
const normalizedSearchQuery = computed(() => searchQuery.value.trim());
const hasActiveSearch = computed(() => Boolean(normalizedSearchQuery.value));
const draftVehicle = computed<CatalogVehicleSelection>(() => ({
  make: draftVehicleMake.value,
  model: draftVehicleModel.value,
  year: draftVehicleYear.value,
  engine: draftVehicleEngine.value,
}));
const selectedVehicleYearNumber = computed(() => {
  if (!selectedVehicleYear.value) return null;
  const parsed = Number(selectedVehicleYear.value);
  return Number.isInteger(parsed) ? parsed : null;
});
const hasActiveVehicleFilter = computed(() =>
  Boolean(selectedVehicleMake.value),
);
const hasInvalidDraftVehicle = computed(
  () =>
    Boolean(draftVehicleModel.value && !draftVehicleMake.value) ||
    Boolean(draftVehicleYear.value && !draftVehicleMake.value) ||
    Boolean(
      draftVehicleEngine.value &&
        (!draftVehicleMake.value ||
          !draftVehicleModel.value ||
          !draftVehicleYear.value),
    ),
);

const normalizeUrl = (value: string) => value.replace(/\/+$/, "");
const title = computed(() => {
  if (onModelPage.value && modelContext.value && locale.value) {
    const model = modelContext.value;
    return props.data?.home_translations?.[locale.value]?.title
      || vehicleCopy[locale.value].modelTitle.replace("{name}", model.make.name + " " + model.model.name);
  }
  return (onModelPage.value ? props.data?.title as string : selectedCategory.value?.name)
    || (locale.value ? copy.value.catalog : (props.data?.title as string)) || copy.value.catalog;
});
const subtitle = computed(
  () =>
    (onModelPage.value && locale.value
      ? props.data?.home_translations?.[locale.value]?.subtitle || vehicleCopy[locale.value].modelSubtitle
      : locale.value ? copy.value.catalogSubtitle : (props.data?.subtitle as string)) ||
    copy.value.catalogSubtitle,
);
const pageSubtitle = computed(() => {
  if (hasActiveSearch.value) {
    return copy.value.searchDescription.replace("{query}", normalizedSearchQuery.value);
  }

  if (onModelPage.value) return subtitle.value;
  const category = selectedCategory.value;
  return (category?.catalog_subtitle ?? category?.seo?.description) || subtitle.value;
});

const findCategoryByValue = (value: string) => categoriesResponse.value.find(
  (category) => category.slug === value || String(category.id) === value,
);

const selectedCategoryLabel = computed(() => {
  if (selectedCategorySlugs.value.length) {
    return selectedCategorySlugs.value.map((value) => findCategoryByValue(value)?.name || value).join(", ");
  }
  if (!selectedCategorySlug.value) {
    return "";
  }

  return (
    categoriesResponse.value.find(
      (category) => category.slug === selectedCategorySlug.value,
    )?.name || ""
  );
});
const resolveFacetLabel = (
  options: CatalogFacetOption[],
  value: string,
  fallbackLabels: Record<string, string> = {},
) =>
  options.find((option) => option.value === value)?.label ||
  fallbackLabels[value] ||
  value;
const toPlacementLabel = (value: string, fallback = "") =>
  (locale.value ? fallback : PLACEMENT_LABELS[value]) || fallback || value;
const toSideLabel = (value: string, fallback = "") =>
  (locale.value ? fallback : SIDE_LABELS[value]) || fallback || value;
const selectedBrandLabel = computed(() => {
  if (!selectedBrand.value) return "";
  return (
    productsResponse.value?.facets?.brands?.find(
      (brand) => brand.slug === selectedBrand.value || String(brand.id) === selectedBrand.value,
    )?.name || selectedBrand.value
  );
});
const selectedPlacementLabel = computed(() => {
  if (!selectedPlacement.value) return "";
  return resolveFacetLabel(
    mappedPlacementOptions.value,
    selectedPlacement.value,
    PLACEMENT_LABELS,
  );
});
const selectedSideLabel = computed(() => {
  if (!selectedSide.value) return "";
  return resolveFacetLabel(mappedSideOptions.value, selectedSide.value, SIDE_LABELS);
});
const vehicleMakeLabel = computed(() => {
  if (!selectedVehicleMake.value) return "";
  return (
    vehicleMakesResponse.value.find(
      (make) => make.slug === selectedVehicleMake.value,
    )?.name || selectedVehicleMake.value
  );
});
const vehicleModelLabel = computed(() => {
  if (!selectedVehicleModel.value) return "";
  return (
    vehicleModelsResponse.value.find(
      (model) => model.slug === selectedVehicleModel.value,
    )?.name || selectedVehicleModel.value
  );
});
const vehicleEngineLabel = computed(() => {
  if (!selectedVehicleEngine.value) return "";

  if (!hasHydrated.value) {
    return selectedVehicleEngine.value;
  }

  return (
    vehicleEnginesResponse.value.find(
      (engine) => engine.slug === selectedVehicleEngine.value,
    )?.name || selectedVehicleEngine.value
  );
});
const selectedVinContext = computed<CatalogVinContext | undefined>(() => {
  const make = selectedVehicleMake.value;
  const model = selectedVehicleModel.value;
  const year = selectedVehicleYear.value;
  const variant = selectedVehicleVariant.value;
  return make && model && year && variant ? { make, model, year, variant } : undefined;
});
const loadedVinContext = ref("");
const selectedVinKey = computed(() => JSON.stringify(selectedVinContext.value ?? null));
const displayedVinContext = computed(() =>
  loadedVinContext.value === selectedVinKey.value ? selectedVinContext.value : undefined,
);
const selectedVehicleLabel = computed(() => {
  if (!hasActiveVehicleFilter.value) return "";

  const vehicle = selectedVinContext.value
    ? [[vehicleMakeLabel.value, vehicleModelLabel.value].filter(Boolean).join(" ")]
    : [vehicleMakeLabel.value, vehicleModelLabel.value];
  return [
    ...vehicle,
    selectedVehicleYear.value,
    vehicleEngineLabel.value,
    displayedVinContext.value && productsResponse.value?.vehicle_variant_label,
  ].filter(Boolean).join(" · ");
});
const draftVehicleEngineDisplayValue = computed(() =>
  !hasHydrated.value && draftVehicleEngine.value ? draftVehicleEngine.value : "",
);
const showVehicleOptionsError = computed(
  () => hasHydrated.value && Boolean(vehicleOptionsError.value || vehicleMakesError.value),
);

const selectedCategory = computed(
  () =>
    (routeCategory.value?.slug === selectedCategorySlug.value ? routeCategory.value : null) ||
    categoriesResponse.value.find(
      (category) => category.slug === selectedCategorySlug.value,
    ) || null,
);
const selectedCategorySeo = computed(() => selectedCategory.value?.seo || null);
const collectionSeoPolicy = computed(() =>
  resolveCmsCollectionSeoPolicy(route.path || "/", route.query, onModelPage.value),
);
const hasCollectionQuery = computed(
  () => Object.keys(route.query || {}).length > 0,
);
const categoryCanonicalPath = computed(() => {
  if (onModelPage.value || hasCollectionQuery.value) {
    return collectionSeoPolicy.value?.canonicalPath || route.path || "/catalog";
  }

  return selectedCategorySeo.value?.canonical || route.path || "/catalog";
});
const siteUrl = computed(() =>
  normalizeUrl(String(config.public.siteUrl || "https://localhost:3000")),
);
const categoryCanonicalUrl = computed(() => localizedCanonical(siteUrl.value, categoryCanonicalPath.value, locale.value));
const listingSeo = computed(() => {
  if (onModelPage.value && modelContext.value) return vehicleMetadata(modelContext.value, locale.value);
  if (selectedCategory.value) return categoryMetadata(selectedCategory.value, locale.value);
  return props.data?.listing_seo?.[locale.value ?? "ka"];
});
const categorySeoTitle = computed(() => {
  const base = listingSeo.value?.title;
  if (currentPage.value > 1) return `${base?.replace(/\s*\|\s*FlexDrive$/i, "") || title.value} - ${copy.value.page} ${currentPage.value}`;
  return base || (locale.value && !onModelPage.value ? title.value : undefined);
});
const categorySeoDescription = computed(() => listingSeo.value?.description);
const indexableCategoryLocales = computed(() => selectedCategory.value?.indexable_locales ?? []);
const categoryNoindex = computed(() => Boolean(selectedCategory.value && (
  selectedCategorySeo.value?.noindex || selectedCategory.value.product_count === 0
  || (locale.value && !indexableCategoryLocales.value.includes(locale.value))
)));
const { robots: categoryRobots } = useIndexingPolicy({ pageNoindex: categoryNoindex });
const breadcrumbSchema = computed(() =>
  buildBreadcrumbStructuredData({
    items: breadcrumbItems.value,
    siteUrl: siteUrl.value,
    currentPath: categoryCanonicalPath.value,
  }),
);

const breadcrumbItems = computed(() => {
  if (onModelPage.value && modelContext.value) {
    return modelContext.value.breadcrumbs.map((item, index, items) => ({
      label: item.url === "/" ? copy.value.home : item.url === "/catalog" ? copy.value.catalog
        : locale.value && item.url.startsWith("/parts/")
          ? (index === items.length - 1 ? title.value : modelContext.value?.localized_part_names?.[locale.value] ?? item.name)
          : item.name,
      ...(index < items.length - 1 ? { to: vehicleLocalePath(item.url, locale.value) } : {}),
    }));
  }
  const items: Array<{ label: string; to?: string }> = [
    { label: copy.value.home, to: locale.value ? `/${locale.value}` : "/" },
    { label: copy.value.catalog, to: localizedPath("/catalog") },
  ];

  for (const ancestor of selectedCategory.value?.ancestors || []) {
    items.push({ label: ancestor.name, to: localizedPath(buildCatalogCategoryPath(ancestor.slug)) });
  }
  if (selectedCategoryLabel.value) {
    items.push({ label: selectedCategoryLabel.value });
  }

  return items;
});

const resultCount = computed(() => productsResponse.value?.count ?? 0);
const totalPages = computed(() => productsResponse.value?.total_pages ?? 1);
const hasActiveFilterSelection = computed(
  () =>
    selectedCategorySlug.value !== null ||
    selectedCategoryId.value !== null ||
    selectedCategorySlugs.value.length > 0 ||
    hasActiveVehicleFilter.value ||
    Boolean(selectedPart.value) ||
    Boolean(selectedBrand.value) ||
    Boolean(selectedPlacement.value) ||
    Boolean(selectedSide.value) ||
    selectedInStock.value ||
    selectedOnSale.value ||
    Boolean(minPrice.value.trim()) ||
    Boolean(maxPrice.value.trim()),
);
const hasActiveMobileSheetControls = computed(
  () => hasActiveFilterSelection.value || selectedSort.value !== "recommended",
);
const hasCatalogControlsApplied = computed(
  () =>
    hasActiveSearch.value ||
    selectedSort.value !== "recommended" ||
    hasActiveFilterSelection.value,
);
const emptyStateTitle = computed(() =>
  hasActiveSearch.value
    ? copy.value.noneMatch
    : copy.value.empty,
);
const emptyStateDescription = computed(() => {
  if (hasActiveSearch.value) {
    return copy.value.noSearchResults.replace("{query}", normalizedSearchQuery.value);
  }

  if (hasCatalogControlsApplied.value) {
    return copy.value.noFilterMatches;
  }

  return "";
});

const mappedProducts = computed<CatalogProductCardData[]>(() => {
  const items = productsResponse.value?.results ?? [];
  return items.map((item) => ({
    id: item.id,
    slug: item.slug,
    name: item.name,
    sku: item.sku,
    manufacturerPartNumber: item.manufacturer_part_number,
    subtitle: item.short_description,
    card: item.card,
    category: item.category?.name,
    brand: item.brand?.name,
    placement: item.placement_label || (item.placement ? toPlacementLabel(item.placement) : ""),
    side: item.side_label || (item.side ? toSideLabel(item.side) : ""),
    price: Number(item.price),
    priceAvailable: item.price_available,
    purchasable: item.purchasable,
    oldPrice: item.old_price ? Number(item.old_price) : null,
    image: item.primary_image,
    isNew: item.is_new,
    inStock: item.in_stock,
    onSale: item.on_sale,
    isUniversalFitment: item.is_universal_fitment,
    compatibility: item.compatibility,
  }));
});

const mappedCategories = computed<CatalogFilterCategory[]>(() => {
  if (categoriesResponse.value.length) {
    return categoriesResponse.value.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      count: category.product_count,
      parent: category.parent,
    }));
  }

  const fallback = productsResponse.value?.facets?.categories ?? [];
  return fallback.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    count: category.count,
  }));
});
const mappedBrands = computed<CatalogFacetBrand[]>(
  () => productsResponse.value?.facets?.brands ?? [],
);
const mappedPlacementOptions = computed<CatalogFacetOption[]>(() =>
  (productsResponse.value?.facets?.placements ?? []).map((option) => ({
    ...option,
    label: toPlacementLabel(option.value, option.label),
  })),
);
const mappedSideOptions = computed<CatalogFacetOption[]>(() =>
  (productsResponse.value?.facets?.sides ?? []).map((option) => ({
    ...option,
    label: toSideLabel(option.value, option.label),
  })),
);
const activeFilterChips = computed<CatalogActiveFilter[]>(() => {
  const chips: CatalogActiveFilter[] = [];
  if (selectedPart.value) chips.push({ key: "part", label: copy.value.part, value: selectedPartLabel.value });

  if (selectedVehicleLabel.value) {
    chips.push({
      key: "vehicle",
      label: copy.value.vehicle,
      value: selectedVehicleLabel.value,
    });
  }

  if (selectedCategorySlugs.value.length) {
    for (const value of selectedCategorySlugs.value) {
      chips.push({
        key: `category:${value}`,
        label: findCategoryByValue(value)?.name || value,
      });
    }
  } else if (selectedCategoryLabel.value) {
    chips.push({ key: "category", label: selectedCategoryLabel.value });
  }

  if (selectedBrandLabel.value) {
    chips.push({
      key: "brand",
      label: copy.value.brand,
      value: selectedBrandLabel.value,
    });
  }

  if (selectedPlacementLabel.value) {
    chips.push({
      key: "placement",
      label: copy.value.position,
      value: selectedPlacementLabel.value,
    });
  }

  if (selectedSideLabel.value) {
    chips.push({
      key: "side",
      label: copy.value.side,
      value: selectedSideLabel.value,
    });
  }

  if (minPrice.value.trim() || maxPrice.value.trim()) {
    chips.push({
      key: "price",
      label: copy.value.price,
      value: `${minPrice.value.trim() || "0"} - ${
        maxPrice.value.trim() || "..."
      } GEL`,
    });
  }

  if (selectedInStock.value) {
    chips.push({ key: "in_stock", label: copy.value.inStock });
  }

  if (selectedOnSale.value) {
    chips.push({ key: "on_sale", label: copy.value.sale });
  }


  return chips;
});

const hasError = computed(() =>
  Boolean(productsError.value || categoriesError.value),
);
const isLoading = computed(
  () => productsPending.value || categoriesPending.value,
);
const hasCatalogData = computed(() => productsResponse.value !== null);
const isInitialLoading = computed(
  () => !hasInitialized.value && isLoading.value,
);
const hasBlockingError = computed(
  () => !isInitialLoading.value && hasError.value && !hasCatalogData.value,
);
const hasNonBlockingError = computed(
  () => !isInitialLoading.value && hasError.value && hasCatalogData.value,
);
const isRefreshingProducts = computed(
  () => hasInitialized.value && productsPending.value,
);

const firstQueryValue = (
  value: LocationQueryValue | LocationQueryValue[] | undefined,
): string | undefined => {
  if (Array.isArray(value)) return value[0] ?? undefined;
  return value ?? undefined;
};

const toPositiveIntOrNull = (value: string | undefined): number | null => {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
};

const toSortValue = (value: string | undefined): CatalogSort => {
  if (!value) return "recommended";
  return SORT_VALUES.includes(value as CatalogSort)
    ? (value as CatalogSort)
    : "recommended";
};

const toNumericString = (value: string | undefined): string => {
  if (!value) return "";
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return "";
  return String(parsed);
};

const toOptionalNumber = (value: string): number | undefined => {
  const normalized = value.trim();
  if (!normalized) return undefined;

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
};
const toCleanQueryString = (value: string | undefined): string =>
  (value || "").trim();
const toBooleanFromQuery = (value: string | undefined): boolean => {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};
const toYearString = (value: string | undefined): string => {
  if (!value) return "";
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) return "";
  return String(parsed);
};
const hasVehicleSelection = (vehicle: CatalogVehicleSelection) =>
  Boolean(vehicle.make || vehicle.model || vehicle.year || vehicle.engine);
const normalizeVehicleSelection = (
  vehicle: CatalogVehicleSelection,
): CatalogVehicleSelection => {
  if (!vehicle.make) {
    return { make: "", model: "", year: "", engine: "" };
  }

  if (!vehicle.model || !vehicle.year) {
    return { ...vehicle, engine: "" };
  }

  return vehicle;
};
const isVehicleSelectionValid = (vehicle: CatalogVehicleSelection) => {
  if (!hasVehicleSelection(vehicle)) return true;
  if (!vehicle.make) return false;
  if (vehicle.engine && (!vehicle.model || !vehicle.year)) return false;
  return true;
};
const readVehicleSelectionFromQuery = (
  query: LocationQuery,
): CatalogVehicleSelection =>
  normalizeVehicleSelection({
    make: onModelPage.value ? modelContext.value!.make.slug : toCleanQueryString(firstQueryValue(query.make)),
    model: onModelPage.value ? modelContext.value!.model.slug : toCleanQueryString(firstQueryValue(query.model)),
    year: toYearString(firstQueryValue(query.year) || (onModelPage.value && modelContext.value?.year ? String(modelContext.value.year) : undefined)),
    engine: toCleanQueryString(firstQueryValue(query.engine)),
  });
const hasVehicleRouteChanged = (query: LocationQuery) => {
  const routeVehicle = readVehicleSelectionFromQuery(query);
  return (
    routeVehicle.make !== selectedVehicleMake.value ||
    routeVehicle.model !== selectedVehicleModel.value ||
    routeVehicle.year !== selectedVehicleYear.value ||
    routeVehicle.engine !== selectedVehicleEngine.value ||
    toCleanQueryString(firstQueryValue(query.variant)) !== selectedVehicleVariant.value
  );
};
const syncDraftVehicleFromApplied = () => {
  draftVehicleMake.value = selectedVehicleMake.value;
  draftVehicleModel.value = selectedVehicleModel.value;
  draftVehicleYear.value = selectedVehicleYear.value;
  draftVehicleEngine.value = selectedVehicleEngine.value;
};
const clearAppliedVehicleFilter = () => {
  selectedVehicleVariant.value = "";
  selectedVehicleMake.value = "";
  selectedVehicleModel.value = "";
  selectedVehicleYear.value = "";
  selectedVehicleEngine.value = "";
};
const clearDraftVehicleFilter = () => {
  draftVehicleMake.value = "";
  draftVehicleModel.value = "";
  draftVehicleYear.value = "";
  draftVehicleEngine.value = "";
};
const applyVehicleSelection = (vehicle: CatalogVehicleSelection) => {
  const normalizedVehicle = normalizeVehicleSelection(vehicle);

  if (!hasVehicleSelection(normalizedVehicle)) {
    clearAppliedVehicleFilter();
    return;
  }

  if (!isVehicleSelectionValid(normalizedVehicle)) return;

  if ([normalizedVehicle.make, normalizedVehicle.model, normalizedVehicle.year, normalizedVehicle.engine].join("|")
    !== [selectedVehicleMake.value, selectedVehicleModel.value, selectedVehicleYear.value, selectedVehicleEngine.value].join("|")) {
    selectedVehicleVariant.value = "";
  }
  selectedVehicleMake.value = normalizedVehicle.make;
  selectedVehicleModel.value = normalizedVehicle.model;
  selectedVehicleYear.value = normalizedVehicle.year;
  selectedVehicleEngine.value = normalizedVehicle.engine;
};

const syncSelectedCategoryFromRoute = (query: LocationQuery) => {
  const categorySlugFromPath = getCatalogCategorySlugFromPath(
    route.path || "/",
  );
  const categoryQueryValue = firstQueryValue(query.category) || (onModelPage.value ? modelContext.value?.category : undefined);
  selectedCategorySlugs.value = categorySlugFromPath ? [] : [...new Set((firstQueryValue(query.categories) || "").split(",").filter(Boolean))];
  if (selectedCategorySlugs.value.length) {
    selectedCategoryId.value = null;
    selectedCategorySlug.value = null;
    return;
  }

  if (categorySlugFromPath) {
    selectedCategorySlug.value = categorySlugFromPath;
    selectedCategoryId.value =
      categoriesResponse.value.find(
        (category) => category.slug === categorySlugFromPath,
      )?.id || null;
    return;
  }

  const categoryIdFromQuery = toPositiveIntOrNull(categoryQueryValue);
  if (categoryIdFromQuery) {
    selectedCategoryId.value = categoryIdFromQuery;
    selectedCategorySlug.value =
      categoriesResponse.value.find(
        (category) => category.id === categoryIdFromQuery,
      )?.slug || null;
    return;
  }

  selectedCategorySlug.value = categoryQueryValue || null;
  selectedCategoryId.value =
    categoriesResponse.value.find(
      (category) => category.slug === selectedCategorySlug.value,
    )?.id || null;
};

const syncControlsFromRoute = (
  query: LocationQuery,
  options?: { syncVehicleDraft?: boolean },
) => {
  selectedPart.value = (onModelPage.value ? modelContext.value?.part : undefined) || firstQueryValue(query.part) || "";
  searchQuery.value = firstQueryValue(query.q) || "";
  selectedSort.value = toSortValue(firstQueryValue(query.ordering));
  minPrice.value = toNumericString(firstQueryValue(query.min_price));
  maxPrice.value = toNumericString(firstQueryValue(query.max_price));
  selectedBrand.value = toCleanQueryString(firstQueryValue(query.brand));
  selectedPlacement.value = toCleanQueryString(firstQueryValue(query.placement));
  selectedSide.value = toCleanQueryString(firstQueryValue(query.side));
  selectedInStock.value = toBooleanFromQuery(firstQueryValue(query.in_stock));
  selectedOnSale.value = toBooleanFromQuery(firstQueryValue(query.on_sale));

  const routeVehicle = readVehicleSelectionFromQuery(query);
  selectedVehicleMake.value = routeVehicle.make;
  selectedVehicleModel.value = routeVehicle.model;
  selectedVehicleYear.value = routeVehicle.year;
  selectedVehicleEngine.value = routeVehicle.engine;
  selectedVehicleVariant.value = routeVehicle.make && routeVehicle.model && routeVehicle.year ? toCleanQueryString(firstQueryValue(query.variant)) : "";

  if (options?.syncVehicleDraft) {
    syncDraftVehicleFromApplied();
  }

  currentPage.value = toPositiveIntOrNull(firstQueryValue(query.page)) ?? 1;
  syncSelectedCategoryFromRoute(query);
};

const setSelectedCategoryId = (value: number | null) => {
  selectedCategorySlugs.value = [];
  selectedCategoryId.value = value;
  selectedCategorySlug.value =
    categoriesResponse.value.find((category) => category.id === value)?.slug ||
    null;
};

const setSelectedCategorySlugs = (values: string[]) => {
  selectedCategoryId.value = null;
  selectedCategorySlug.value = null;
  selectedCategorySlugs.value = values;
};

const buildParamsFromControls = (): CatalogListParams => {
  const params: CatalogListParams = {
    page: currentPage.value,
    page_size: PAGE_SIZE,
  };

  if (selectedPart.value) params.part = selectedPart.value;

  if (normalizedSearchQuery.value) {
    params.q = normalizedSearchQuery.value;
  }

  if (selectedSort.value !== "recommended") {
    params.ordering = selectedSort.value;
  }

  if (selectedCategorySlugs.value.length) {
    params.categories = selectedCategorySlugs.value.join(",");
  } else if (selectedCategorySlug.value) {
    params.category = selectedCategorySlug.value;
  } else if (selectedCategoryId.value) {
    params.category = selectedCategoryId.value;
  }

  if (hasActiveVehicleFilter.value) {
    params.make = selectedVehicleMake.value;
    if (selectedVehicleModel.value && selectedVehicleYear.value && selectedVehicleVariant.value) params.variant = selectedVehicleVariant.value;

    if (selectedVehicleModel.value) {
      params.model = selectedVehicleModel.value;
    }

    if (selectedVehicleYearNumber.value !== null) {
      params.year = selectedVehicleYearNumber.value;
    }

    if (
      selectedVehicleEngine.value &&
      selectedVehicleYearNumber.value !== null
    ) {
      params.engine = selectedVehicleEngine.value;
    }
  }

  if (selectedBrand.value) {
    params.brand = selectedBrand.value;
  }

  if (selectedPlacement.value) {
    params.placement = selectedPlacement.value;
  }

  if (selectedSide.value) {
    params.side = selectedSide.value;
  }

  if (selectedInStock.value) {
    params.in_stock = true;
  }

  if (selectedOnSale.value) {
    params.on_sale = true;
  }


  const min = toOptionalNumber(minPrice.value);
  const max = toOptionalNumber(maxPrice.value);

  if (min !== undefined) params.min_price = min;
  if (max !== undefined) params.max_price = max;

  return params;
};

const keepsModelPage = () => Boolean(onModelPage.value && modelContext.value
  && selectedVehicleMake.value === modelContext.value.make.slug
  && selectedVehicleModel.value === modelContext.value.model.slug
  && (!modelContext.value.year || selectedVehicleYear.value === String(modelContext.value.year))
  && (!modelContext.value.part || selectedPart.value === modelContext.value.part)
  && (!modelContext.value.category || selectedCategorySlug.value === modelContext.value.category));

const buildRouteQueryFromControls = (page: number): Record<string, string> => {
  const query: Record<string, string> = {};
  if (selectedPart.value) query.part = selectedPart.value;
  if (selectedCategorySlugs.value.length) query.categories = selectedCategorySlugs.value.join(",");

  const draftQuery = searchDraft.value.trim();
  // A single character is still an incomplete header draft, not a valid API query.
  // An unsubmitted VIN belongs to the decoder, never to product q/analytics.
  const vinDraft = /^vin[\s:]+/i.test(draftQuery)
    || (/^[a-z0-9]{17}$/i.test(draftQuery) && /[a-z]/i.test(draftQuery) && /[0-9]/.test(draftQuery));
  const queryText = draftQuery.length === 1 || draftQuery.length > 255 || vinDraft
    ? normalizedSearchQuery.value : draftQuery;
  if (queryText) {
    query.q = queryText;
  }

  if (selectedSort.value !== "recommended") {
    query.ordering = selectedSort.value;
  }

  if (minPrice.value.trim()) {
    query.min_price = minPrice.value.trim();
  }

  if (maxPrice.value.trim()) {
    query.max_price = maxPrice.value.trim();
  }

  if (hasActiveVehicleFilter.value) {
    query.make = selectedVehicleMake.value;
    if (selectedVehicleModel.value && selectedVehicleYear.value && selectedVehicleVariant.value) query.variant = selectedVehicleVariant.value;

    if (selectedVehicleModel.value) {
      query.model = selectedVehicleModel.value;
    }

    if (selectedVehicleYear.value) {
      query.year = selectedVehicleYear.value;
    }

    if (selectedVehicleEngine.value && selectedVehicleYear.value) {
      query.engine = selectedVehicleEngine.value;
    }
  }

  if (selectedBrand.value) {
    query.brand = selectedBrand.value;
  }

  if (selectedPlacement.value) {
    query.placement = selectedPlacement.value;
  }

  if (selectedSide.value) {
    query.side = selectedSide.value;
  }

  if (selectedInStock.value) {
    query.in_stock = "true";
  }

  if (selectedOnSale.value) {
    query.on_sale = "true";
  }


  if (keepsModelPage()) {
    delete query.make;
    delete query.model;
    if (selectedCategorySlug.value && selectedCategorySlug.value !== modelContext.value?.category) query.category = selectedCategorySlug.value;
    if (modelContext.value?.year) delete query.year;
    if (modelContext.value?.part) delete query.part;
  }

  if (page > 1) {
    query.page = String(page);
  }

  return query;
};

const linksToCategoryPages = computed(() =>
  !onModelPage.value
  && (catalogSourcePath(route.path) === "/catalog" || Boolean(getCatalogCategorySlugFromPath(route.path)))
  && Object.keys(buildRouteQueryFromControls(1)).length === 0,
);

const buildRoutePathFromControls = () => {
  if (keepsModelPage()) return vehicleLocalePath(modelContext.value!.url, locale.value);
  if (selectedCategorySlug.value) {
    return localizedPath(buildCatalogCategoryPath(selectedCategorySlug.value));
  }

  return localizedPath("/catalog");
};

const normalizeRouteQuery = (query: LocationQuery): Record<string, string> => {
  const normalized: Record<string, string> = {};

  Object.entries(query).forEach(([key, value]) => {
    const parsed = firstQueryValue(value);
    if (parsed !== undefined && parsed !== "") {
      normalized[key] = parsed;
    }
  });

  return normalized;
};

const areQueriesEqual = (
  a: Record<string, string>,
  b: Record<string, string>,
): boolean => {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);

  if (aKeys.length !== bKeys.length) return false;

  return aKeys.every((key) => a[key] === b[key]);
};

const pushQueryFromControls = async (options?: { resetPage?: boolean }) => {
  const targetPage = options?.resetPage ? 1 : currentPage.value;
  const targetQuery = buildRouteQueryFromControls(targetPage);
  const targetPath = buildRoutePathFromControls();
  const currentQuery = normalizeRouteQuery(route.query);
  const currentPath = route.path || "/catalog";

  if (
    targetPath === currentPath &&
    areQueriesEqual(targetQuery, currentQuery)
  ) {
    return;
  }

  await router.push({ path: targetPath, query: targetQuery });
};

const scrollToResultsStart = async () => {
  if (!import.meta.client) return;

  await nextTick();

  window.requestAnimationFrame(() => {
    const target = resultsStartRef.value;
    if (!target) return;

    const rect = target.getBoundingClientRect();
    const viewportHeight =
      window.innerHeight || document.documentElement.clientHeight;
    const isComfortablyVisible =
      rect.top >= 120 && rect.top <= viewportHeight * 0.6;

    if (isComfortablyVisible) return;

    target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
};

const pushQueryAndScrollToResults = async (options?: { resetPage?: boolean }) => {
  await pushQueryFromControls(options);
  await scrollToResultsStart();
};

const loadProducts = async () => {
  const params = { ...buildParamsFromControls(), ...(locale.value ? { locale: locale.value } : {}) };
  const searchSnapshot = captureSearch(params);
  const vinKey = selectedVinKey.value;
  const requestId = ++latestProductsRequestId.value;
  const traceId = globalThis.crypto?.randomUUID?.();
  const trace = createProductTrace(undefined, params);
  productsPending.value = true;
  productsError.value = null;
  invalidFilter.value = "";
  const queryLength = params.q ? Array.from(params.q).length : 0;
  if (queryLength === 1 || queryLength > 255) {
    return showInvalidFilter("q");
  }
  if (params.min_price != null && params.max_price != null && params.min_price > params.max_price) {
    return showInvalidFilter("max_price");
  }

  let responseData: CatalogListResponse | null = null;
  let requestError: unknown = null;

  if (hasInitialized.value) {
    try {
      responseData = await getCatalogProductsRaw(params, traceId, trace);
    } catch (error) {
      requestError = error;
    }
  } else {
    try {
      const request = await getCatalogProducts(params, traceId, trace);
      responseData = (request.data.value as CatalogListResponse | null) ?? null;
      requestError = request.error.value;
    } catch (error) { requestError = error; }
  }

  if (requestId !== latestProductsRequestId.value) return;

  productsPending.value = false;

  if (requestError || !responseData) {
    const field = rejectedFilter(requestError, params);
    const rawField = trace.rejectedField();
    if (field) return showInvalidFilter(field);
    if (rawField && validationFields.some(key => key === rawField)) return showInvalidFilter(rawField);
    const error = createError({
      ...publicPageError(requestError, "კატალოგის ჩატვირთვა დროებით ვერ მოხერხდა"),
      cause: trace.diagnostic(requestError, traceId, "product_list"),
    });
    productsError.value = error;
    if (import.meta.client) captureException(error);
    return;
  }

  loadedVinContext.value = vinKey;
  productsResponse.value = responseData;
  loadedSearch = { snapshot: searchSnapshot, count: responseData.count };
  if (hasHydrated.value) {
    recordSearchResults(searchSnapshot, responseData.count);
    void vehicleInterest.capture({ make: params.make, model: params.model, year: params.year, variant: params.variant, result_count: responseData.count });
  }
};

const loadCategories = async () => {
  const requestId = ++latestCategoriesRequestId.value;
  categoriesPending.value = true;
  categoriesError.value = null;

  let responseData: CatalogCategoryItem[] = [];
  let requestError: unknown = null;

  if (hasInitialized.value) {
    try {
      responseData = await getCatalogCategoriesRaw(false, locale.value);
    } catch (error) {
      requestError = error;
    }
  } else {
    const request = await getCatalogCategories(false, locale.value);
    responseData = (request.data.value as CatalogCategoryItem[] | null) ?? [];
    requestError = request.error.value;
  }

  if (requestId !== latestCategoriesRequestId.value) return;

  categoriesPending.value = false;

  if (requestError) {
    categoriesError.value = requestError;
    return;
  }

  categoriesResponse.value = responseData;
};

const loadRouteCategory = async () => {
  const revision = ++categoryDetailRevision;
  const requestedPath = route.path;
  const categorySlug = getCatalogCategorySlugFromPath(route.path || "/");
  if (!categorySlug) { routeCategory.value = null; return; }
  if (routeCategory.value?.slug === categorySlug) return;
  const trace = createProductTrace(categorySlug);
  try {
    const request = hasInitialized.value
      ? { data: { value: await getCatalogCategoryRaw(categorySlug, locale.value, trace) }, error: { value: null } }
      : await getCatalogCategory(categorySlug, locale.value, trace);
    if (revision !== categoryDetailRevision || requestedPath !== route.path) return;
    if (request.error.value || !request.data.value) {
      throw request.error.value ?? new Error("Empty category response");
    }
    routeCategory.value = request.data.value;
    previewAvailability.value = { path: requestedPath, locales: routeCategory.value.available_locales ?? [] };
  } catch (error) {
    if (revision !== categoryDetailRevision || requestedPath !== route.path) return;
    throw createError({
      ...publicPageError(error, "კატეგორიის ჩატვირთვა დროებით ვერ მოხერხდა"),
      cause: trace.diagnostic(error, undefined, "catalog_category"),
    });
  }
};

const loadVehicleMakes = async () => {
  vehicleMakesPending.value = true;
  vehicleMakesError.value = null;
  try {
    const makes = await getVehicleMakes();
    if (!catalogDisposed) vehicleMakesResponse.value = makes;
  } catch (error) {
    if (!catalogDisposed) vehicleMakesError.value = error;
  } finally {
    if (!catalogDisposed) vehicleMakesPending.value = false;
  }
};

let loadedVehicleModelsMake: string | null = null;
let loadedVehicleYearsKey: string | null = null;
let loadedVehicleEnginesKey: string | null = null;

const loadVehicleOptionsForDraft = async () => {
  const requestId = ++latestVehicleOptionsRequestId.value;
  const make = draftVehicleMake.value;
  const model = draftVehicleModel.value;
  const year = draftVehicleYear.value;
  vehicleOptionsPending.value = true;
  vehicleOptionsError.value = null;

  try {
    if (!make) {
      vehicleModelsResponse.value = [];
      vehicleYearsResponse.value = [];
      vehicleEnginesResponse.value = [];
      loadedVehicleModelsMake = null;
      loadedVehicleYearsKey = null;
      loadedVehicleEnginesKey = null;
      return;
    }

    const yearsKey = JSON.stringify([make, model]);
    const [models, years] = await Promise.all([
      loadedVehicleModelsMake === make
        ? vehicleModelsResponse.value
        : getVehicleModels(make),
      loadedVehicleYearsKey === yearsKey
        ? vehicleYearsResponse.value
        : getVehicleYears(make, model || undefined),
    ]);
    if (catalogDisposed || requestId !== latestVehicleOptionsRequestId.value) return;
    vehicleModelsResponse.value = models;
    vehicleYearsResponse.value = years;
    loadedVehicleModelsMake = make;
    loadedVehicleYearsKey = yearsKey;

    if (!model || !year) {
      vehicleEnginesResponse.value = [];
      loadedVehicleEnginesKey = null;
      return;
    }

    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear)) {
      vehicleEnginesResponse.value = [];
      loadedVehicleEnginesKey = null;
      return;
    }

    const enginesKey = JSON.stringify([make, model, parsedYear]);
    if (loadedVehicleEnginesKey === enginesKey) return;
    const engines = await getVehicleEngines(make, model, parsedYear);
    if (catalogDisposed || requestId !== latestVehicleOptionsRequestId.value) return;
    vehicleEnginesResponse.value = engines;
    loadedVehicleEnginesKey = enginesKey;
  } catch (error) {
    if (!catalogDisposed && requestId === latestVehicleOptionsRequestId.value) {
      vehicleOptionsError.value = error;
    }
  } finally {
    if (!catalogDisposed && requestId === latestVehicleOptionsRequestId.value) {
      vehicleOptionsPending.value = false;
    }
  }
};

const openMobileFilterSheet = async () => {
  if (productsPending.value) return;
  syncDraftVehicleFromApplied();
  await loadVehicleOptionsForDraft();
  isMobileFilterSheetOpen.value = true;
};

const closeMobileFilterSheet = (options?: { resetVehicleDraft?: boolean }) => {
  isMobileFilterSheetOpen.value = false;
  if (options?.resetVehicleDraft) {
    syncDraftVehicleFromApplied();
  }
};

const handleMobileFilterClose = () => {
  closeMobileFilterSheet({ resetVehicleDraft: true });
};

const handleDraftVehicleMakeUpdate = async (value: string) => {
  draftVehicleMake.value = value;
  draftVehicleModel.value = "";
  draftVehicleYear.value = "";
  draftVehicleEngine.value = "";
  await loadVehicleOptionsForDraft();
};

const handleDraftVehicleModelUpdate = async (value: string) => {
  draftVehicleModel.value = value;
  draftVehicleYear.value = "";
  draftVehicleEngine.value = "";
  await loadVehicleOptionsForDraft();
};

const handleDraftVehicleYearUpdate = async (value: string) => {
  draftVehicleYear.value = value;
  draftVehicleEngine.value = "";
  await loadVehicleOptionsForDraft();
};

const handleDraftVehicleEngineUpdate = (value: string) => {
  draftVehicleEngine.value = value;
};

const applyDraftVehicleFilter = async () => {
  if (!isVehicleSelectionValid(draftVehicle.value)) return;
  applyVehicleSelection(draftVehicle.value);
  await pushQueryAndScrollToResults({ resetPage: true });
};

const updateDesktopVehicle = async (updateDraft: () => void | Promise<void>) => {
  if (desktopFiltersDisabled.value && !canRefineVehicle.value) return;
  desktopVehicleUpdatePending.value = true;
  try {
    await updateDraft();
    if (!catalogDisposed) await applyDraftVehicleFilter();
  } finally {
    desktopVehicleUpdatePending.value = false;
  }
};

const handleDesktopVehicleMakeUpdate = (value: string) =>
  updateDesktopVehicle(() => handleDraftVehicleMakeUpdate(value));

const handleDesktopVehicleModelUpdate = (value: string) =>
  updateDesktopVehicle(() => handleDraftVehicleModelUpdate(value));

const handleDesktopVehicleYearUpdate = (value: string) =>
  updateDesktopVehicle(() => handleDraftVehicleYearUpdate(value));

const handleDesktopVehicleEngineUpdate = (value: string) =>
  updateDesktopVehicle(() => handleDraftVehicleEngineUpdate(value));

const handleResetVehicleDraft = async () => {
  clearDraftVehicleFilter();
  await loadVehicleOptionsForDraft();
};

const handleResetVehicleFilter = async () => {
  clearDraftVehicleFilter();
  clearAppliedVehicleFilter();
  await loadVehicleOptionsForDraft();
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleSortUpdate = async (value: string) => {
  selectedSort.value = toSortValue(value);
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleApplyFilters = async () => {
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleMobileFilterApply = async (value: {
  selectedCategoryId: number | null;
  selectedCategorySlugs?: string[];
  minPrice: string;
  maxPrice: string;
  sort: CatalogSort;
  selectedBrand: string;
  selectedPlacement: string;
  selectedSide: string;
  inStock: boolean;
  onSale: boolean;
  vehicle: CatalogVehicleSelection;
}) => {
  if (!isVehicleSelectionValid(value.vehicle)) return;

  setSelectedCategoryId(value.selectedCategoryId);
  if (value.selectedCategorySlugs?.length) setSelectedCategorySlugs(value.selectedCategorySlugs);
  minPrice.value = value.minPrice;
  maxPrice.value = value.maxPrice;
  selectedSort.value = value.sort;
  selectedBrand.value = value.selectedBrand;
  selectedPlacement.value = value.selectedPlacement;
  selectedSide.value = value.selectedSide;
  selectedInStock.value = value.inStock;
  selectedOnSale.value = value.onSale;
  applyVehicleSelection(value.vehicle);
  closeMobileFilterSheet();
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleResetFilters = async () => {
  selectedPart.value = "";
  setSelectedCategoryId(null);
  selectedBrand.value = "";
  selectedPlacement.value = "";
  selectedSide.value = "";
  selectedInStock.value = false;
  selectedOnSale.value = false;
  clearDraftVehicleFilter();
  clearAppliedVehicleFilter();
  minPrice.value = "";
  maxPrice.value = "";
  await loadVehicleOptionsForDraft();
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleClearCatalogState = async () => {
  selectedPart.value = "";
  searchQuery.value = "";
  searchDraft.value = "";
  selectedSort.value = "recommended";
  setSelectedCategoryId(null);
  selectedBrand.value = "";
  selectedPlacement.value = "";
  selectedSide.value = "";
  selectedInStock.value = false;
  selectedOnSale.value = false;
  clearDraftVehicleFilter();
  clearAppliedVehicleFilter();
  minPrice.value = "";
  maxPrice.value = "";
  currentPage.value = 1;
  await loadVehicleOptionsForDraft();
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleRemoveSearch = async () => {
  searchQuery.value = "";
  searchDraft.value = "";
  await pushQueryAndScrollToResults({ resetPage: true });
};

const handleRemoveActiveFilter = async (key: CatalogActiveFilterKey) => {
  if (key === "vehicle") {
    clearDraftVehicleFilter();
    clearAppliedVehicleFilter();
    await loadVehicleOptionsForDraft();
  } else if (key === "category") {
    setSelectedCategoryId(null);
  } else if (key.startsWith("category:")) {
    const value = key.slice("category:".length);
    setSelectedCategorySlugs(selectedCategorySlugs.value.filter((selected) => selected !== value));
  } else if (key === "part") {
    selectedPart.value = "";
  } else if (key === "brand") {
    selectedBrand.value = "";
  } else if (key === "placement") {
    selectedPlacement.value = "";
  } else if (key === "side") {
    selectedSide.value = "";
  } else if (key === "price") {
    minPrice.value = "";
    maxPrice.value = "";
  } else if (key === "in_stock") {
    selectedInStock.value = false;
  } else if (key === "on_sale") {
    selectedOnSale.value = false;
  }

  await pushQueryAndScrollToResults({ resetPage: true });
};

const pageTo = (page: number) => ({
  path: buildRoutePathFromControls(),
  query: buildRouteQueryFromControls(page),
});

const handlePageNavigation = () => {
  if (import.meta.client) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

const retryLoad = async () => {
  await Promise.all([loadCategories(), loadProducts()]);
};

syncControlsFromRoute(route.query, { syncVehicleDraft: true });
// Keep SSR complete; client navigation can show products while makes load.
const vehicleMakesRequest = loadVehicleMakes();
await Promise.all([
  loadCategories(),
  ...(import.meta.client ? [] : [vehicleMakesRequest]),
  loadVehicleOptionsForDraft(),
  loadProducts(),
  loadRouteCategory(),
]);
if (invalidFilter.value && !import.meta.client) {
  setResponseStatus(400);
}
if (productsError.value && !import.meta.client) {
  throw productsError.value;
}
syncSelectedCategoryFromRoute(route.query);
hasInitialized.value = true;

watch(
  () => route.fullPath,
  async (path, _previousPath, onCleanup) => {
    let cancelled = false;
    onCleanup(() => { cancelled = true; });
    catalogRoutePending.value = true;
    try {
      markPagePending(path);
      const shouldSyncVehicleDraft = hasVehicleRouteChanged(route.query);
      closeMobileFilterSheet();
      syncControlsFromRoute(route.query, {
        syncVehicleDraft: shouldSyncVehicleDraft,
      });
      if (shouldSyncVehicleDraft) {
        await loadVehicleOptionsForDraft();
      }
      if (cancelled) return;
      try {
        await loadRouteCategory();
      } catch (error) {
        if (!cancelled) {
          showError(createError(publicPageError(error, "კატეგორიის ჩატვირთვა დროებით ვერ მოხერხდა")));
          markPageReady(path);
        }
        return;
      }
      if (cancelled) return;
      await loadProducts();
      await nextTick();
      if (!cancelled) {
        markPageReady(path);
      }
    } finally {
      if (!cancelled) catalogRoutePending.value = false;
    }
  },
);

watch(
  () => categoriesResponse.value,
  () => {
    syncSelectedCategoryFromRoute(route.query);
  },
  { deep: true },
);

watch(isDesktopCatalogLayout, (isDesktop) => {
  if (isDesktop) {
    closeMobileFilterSheet();
  }
});

onMounted(() => {
  hasHydrated.value = true;
  if (loadedSearch) {
    recordSearchResults(loadedSearch.snapshot, loadedSearch.count);
    if (loadedSearch.snapshot.path === route.fullPath) {
      const params = { ...buildParamsFromControls(), ...(locale.value ? { locale: locale.value } : {}) };
      void vehicleInterest.capture({ make: params.make, model: params.model, year: params.year, variant: params.variant, result_count: loadedSearch.count });
    }
  }
});

useHead(() => {
  const scripts = breadcrumbSchema.value
    ? [
        {
          key: "catalog-breadcrumb-schema",
          type: "application/ld+json",
          textContent: serializeStructuredData(breadcrumbSchema.value),
        },
      ]
    : [];

  if (!selectedCategory.value && currentPage.value <= 1) {
    return {
      script: scripts,
    };
  }

  return {
    link: [
      { rel: "canonical", href: categoryCanonicalUrl.value },
      ...(selectedCategory.value && categoryRobots.value === "index, follow"
        && collectionSeoPolicy.value?.robots !== "noindex, follow" ? languageAlternateLinks(
          siteUrl.value, categoryCanonicalUrl.value, indexableCategoryLocales.value,
          enabledStorefrontLocales(config.public.storefrontLocales, import.meta.dev),
        ) : []),
    ],
    script: scripts,
  };
});

useSeoMeta({
  title: () => categorySeoTitle.value,
  description: () => categorySeoDescription.value,
  robots: () => invalidFilter.value ? "noindex, follow" :
    !onModelPage.value && categoryNoindex.value ? categoryRobots.value : undefined,
  ogTitle: () => categorySeoTitle.value,
  ogDescription: () => categorySeoDescription.value,
  ogUrl: () => categoryCanonicalUrl.value,
  twitterTitle: () => categorySeoTitle.value,
  twitterDescription: () => categorySeoDescription.value,
});
</script>

<template>
  <section class="mx-auto w-full max-w-[1440px] px-4 py-4 md:px-6 md:py-10 lg:px-8 2xl:px-0">
    <AppBreadcrumbs :items="breadcrumbItems" />

    <div class="my-1 min-[769px]:my-5">
      <h1 class="text-base font-bold leading-6 text-text-primary upper min-[769px]:text-xl min-[769px]:leading-7 lg:text-2xl lg:leading-8" :class="{ 'hidden md:block': !selectedCategory }">
        {{ title }}
      </h1>
      <p class="text-sm md:text-base text-text-secondary" :class="onModelPage ? 'hidden lg:flex' : 'hidden xs:flex'">
        {{ pageSubtitle }}
      </p>

      <div
        v-if="hasActiveSearch"
        class="mt-4 hidden flex-wrap items-center gap-3 rounded-xl border border-border-default bg-surface px-4 py-3 text-sm text-text-secondary min-[769px]:flex"
      >
        <span
          class="inline-flex items-center rounded-full bg-accent-primary/10 px-3 py-1 font-semibold text-accent-primary"
        >
          {{ uiText(locale, "ძიება:") }} {{ normalizedSearchQuery }}
        </span>
        <button
          type="button"
          class="font-semibold text-text-primary transition-colors duration-200 hover:text-accent-primary"
          @click="handleClearCatalogState"
        >
          {{ copy.clear }}
        </button>
      </div>
    </div>

    <div
      v-if="isInitialLoading"
      class="rounded-xl border border-border-default bg-surface p-6 text-sm text-text-secondary"
    >
      {{ copy.loading }}
    </div>

    <div
      v-else-if="invalidFilter"
      role="alert"
      class="rounded-xl border border-border-default bg-surface p-6 text-sm text-text-primary"
    >
      <p>{{ invalidFilter === "q" ? copy.invalidQuery : invalidFilter.endsWith("_price") ? copy.invalidPrice : copy.invalidFilter }}</p>
      <NuxtLink
        :to="localizedPath('/catalog')"
        class="mt-3 inline-flex min-h-10 items-center rounded-lg bg-accent-primary px-4 font-semibold text-text-invert hover:bg-accent-hover"
      >
        {{ copy.clearAll }}
      </NuxtLink>
    </div>

    <div
      v-else-if="hasBlockingError || (productsPending && !hasCatalogData)"
      class="rounded-xl border border-error/30 bg-surface p-6 text-sm text-text-secondary"
    >
      <p class="text-text-primary">{{ copy.catalogError }}</p>
      <button
        type="button"
        class="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg bg-accent-primary px-4 text-sm font-semibold text-text-invert transition-colors duration-200 hover:bg-accent-hover"
        :disabled="productsPending"
        @click="retryLoad"
      >
        {{ copy.retry }}
      </button>
    </div>

    <template v-else>
      <div
        class="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start"
      >
        <div class="hidden lg:block lg:sticky lg:top-40 lg:self-start">
          <CatalogFilters
            :locale="locale"
            :categories="mappedCategories"
            :brands="mappedBrands"
            :placements="mappedPlacementOptions"
            :sides="mappedSideOptions"
            :vehicle-makes="vehicleMakesResponse"
            :vehicle-makes-pending="vehicleMakesPending"
            :vehicle-models="vehicleModelsResponse"
            :vehicle-years="vehicleYearsResponse"
            :vehicle-engines="vehicleEnginesResponse"
            :vehicle-make="draftVehicleMake"
            :vehicle-model="draftVehicleModel"
            :vehicle-year="draftVehicleYear"
            :vehicle-engine="draftVehicleEngine"
            :vehicle-engine-display-value="draftVehicleEngineDisplayValue"
            :vehicle-engine-options-ready="hasHydrated"
            :vehicle-options-pending="vehicleOptionsPending"
            :vehicle-options-error="showVehicleOptionsError"
            :has-invalid-vehicle="hasInvalidDraftVehicle"
            :has-applied-vehicle="hasActiveVehicleFilter"
            :selected-category-id="selectedCategoryId"
            :selected-category-slug="selectedCategorySlug"
            :selected-category-slugs="selectedCategorySlugs"
            :links-to-category-pages="linksToCategoryPages"
            :selected-brand="selectedBrand"
            :selected-placement="selectedPlacement"
            :selected-side="selectedSide"
            :in-stock="selectedInStock"
            :on-sale="selectedOnSale"
            :min-price="minPrice"
            :max-price="maxPrice"
            :disabled="desktopFiltersDisabled"
            :allow-vehicle-refinement="canRefineVehicle"
            @update:vehicle-make="handleDesktopVehicleMakeUpdate"
            @update:vehicle-model="handleDesktopVehicleModelUpdate"
            @update:vehicle-year="handleDesktopVehicleYearUpdate"
            @update:vehicle-engine="handleDesktopVehicleEngineUpdate"
            @update:selected-category-id="setSelectedCategoryId"
            @update:selected-category-slugs="setSelectedCategorySlugs"
            @update:selected-brand="selectedBrand = $event"
            @update:selected-placement="selectedPlacement = $event"
            @update:selected-side="selectedSide = $event"
            @update:in-stock="selectedInStock = $event"
            @update:on-sale="selectedOnSale = $event"
            @update:min-price="minPrice = $event"
            @update:max-price="maxPrice = $event"
            @reset-vehicle="handleResetVehicleFilter"
            @apply="handleApplyFilters"
            @reset="handleResetFilters"
          />
        </div>

        <div
          id="catalog-results-start"
          ref="resultsStartRef"
          class="flex min-w-0 flex-col gap-2 scroll-mt-28 lg:scroll-mt-40"
        >
          <div class="lg:hidden">
            <CatalogMobileToolbar
              :locale="locale"
              :result-count="resultCount"
              :vehicle-label="selectedVehicleLabel"
              :search-query="normalizedSearchQuery"
              :active-filters="activeFilterChips"
              :active-filter-count="activeFilterChips.length + (selectedSort !== 'recommended' ? 1 : 0)"
              :has-active-filters="hasActiveMobileSheetControls"
              :disabled="productsPending"
              @open-filters="openMobileFilterSheet"
              @remove-vehicle="handleRemoveActiveFilter('vehicle')"
              @remove-search="handleRemoveSearch"
              @remove-filter="handleRemoveActiveFilter"
            />
          </div>

          <div class="hidden lg:block">
            <CatalogToolbar
              :locale="locale"
              :result-count="resultCount"
              :sort="selectedSort"
              :sort-options="sortOptions"
              :active-filters="activeFilterChips"
              :disabled="productsPending"
              @update:sort="handleSortUpdate"
              @remove-filter="handleRemoveActiveFilter"
              @clear-all="handleClearCatalogState"
            />
          </div>

          <div
            v-if="hasNonBlockingError"
            class="rounded-lg border border-warning/30 bg-surface px-4 py-3 text-sm text-text-secondary"
          >
            კატალოგის განახლება ვერ მოხერხდა. ნაჩვენებია ბოლოს ჩატვირთული
            შედეგები.
          </div>

          <div>
            <ProductGrid
              :locale="locale"
              :products="mappedProducts"
              :vin-context="displayedVinContext"
              :loading="isRefreshingProducts"
              :empty-title="emptyStateTitle"
              :empty-description="emptyStateDescription"
            />
          </div>

          <div v-if="totalPages > 1" class="flex justify-center py-2">
            <AppPagination
              :current-page="currentPage"
              :total-pages="totalPages"
              :page-to="pageTo"
              variant="catalog"
              @navigate="handlePageNavigation"
            />
          </div>
        </div>
      </div>

      <CatalogMobileFilterSheet
        :locale="locale"
        :open="isMobileFilterSheetOpen"
        :categories="mappedCategories"
        :brands="mappedBrands"
        :placements="mappedPlacementOptions"
        :sides="mappedSideOptions"
        :vehicle-makes="vehicleMakesResponse"
        :vehicle-makes-pending="vehicleMakesPending"
        :vehicle-models="vehicleModelsResponse"
        :vehicle-years="vehicleYearsResponse"
        :vehicle-engines="vehicleEnginesResponse"
        :vehicle-make="draftVehicleMake"
        :vehicle-model="draftVehicleModel"
        :vehicle-year="draftVehicleYear"
        :vehicle-engine="draftVehicleEngine"
        :vehicle-engine-display-value="draftVehicleEngineDisplayValue"
        :vehicle-engine-options-ready="hasHydrated"
        :vehicle-options-pending="vehicleOptionsPending"
        :vehicle-options-error="showVehicleOptionsError"
        :has-invalid-vehicle="hasInvalidDraftVehicle"
        :selected-category-id="selectedCategoryId"
        :selected-category-slug="selectedCategorySlug"
        :selected-category-slugs="selectedCategorySlugs"
        :selected-brand="selectedBrand"
        :selected-placement="selectedPlacement"
        :selected-side="selectedSide"
        :in-stock="selectedInStock"
        :on-sale="selectedOnSale"
        :min-price="minPrice"
        :max-price="maxPrice"
        :sort="selectedSort"
        :sort-options="sortOptions"
        :disabled="productsPending"
        @update:vehicle-make="handleDraftVehicleMakeUpdate"
        @update:vehicle-model="handleDraftVehicleModelUpdate"
        @update:vehicle-year="handleDraftVehicleYearUpdate"
        @update:vehicle-engine="handleDraftVehicleEngineUpdate"
        @reset-vehicle-draft="handleResetVehicleDraft"
        @close="handleMobileFilterClose"
        @apply="handleMobileFilterApply"
      />
    </template>
  </section>
</template>

<style scoped>
:deep(.catalog-pagination) {
  display: flex;
  align-items: center;
  gap: 8px;
}

:deep(.catalog-paginate-button) {
  min-width: 38px;
  min-height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--border-default);
  background: var(--surface);
  color: var(--text-primary);
  font-weight: 600;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

:deep(.catalog-paginate-number) {
  min-width: 38px;
  padding: 0 10px;
}

:deep(.catalog-paginate-nav) {
  padding: 0 12px;
}

:deep(.catalog-paginate-edge) {
  min-width: 58px;
  padding: 0 14px;
}

@media (hover: hover) and (pointer: fine) {
  :deep(.catalog-paginate-button:hover) {
    border-color: var(--accent-primary);
    background: var(--bg-secondary);
  }
}

:deep(.catalog-paginate-active) {
  border-color: var(--accent-primary);
  background: var(--accent-primary);
  color: var(--text-invert);
}

:deep(.catalog-paginate-disabled) {
  cursor: not-allowed;
  opacity: 0.45;
}

@media (max-width: 640px) {
  :deep(.catalog-pagination) {
    gap: 6px;
    flex-wrap: wrap;
    justify-content: center;
  }

  :deep(.catalog-paginate-button) {
    min-width: 34px;
    min-height: 34px;
    padding: 0 9px;
    font-size: 13px;
  }

  :deep(.catalog-paginate-number) {
    min-width: 34px;
    padding: 0 8px;
  }

  :deep(.catalog-paginate-nav) {
    padding: 0 10px;
  }
}
</style>
