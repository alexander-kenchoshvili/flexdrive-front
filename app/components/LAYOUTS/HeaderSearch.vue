<script setup lang="ts">
import { catalogLocalePath, catalogSourcePath } from "~/utils/catalogLocale";
import { headerCopy, type HeaderLocale } from "~/utils/headerCopy";
import { Teleport, useId } from "vue";
import { onClickOutside, useDebounceFn, useMediaQuery } from "@vueuse/core";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/vue";
import HeaderSearchFilters from "./HeaderSearchFilters.vue";
import BasePicture from "~/components/common/BasePicture.vue";
import { useCatalogApi } from "~/composables/catalog/useCatalogApi";
import { useVehicleInterestTracking } from "~/composables/catalog/useVehicleInterestTracking";
import { useVinSearchMarketing } from "~/composables/catalog/useVinSearchMarketing";
import { useCatalogSearchText } from "~/composables/catalog/useCatalogSearchText";
import { useCatalogPlaceholderMedia } from "~/composables/catalog/useCatalogPlaceholderMedia";
import { getCatalogCategorySlugFromPath } from "~/utils/routePaths";
import { waitForPageReady } from "~/utils/pageScrollCoordinator";
import type {
  CatalogCategoryItem,
  CatalogProductSuggestion,
  CatalogVehicleMake,
  CatalogVehicleModel,
  CatalogVehicleYear,
} from "~/types/catalog";

const emit = defineEmits<{
  (e: "open-mobile-search"): void;
}>();

const props = withDefaults(
  defineProps<{
    locale?: HeaderLocale;
    hideMobileTrigger?: boolean;
    sheetOnly?: boolean;
    inline?: boolean;
    hideVehicleFilters?: boolean;
    collapseMobileFilters?: boolean;
    compactCatalogLayout?: boolean;
  }>(),
  {
    hideMobileTrigger: false,
    sheetOnly: false,
    inline: false,
    hideVehicleFilters: false,
    collapseMobileFilters: false,
  },
);

const copy = computed(() => headerCopy[props.locale ?? "ka"]);
const route = useRoute();
const localizedPath = (path: string) => catalogLocalePath(path, props.locale === "ka" ? undefined : props.locale);
const router = useRouter();
// This presentation change includes 768px; wider layouts retain their existing controls.
const isMobileViewport = useMediaQuery("(max-width: 768px)");
const isCompactHeader = useMediaQuery("(max-width: 1088px)");
const compactSearchMounted = ref(false);
const compactMobileFilters = computed(() => props.inline && props.collapseMobileFilters && isMobileViewport.value);
const searchInToolbar = computed(() => compactSearchMounted.value && isCompactHeader.value && (!isMobileViewport.value || props.hideVehicleFilters || compactMobileFilters.value));
const feedbackInToolbar = computed(() => searchInToolbar.value && (isMobileViewport.value || props.hideVehicleFilters));
const { getCatalogCategoriesRaw, getCatalogProductSuggestions, getVehicleMakes, getVehicleModels, getVehicleYears, decodeVehicleVin } =
  useCatalogApi();
const { cardPlaceholderImage } = useCatalogPlaceholderMedia();
const { trackSearchSelection } = useEcommerceAnalytics();
const vehicleInterest = useVehicleInterestTracking();
const vinSearchMarketing = useVinSearchMarketing();

const rootRef = ref<HTMLElement | null>(null);
const mobileInputRef = ref<HTMLInputElement | null>(null);

const searchInputId = "header-search-" + useId();
const searchPlaceholder = computed(() => copy.value.searchPlaceholder);

const searchText = useCatalogSearchText();
const isDesktopOpen = ref(false);
const isMobileOpen = ref(false);
const suggestionsDismissed = ref(false);
const categories = ref<CatalogCategoryItem[]>([]);
const categoriesLoaded = ref(false);
const categoriesPending = ref(false);
const suggestions = ref<CatalogProductSuggestion[]>([]);
const visibleSuggestions = computed(() => isMobileViewport.value ? suggestions.value.slice(0, 3) : suggestions.value);
const suggestionsPending = ref(false);
const suggestionsError = ref<true | null>(null);
const activeSuggestionIndex = ref(-1);
const latestSuggestionsRequestId = ref(0);
const lastCompletedQuery = ref("");

const normalizedSearchText = computed(() => searchText.value.trim());
// Explicit "VIN:" also lets an incomplete/invalid VIN receive a useful error.
const vinValue = computed(() => normalizedSearchText.value.replace(/^vin[\s:]+/i, "").toUpperCase());
const isVinQuery = computed(() => /^vin[\s:]+/i.test(normalizedSearchText.value)
  || (/^[a-z0-9]{17}$/i.test(normalizedSearchText.value)
    && /[a-z]/i.test(normalizedSearchText.value) && /[0-9]/.test(normalizedSearchText.value)));
const vinPending = ref(false);
const vinNotice = ref<(() => string) | null>(null);
const vinMessage = computed(() => vinNotice.value?.() ?? "");
let vinRequestId = 0;
let vinController: AbortController | null = null;
const cancelVinLookup = () => {
  ++vinRequestId;
  vinController?.abort();
  vinController = null;
  vinPending.value = false;
};
const showDesktopPanel = computed(
  () => !isMobileViewport.value && isDesktopOpen.value,
);
const isSearchSurfaceOpen = computed(
  () => isDesktopOpen.value || isMobileOpen.value,
);
const suggestionsEnabled = computed(() => isSearchSurfaceOpen.value && !suggestionsDismissed.value);
const hasEnoughCharacters = computed(
  () => !isVinQuery.value && normalizedSearchText.value.length >= 2,
);
const showTypingHint = computed(() => normalizedSearchText.value.length === 1);
const showSuggestionList = computed(
  () =>
    hasEnoughCharacters.value &&
    !suggestionsPending.value &&
    lastCompletedQuery.value === normalizedSearchText.value &&
    suggestions.value.length > 0,
);
const showNoResults = computed(
  () =>
    hasEnoughCharacters.value &&
    !suggestionsPending.value &&
    !suggestionsError.value &&
    suggestions.value.length === 0 &&
    lastCompletedQuery.value === normalizedSearchText.value,
);
const hasActiveSuggestion = computed(
  () =>
    activeSuggestionIndex.value >= 0 &&
    activeSuggestionIndex.value < visibleSuggestions.value.length,
);
type SuggestionSurface = "inline" | "desktop" | "mobile";
const suggestionListId = (surface: SuggestionSurface) => `${searchInputId}-${surface}-suggestions`;
const suggestionOptionId = (surface: SuggestionSurface, index: number) => `${searchInputId}-${surface}-option-${index}`;
const suggestionListOpen = (surface: SuggestionSurface) => {
  if (!showSuggestionList.value) return false;
  if (surface === "inline") return props.inline && !compactMobileFilters.value && isDesktopOpen.value;
  if (surface === "desktop") return !props.inline && !props.sheetOnly && showDesktopPanel.value;
  return isMobileOpen.value && (!props.inline || compactMobileFilters.value);
};
const activeSuggestionId = (surface: SuggestionSurface) =>
  suggestionListOpen(surface) && hasActiveSuggestion.value
    ? suggestionOptionId(surface, activeSuggestionIndex.value)
    : undefined;

const mobileTriggerLabel = computed(
  () => normalizedSearchText.value || copy.value.findPart,
);

const resetSuggestionsState = () => {
  ++latestSuggestionsRequestId.value;
  activeSuggestionIndex.value = -1;
  suggestions.value = [];
  suggestionsPending.value = false;
  suggestionsError.value = null;
  lastCompletedQuery.value = "";
};

const dismissSuggestions = () => {
  suggestionsDismissed.value = true;
  resetSuggestionsState();
};

// A catalog refinement must not overwrite a header draft that is not submitted yet.
const headerRouteKey = computed(() => JSON.stringify([
  route.path.replace(/\/$/, ""),
  ...["q", "make", "model", "year", "variant", "category", "categories"].map((key) => {
    const value = route.query[key];
    return (Array.isArray(value) ? value[0] : value) || "";
  }),
]));
const clearCatalogRefinementsOnSubmit = ref(false);
const selectedMake = ref("");
const selectedModel = ref("");
const selectedYear = ref("");
const selectedVariant = ref("");
const selectedCategories = ref<string[]>([]);
const makes = ref<CatalogVehicleMake[]>([]);
const models = ref<CatalogVehicleModel[]>([]);
const years = ref<CatalogVehicleYear[]>([]);
const makesLoaded = ref(false);
const makesPending = ref(false);
const vehiclePending = ref(false);
const categoriesError = ref(false);
const makesError = ref(false);
const vehicleError = ref(false);
let vehicleRequestId = 0;
let disposed = false;
const filterError = computed(() => categoriesError.value || makesError.value || vehicleError.value
  ? copy.value.filtersError : "");
const categoryOptions = computed(() => categories.value.filter((category) => !category.parent).map((category) => ({ label: category.name, value: category.slug })));
const makeOptions = computed(() => [{ label: copy.value.anyMake, value: "" }, ...makes.value.map((make) => ({ label: make.name, value: make.slug }))]);
const modelOptions = computed(() => [{ label: copy.value.anyModel, value: "" }, ...models.value.map((model) => ({ label: model.name, value: model.slug }))]);
const yearOptions = computed(() => [{ label: copy.value.anyYear, value: "" }, ...[...years.value].reverse().map(({ year }) => ({ label: String(year), value: String(year) }))]);
const canSubmit = computed(() => !vinPending.value && normalizedSearchText.value.length !== 1 && normalizedSearchText.value.length <= 255);
const canClear = computed(() => Boolean(
  normalizedSearchText.value || selectedMake.value || selectedModel.value || selectedYear.value || selectedCategories.value.length,
));
const filterParams = computed(() => ({
  ...(selectedMake.value ? { make: selectedMake.value } : {}),
  ...(selectedMake.value && selectedModel.value ? { model: selectedModel.value } : {}),
  ...(selectedMake.value && selectedYear.value ? { year: Number(selectedYear.value) } : {}),
  ...(selectedMake.value && selectedModel.value && selectedYear.value && selectedVariant.value ? { variant: selectedVariant.value } : {}),
  ...(selectedCategories.value.length ? { categories: selectedCategories.value.join(",") } : {}),
}));
const searchLocale = computed(() => props.locale === "ka" ? undefined : props.locale);
const filtersKey = computed(() => JSON.stringify([filterParams.value, searchLocale.value]));
let categoryRequest = 0;
watch(searchLocale, () => {
  const refresh = categoriesLoaded.value || categoriesPending.value || categories.value.length > 0;
  categoryRequest += 1;
  categoriesPending.value = false;
  categoriesLoaded.value = false;
  if (refresh) void ensureCategoriesLoaded();
});

const ensureCategoriesLoaded = async () => {
  if (categoriesLoaded.value || categoriesPending.value) return;
  const request = ++categoryRequest;
  categoriesPending.value = true;
  categoriesError.value = false;
  try {
    const response = await getCatalogCategoriesRaw(false, searchLocale.value);
    if (disposed || request !== categoryRequest) return;
    categories.value = response ?? [];
    selectedCategories.value = selectedCategories.value.map((value) =>
      categories.value.find((category) => String(category.id) === value)?.slug || value,
    );
    categoriesLoaded.value = true;
  } catch {
    if (!disposed && request === categoryRequest) categoriesError.value = true;
  } finally {
    if (!disposed && request === categoryRequest) categoriesPending.value = false;
  }
};
const ensureMakesLoaded = async () => {
  if (makesLoaded.value || makesPending.value) return;
  makesPending.value = true;
  makesError.value = false;
  try {
    const response = await getVehicleMakes();
    if (disposed) return;
    makes.value = response ?? [];
    makesLoaded.value = true;
  } catch {
    if (!disposed) makesError.value = true;
  } finally {
    if (!disposed) makesPending.value = false;
  }
};
const loadVehicleOptions = async () => {
  const requestId = ++vehicleRequestId;
  const make = selectedMake.value;
  const model = selectedModel.value;
  models.value = [];
  years.value = [];
  vehicleError.value = false;
  vehiclePending.value = Boolean(make);
  if (!make) return;
  try {
    const [nextModels, nextYears] = await Promise.all([
      getVehicleModels(make), getVehicleYears(make, model || undefined),
    ]);
    if (disposed || requestId !== vehicleRequestId) return;
    models.value = nextModels;
    years.value = nextYears;
  } catch {
    if (!disposed && requestId === vehicleRequestId) vehicleError.value = true;
  } finally {
    if (!disposed && requestId === vehicleRequestId) vehiclePending.value = false;
  }
};
const ensureFiltersLoaded = () => Promise.all([ensureCategoriesLoaded(), ensureMakesLoaded(), loadVehicleOptions()]);
const updateMake = (value: string) => {
  selectedVariant.value = "";
  selectedModel.value = "";
  selectedYear.value = "";
  selectedMake.value = value;
};
const updateModel = (value: string) => {
  selectedVariant.value = "";
  selectedYear.value = "";
  selectedModel.value = value;
};
const updateYear = (value: string) => {
  selectedVariant.value = "";
  selectedYear.value = value;
};
const clearFilters = () => {
  selectedVariant.value = "";
  clearCatalogRefinementsOnSubmit.value = true;
  searchText.value = "";
  selectedMake.value = "";
  selectedModel.value = "";
  selectedYear.value = "";
  selectedCategories.value = [];
};
watch([selectedMake, selectedModel], () => { if (props.inline || isSearchSurfaceOpen.value) void loadVehicleOptions(); });

const fetchSuggestions = async (query: string) => {
  const normalizedQuery = query.trim();
  // Only suggestions update while typing; applying the full catalog still
  // requires Search/Enter. Ignore a queued request for an obsolete draft.
  if (normalizedQuery !== normalizedSearchText.value || !suggestionsEnabled.value) return;

  if (isVinQuery.value || normalizedQuery.length < 2) {
    resetSuggestionsState();
    return;
  }

  const requestId = ++latestSuggestionsRequestId.value;
  const requestedFilters = filtersKey.value;
  suggestionsPending.value = true;
  suggestionsError.value = null;

  try {
    const response = await getCatalogProductSuggestions(normalizedQuery, { ...filterParams.value, ...(searchLocale.value ? { locale: searchLocale.value } : {}) });

    if (disposed || requestId !== latestSuggestionsRequestId.value || requestedFilters !== filtersKey.value) return;

    suggestions.value = response;
    lastCompletedQuery.value = normalizedQuery;
  } catch {
    if (disposed || requestId !== latestSuggestionsRequestId.value || requestedFilters !== filtersKey.value) return;

    suggestions.value = [];
    suggestionsError.value = true;
    lastCompletedQuery.value = normalizedQuery;
  } finally {
    if (requestId === latestSuggestionsRequestId.value) {
      suggestionsPending.value = false;
    }
  }
};

const fetchSuggestionsDebounced = useDebounceFn((requestId: number) => {
  if (requestId === latestSuggestionsRequestId.value) void fetchSuggestions(normalizedSearchText.value);
}, 300);

const resumeSuggestions = () => {
  if (!suggestionsDismissed.value) return;
  suggestionsDismissed.value = false;
  if (hasEnoughCharacters.value) void fetchSuggestions(normalizedSearchText.value);
};

const closeDesktopPanel = () => {
  if (isDesktopOpen.value) cancelVinLookup();
  isDesktopOpen.value = false;
  activeSuggestionIndex.value = -1;
  if (!isSearchSurfaceOpen.value) resetSuggestionsState();
};

const closeMobileSheet = () => {
  if (isMobileOpen.value) cancelVinLookup();
  isMobileOpen.value = false;
  activeSuggestionIndex.value = -1;
  if (!isSearchSurfaceOpen.value) resetSuggestionsState();
};

const closeAllSearchSurfaces = () => {
  cancelVinLookup();
  closeDesktopPanel();
  closeMobileSheet();
};

const openDesktopPanel = async () => {
  if (!props.inline && isMobileViewport.value) return;
  if (isDesktopOpen.value) {
    resumeSuggestions();
    return;
  }

  suggestionsDismissed.value = false;
  isDesktopOpen.value = true;
  activeSuggestionIndex.value = -1;
  void ensureFiltersLoaded();

  if (normalizedSearchText.value.length >= 2) {
    void fetchSuggestions(normalizedSearchText.value);
    return;
  }

  await ensureCategoriesLoaded();
};

const openMobileSheet = async () => {
  if (isMobileOpen.value) return;
  emit("open-mobile-search");
  suggestionsDismissed.value = false;
  isMobileOpen.value = true;
  if (compactMobileFilters.value) isDesktopOpen.value = false;
  activeSuggestionIndex.value = -1;
  if (compactMobileFilters.value) {
    await nextTick();
    mobileInputRef.value?.focus();
  }
  void ensureFiltersLoaded();
  if (normalizedSearchText.value.length >= 2) {
    void fetchSuggestions(normalizedSearchText.value);
  } else {
    await ensureCategoriesLoaded();
  }
  await nextTick();
  if (normalizedSearchText.value && !props.inline) mobileInputRef.value?.focus();
};

let latestResultsScrollId = 0;
// Leaving and returning to the same URL must not revive an old pending scroll.
watch(() => router.currentRoute.value.fullPath, () => { ++latestResultsScrollId; }, { flush: "sync" });
const scrollToCatalogResults = async (path: string) => {
  const scrollId = ++latestResultsScrollId;
  if (router.currentRoute.value.fullPath !== path) return;
  await waitForPageReady(path);
  await nextTick();
  if (disposed || scrollId !== latestResultsScrollId || router.currentRoute.value.fullPath !== path) return;
  window.requestAnimationFrame(() => {
    if (disposed || scrollId !== latestResultsScrollId || router.currentRoute.value.fullPath !== path) return;
    document.getElementById("catalog-results-start")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  });
};

const submitSearch = async () => {
  const normalizedQuery = normalizedSearchText.value;
  if (!canSubmit.value) return;
  const isCatalogSearch = /^\/catalog(?:\/category\/[^/]+)?\/?$/.test(catalogSourcePath(route.path));

  if (isVinQuery.value) {
    if (isMobileViewport.value && !props.inline) isMobileOpen.value = true;
    else isDesktopOpen.value = true;
    vinNotice.value = null;
    resetSuggestionsState();
    const rawVin = normalizedQuery.replace(/^vin[\s:]+/i, "");
    if (rawVin.length !== 17) {
      vinNotice.value = () => copy.value.vinLength.replace("{value}", String(rawVin.length));
      return;
    }
    const forbiddenLetters = [...new Set(rawVin.toUpperCase().match(/[IOQ]/g) || [])];
    if (forbiddenLetters.length) {
      vinNotice.value = () => forbiddenLetters.length === 1 && forbiddenLetters[0] === "O"
        ? copy.value.vinLetterO
        : copy.value.vinLetters.replace("{value}", forbiddenLetters.join(", "))
          .replace("{agreement}", forbiddenLetters.length === 1 ? "ასო არ გამოიყენება" : "ასოები არ გამოიყენება");
      return;
    }
    if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(rawVin)) {
      vinNotice.value = () => copy.value.vinAllowed;
      return;
    }
    const requestId = ++vinRequestId;
    const startingPath = route.fullPath;
    vinController = new AbortController();
    vinPending.value = true;
    try {
      const result = await decodeVehicleVin(vinValue.value, vinController.signal);
      if (disposed || requestId !== vinRequestId || startingPath !== route.fullPath || normalizedQuery !== normalizedSearchText.value) return;
      if ("interest_token" in result && result.interest_token) void vehicleInterest.capture({ lookup_token: result.interest_token });
      vinSearchMarketing.track(result);
      if (result.status === "matched") {
        // A new vehicle starts with all its parts, without stale part/category/
        // engine/price/page filters. Only derived vehicle filters enter the URL.
        const destination = { path: localizedPath("/catalog"), query: { ...result.filters } };
        const searchPath = router.resolve(destination).fullPath;
        // Release the mobile dialog's scroll lock before navigation/scrolling.
        closeAllSearchSurfaces();
        await nextTick();
        await router.push(destination);
        if (router.currentRoute.value.fullPath !== searchPath) return;
        searchText.value = "";
        if (isCatalogSearch) await scrollToCatalogResults(searchPath);
        return;
      }
      if (result.status === "not_in_catalog" || result.status === "no_coverage") {
        const vehicle = result.vehicle;
        const label = [`${vehicle.make} ${vehicle.model}`, vehicle.year, vehicle.variant_label].filter(Boolean).join(" · ");
        vinNotice.value = () => result.status === "no_coverage"
          ? copy.value.vinNoParts.replace("{value}", label)
          : copy.value.vinNoMatch.replace("{value}", label);
      } else {
        vinNotice.value = () => copy.value.vinUnrecognized;
      }
    } catch (error: unknown) {
      if (disposed || requestId !== vinRequestId) return;
      const status = (error as { response?: { status?: number } }).response?.status;
      vinNotice.value = () => status === 429
        ? copy.value.vinRateLimit
        : copy.value.vinUnavailable;
    } finally {
      if (requestId === vinRequestId) { vinPending.value = false; vinController = null; }
    }
    return;
  }

  const refinements: Record<string, string> = {};
  if (isCatalogSearch && !clearCatalogRefinementsOnSubmit.value) {
    for (const key of ["brand", "placement", "side", "in_stock", "on_sale", "min_price", "max_price", "ordering", ...(props.hideVehicleFilters ? ["engine"] : [])]) {
      const rawValue = route.query[key];
      const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
      if (typeof value === "string" && value) refinements[key] = value;
    }
  }
  const query = { ...refinements, ...(normalizedQuery ? { q: normalizedQuery } : {}), ...filterParams.value };
  const searchPath = router.resolve({ path: localizedPath("/catalog"), query }).fullPath;

  closeAllSearchSurfaces();

  await router.push({
    path: localizedPath("/catalog"),
    query,
  });
  clearCatalogRefinementsOnSubmit.value = false;

  if (isCatalogSearch) await scrollToCatalogResults(searchPath);
};

const goToSuggestion = async (suggestion: CatalogProductSuggestion) => {
  const normalizedQuery = normalizedSearchText.value;
  if (normalizedQuery) {
    trackSearchSelection(normalizedQuery, suggestion.display_sku || suggestion.sku);
  }
  closeAllSearchSurfaces();
  const { make, model, year, variant } = filterParams.value;
  await navigateTo({
    path: localizedPath(`/catalog/${suggestion.slug}`),
    query: make && model && year && variant ? { make, model, year, variant } : undefined,
  });
};

const suggestionPriceLabel = (suggestion: CatalogProductSuggestion) => {
  const price = Number(suggestion.price || 0);
  return Number.isFinite(price) ? price.toFixed(2) : "0.00";
};
const suggestionStatusLabel = (suggestion: CatalogProductSuggestion) => {
  if (suggestion.price_available === false) return copy.value.askPrice;
  return suggestion.in_stock ? copy.value.inStock : copy.value.outOfStock;
};
const suggestionStatusClass = (suggestion: CatalogProductSuggestion) => {
  if (suggestion.price_available === false) {
    return "border-warning/20 bg-warning/10 text-warning";
  }

  return suggestion.in_stock
    ? "border-success/20 bg-success/10 text-success"
    : "border-warning/20 bg-warning/10 text-warning";
};

const handleInputKeydown = async (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    closeAllSearchSurfaces();
    return;
  }

  if (event.key === "ArrowDown") {
    if (!showSuggestionList.value) return;
    event.preventDefault();
    activeSuggestionIndex.value =
      activeSuggestionIndex.value < visibleSuggestions.value.length - 1
        ? activeSuggestionIndex.value + 1
        : 0;
    return;
  }

  if (event.key === "ArrowUp") {
    if (!showSuggestionList.value) return;
    event.preventDefault();
    activeSuggestionIndex.value =
      activeSuggestionIndex.value > 0
        ? activeSuggestionIndex.value - 1
        : visibleSuggestions.value.length - 1;
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();

    if (showSuggestionList.value && hasActiveSuggestion.value) {
      await goToSuggestion(visibleSuggestions.value[activeSuggestionIndex.value]!);
      return;
    }

    await submitSearch();
  }
};

const syncSearchTextFromRoute = () => {
  clearCatalogRefinementsOnSubmit.value = false;
  const first = (value: unknown) => String((Array.isArray(value) ? value[0] : value) || "");
  const inCatalog = /^\/catalog(?:\/category\/[^/]+)?\/?$/.test(catalogSourcePath(route.path));
  selectedMake.value = inCatalog ? first(route.query.make) : "";
  selectedModel.value = selectedMake.value ? first(route.query.model) : "";
  selectedYear.value = selectedMake.value ? first(route.query.year) : "";
  selectedVariant.value = selectedModel.value && selectedYear.value ? first(route.query.variant) : "";
  const category = inCatalog ? getCatalogCategorySlugFromPath(route.path) || first(route.query.category) : "";
  const plural = inCatalog ? first(route.query.categories) : "";
  selectedCategories.value = [...new Set((category ? [category] : plural.split(",")).filter(Boolean))].map((value) =>
    categories.value.find((item) => String(item.id) === value)?.slug || value,
  );
  activeSuggestionIndex.value = -1;
};

watch([normalizedSearchText, filtersKey], ([nextValue]) => {
  // Invalidate in-flight responses immediately, before the next debounce starts.
  resetSuggestionsState();
  cancelVinLookup();
  vinNotice.value = null;

  if (isVinQuery.value || !suggestionsEnabled.value) return;

  if (nextValue.length < 2) {
    resetSuggestionsState();
    if (!nextValue.length) {
      void ensureCategoriesLoaded();
    }
    return;
  }

  suggestionsPending.value = true;
  fetchSuggestionsDebounced(latestSuggestionsRequestId.value);
}, { flush: "sync" });

watch(() => route.fullPath, closeAllSearchSurfaces);
watch(headerRouteKey, syncSearchTextFromRoute);

watch(isMobileViewport, (isMobile) => {
  activeSuggestionIndex.value = -1;
  if (props.inline) {
    if (!isMobile) closeMobileSheet();
    return;
  }
  if (isMobile) {
    closeDesktopPanel();
    return;
  }

  closeMobileSheet();
});

onMounted(() => {
  compactSearchMounted.value = true;
  // Remove history left by older versions; this panel no longer persists searches.
  try {
    window.localStorage.removeItem("flexdrive-header-searches");
  } catch {
    // Search remains available when browser storage is blocked.
  }
  syncSearchTextFromRoute();
  if (props.inline) void ensureFiltersLoaded();
});

onBeforeUnmount(() => {
  disposed = true;
  cancelVinLookup();
  ++vehicleRequestId;
  resetSuggestionsState();
});

onClickOutside(rootRef, () => {
  if (props.inline ? isDesktopOpen.value : showDesktopPanel.value) {
    closeDesktopPanel();
  }
}, { ignore: ["#header-compact-search", "#header-mobile-suggestions"] });

defineExpose({
  openMobileSheet,
});

</script>

<template>
  <div ref="rootRef" class="w-full min-w-0" data-clarity-mask="true">

    <div v-if="props.inline" class="relative min-w-0">
      <form
        :id="searchInputId + '-form'"
        :role="compactMobileFilters ? undefined : 'search'"
        class="grid min-w-0 grid-cols-1 items-start gap-x-2 md:grid-cols-[minmax(0,1fr)_auto] gap-y-4 max-[639px]:gap-y-2.5 sm:gap-x-3 md:rounded-2xl md:border md:border-header-border md:bg-header-surface/40 md:p-4 min-[1248px]:gap-4"
        :class="[props.hideVehicleFilters ? 'min-[1248px]:grid-cols-[minmax(0,1fr)_auto]' : 'min-[1248px]:grid-cols-[minmax(0,2fr)_minmax(16rem,1.1fr)_auto]', compactMobileFilters ? '!border-0 !bg-transparent !p-0' : '']"
        @submit.prevent="submitSearch"
      >
        <Teleport to="#header-compact-search" :disabled="!compactSearchMounted || !searchInToolbar">
          <div class="min-w-0 max-[1088px]:self-end" :class="props.hideVehicleFilters ? 'order-2 self-end' : 'order-1 md:order-2'">
            <label v-if="!props.hideVehicleFilters" :for="searchInputId + '-inline'" class="sr-only text-sm font-semibold text-text-secondary min-[1089px]:not-sr-only min-[1089px]:mb-2 min-[1089px]:block">{{ copy.partOrVin }}</label>
            <button
              v-if="compactMobileFilters" type="button" aria-haspopup="dialog" :aria-expanded="isMobileOpen"
              :aria-label="searchPlaceholder"
              class="header-search-control flex h-12 w-full min-w-0 items-center gap-2 rounded-xl border border-header-border bg-header-surface px-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary max-[639px]:h-10 max-[639px]:px-2.5"
              @click="openMobileSheet"
            >
              <BaseIcon name="search" :size="18" class="shrink-0 text-text-muted" aria-hidden="true" />
              <span data-clarity-mask="true" class="min-w-0 truncate" :class="normalizedSearchText ? 'text-text-primary' : 'text-text-muted'">{{ normalizedSearchText || copy.partOrVinCode }}</span>
            </button>
            <div v-else class="header-search-control flex h-12 min-w-0 items-center gap-2 rounded-xl border border-header-border bg-header-surface px-3 transition-colors focus-within:border-accent-primary focus-within:bg-surface max-[639px]:h-10 max-[639px]:gap-1.5 max-[639px]:px-2.5" :class="searchInToolbar ? 'max-[1088px]:pr-1' : ''">
              <BaseIcon name="search" :size="18" class="shrink-0 text-text-muted" aria-hidden="true" />
              <input
                :id="searchInputId + '-inline'" :form="searchInputId + '-form'" name="q" ref="mobileInputRef"
                v-model="searchText" type="search"
                :placeholder="compactSearchMounted && isMobileViewport ? copy.partOrVinCode : searchPlaceholder" :aria-label="searchPlaceholder"
                role="combobox" aria-autocomplete="list" aria-haspopup="listbox"
                :aria-expanded="suggestionListOpen('inline')"
                :aria-controls="suggestionListOpen('inline') ? suggestionListId('inline') : undefined"
                :aria-activedescendant="activeSuggestionId('inline')"
                autocomplete="off" spellcheck="false" maxlength="255"
                class="header-search-input h-full min-w-0 flex-1 bg-transparent text-base text-text-primary placeholder:text-text-muted focus:outline-none sm:text-sm max-[849px]:placeholder:text-[12px] max-[639px]:placeholder:text-xs max-[639px]:text-sm"
                @focus="openDesktopPanel" @click="openDesktopPanel" @keydown="handleInputKeydown"
              />
              <BaseButton
                v-if="searchInToolbar || props.compactCatalogLayout"
                type="submit"
                :form="searchInputId + '-form'"
                :disabled="!canSubmit"
                class="h-10 !min-h-0 shrink-0 rounded-lg px-3 text-sm max-[849px]:h-8 max-[849px]:!px-2 max-[849px]:!py-1 max-[849px]:text-xs max-[659px]:h-6 max-[659px]:!py-0 max-[659px]:text-[10px]"
                :class="{ 'min-[769px]:hidden': !searchInToolbar }"
              >{{ copy.search }}</BaseButton>
            </div>
          </div>
        </Teleport>
        <div class="contents">
          <HeaderSearchFilters
            :locale="props.locale"
            v-if="!props.hideVehicleFilters && !compactMobileFilters"
            embedded
            class="order-2 min-w-0 md:order-1 md:col-span-2 min-[1248px]:col-span-1"
            :make="selectedMake" :model="selectedModel" :year="selectedYear"
            :selected-categories="selectedCategories" :category-options="categoryOptions"
            :make-options="makeOptions" :model-options="modelOptions" :year-options="yearOptions"
            :categories-pending="categoriesPending" :makes-pending="makesPending"
            :vehicle-pending="vehiclePending" :error="filterError" :can-submit="canSubmit"
            :can-clear="canClear"
            @open-filter="dismissSuggestions"
            @make="updateMake" @model="updateModel" @year="updateYear"
            @categories="selectedCategories = $event" @search="submitSearch"
            @clear="clearFilters" @retry="ensureFiltersLoaded"
          />
          <div v-show="!compactMobileFilters" class="order-3 grid md:max-[1088px]:hidden max-[659px]:!grid-rows-[2.5rem] max-[639px]:!grid-rows-[2rem]" :class="[props.hideVehicleFilters ? 'grid-rows-[3rem]' : 'grid-rows-[3rem] md:grid-rows-[1.25rem_3rem] md:gap-2', { 'max-[768px]:hidden': props.compactCatalogLayout }]">
            <button v-if="canClear && !props.hideVehicleFilters" type="button" class="hidden h-5 items-center justify-start rounded text-sm font-semibold text-text-secondary transition-colors hover:text-accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary min-[1089px]:inline-flex" @click="clearFilters">{{ copy.clear }}</button>
            <BaseButton type="submit" :disabled="!canSubmit" class="h-12 shrink-0 rounded-xl px-4 sm:min-w-[112px] sm:px-6 min-[1248px]:min-w-[132px] min-[1248px]:px-7 max-[767px]:w-full max-[767px]:text-base max-[659px]:h-10 max-[659px]:!min-h-0 max-[659px]:!py-2 max-[659px]:text-sm max-[639px]:h-8 max-[639px]:!py-1 max-[639px]:text-xs" :class="props.hideVehicleFilters ? 'row-start-1' : 'row-start-1 md:row-start-2'">{{ copy.search }}</BaseButton>
          </div>
        </div>
      </form>
      <Teleport to="#header-mobile-suggestions" :disabled="!compactSearchMounted || !feedbackInToolbar">
        <div v-if="!compactMobileFilters && isVinQuery && vinMessage" class="mt-3 rounded-xl border border-header-border bg-header-surface px-4 py-3 text-sm leading-6 max-[767px]:mb-3" role="status" aria-live="polite">

          <p class="text-warning">{{ vinMessage }}</p>
        </div>
        <div
          v-if="isDesktopOpen && suggestionsEnabled && normalizedSearchText && !isVinQuery"
          :class="!props.hideVehicleFilters && !compactMobileFilters ? 'max-[767px]:top-12 max-[639px]:top-10' : ''"
          class="header-search-scroll absolute inset-x-0 top-full z-50 mt-3 max-h-[min(28rem,55dvh)] overflow-y-auto overscroll-contain rounded-2xl border border-header-border bg-surface p-3 shadow-[0_24px_60px_-20px_var(--shadow-color)] sm:p-4" aria-live="polite" :aria-busy="suggestionsPending">
          <p v-if="showTypingHint" class="text-sm text-text-muted">{{ copy.typingHint }}</p>
          <p v-else-if="suggestionsPending" class="text-sm text-text-muted">{{ copy.loading }}</p>
          <p v-else-if="suggestionsError" class="text-sm text-warning">{{ copy.resultsError }}</p>
          <ul v-else-if="showSuggestionList" :id="suggestionListId('inline')" role="listbox" class="space-y-2" :aria-label="copy.results">
            <li v-for="(suggestion, index) in visibleSuggestions" :key="suggestion.id" role="presentation">
              <button
                type="button" role="option" tabindex="-1"
                :id="suggestionOptionId('inline', index)"
                :aria-selected="index === activeSuggestionIndex"
                class="grid min-h-20 w-full grid-cols-[3rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 rounded-lg border p-3 text-left transition-colors sm:flex sm:items-center sm:gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                :class="index === activeSuggestionIndex ? 'border-accent-primary bg-accent-soft' : 'border-border-default bg-surface hover:bg-surface-2'"
                @click="goToSuggestion(suggestion)"
              >
                <span class="row-span-2 block h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-2 sm:h-14 sm:w-14">
                  <BasePicture
                    product-image
                    :data="suggestion.primary_image.desktop || suggestion.primary_image.tablet || suggestion.primary_image.mobile ? suggestion.primary_image : cardPlaceholderImage"
                    :alt="suggestion.primary_image.alt_text || suggestion.name" preset="search" fit="contain" lazy
                  />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="header-search-result-title block text-sm font-semibold text-text-primary">{{ suggestion.name }}</span>
                  <span class="mt-1 block text-xs text-text-muted">{{ suggestion.fitment_summary }}</span>
                  <span class="mt-1 inline-flex rounded-md border px-2 py-0.5 text-xs" :class="suggestionStatusClass(suggestion)">{{ suggestionStatusLabel(suggestion) }}</span>
                </span>
                <span class="col-start-2 min-w-0 max-w-full text-left text-sm font-bold text-accent-primary sm:shrink-0 sm:text-right">{{ suggestion.price_available === false ? copy.askPrice : `${suggestionPriceLabel(suggestion)} GEL` }}</span>
              </button>
            </li>
          </ul>
          <p v-else-if="showNoResults" class="text-sm text-text-secondary">{{ copy.noResults }}</p>
          <BaseButton v-if="showSuggestionList" variant="ghost" class="mt-3 w-full items-center justify-center" @click="submitSearch">
            <span>{{ copy.viewResults }}</span>
            <span aria-hidden="true">→</span>
          </BaseButton>
        </div>

      </Teleport>
    </div>

    <div v-if="!props.inline && !props.sheetOnly" class="relative hidden md:block">
      <form
        class="header-search-control flex items-center gap-2 rounded-[16px] border border-header-border bg-header-surface p-1.5 transition-colors focus-within:border-accent-primary focus-within:bg-surface"
        role="search"
        @submit.prevent="submitSearch"
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center text-text-secondary" aria-hidden="true">
          <BaseIcon name="search" :size="18" />
        </span>
        <input
          :id="searchInputId + '-desktop'"
          name="q"
          v-model="searchText"
          type="search"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
          role="combobox" aria-autocomplete="list" aria-haspopup="listbox"
          :aria-expanded="suggestionListOpen('desktop')"
          :aria-controls="suggestionListOpen('desktop') ? suggestionListId('desktop') : undefined"
          :aria-activedescendant="activeSuggestionId('desktop')"
          autocomplete="off"
          spellcheck="false"
          maxlength="255"
          class="header-search-input h-11 min-w-0 flex-1 bg-transparent px-1 text-[15px] text-text-primary placeholder:text-text-muted focus:outline-none"
          @focus="openDesktopPanel"
          @click="openDesktopPanel"
          @keydown="handleInputKeydown"
        />
        <BaseButton type="submit" :disabled="!canSubmit">{{ copy.search }}</BaseButton>
      </form>
      <transition name="header-search-panel">
        <div
          v-if="showDesktopPanel"
          class="header-search-panel header-search-scroll absolute inset-x-0 top-[calc(100%+12px)] z-50 overflow-y-auto overscroll-contain rounded-[20px] border border-header-border bg-surface p-4 shadow-[0_28px_60px_-28px_var(--shadow-color)] md:p-5"
          @keydown.esc.stop="closeDesktopPanel"
        >
          <HeaderSearchFilters
            :locale="props.locale"
            :make="selectedMake" :model="selectedModel" :year="selectedYear"
            :selected-categories="selectedCategories" :category-options="categoryOptions"
            :make-options="makeOptions" :model-options="modelOptions" :year-options="yearOptions"
            :categories-pending="categoriesPending" :makes-pending="makesPending"
            :vehicle-pending="vehiclePending" :error="filterError" :can-submit="canSubmit"
            :can-clear="canClear"
            @open-filter="dismissSuggestions"
            @make="updateMake" @model="updateModel" @year="updateYear"
            @categories="selectedCategories = $event" @search="submitSearch"
            @clear="clearFilters" @retry="ensureFiltersLoaded"
          />
          <div data-clarity-mask="true" v-if="isVinQuery && vinMessage" class="mt-4 space-y-2 border-t border-border-default pt-4 text-sm" role="status" aria-live="polite">

            <p class="text-warning">{{ vinMessage }}</p>

          </div>
          <div v-if="suggestionsEnabled && normalizedSearchText && !isVinQuery" class="mt-4 border-t border-border-default pt-4" aria-live="polite" :aria-busy="suggestionsPending">
            <p v-if="showTypingHint" class="text-sm text-text-muted">{{ copy.typingHint }}</p>
            <p v-else-if="suggestionsPending" class="text-sm text-text-muted">{{ copy.loading }}</p>
            <p v-else-if="suggestionsError" class="text-sm text-warning">{{ copy.resultsError }}</p>
            <ul v-else-if="showSuggestionList" :id="suggestionListId('desktop')" role="listbox" class="space-y-2" :aria-label="copy.results">
              <li v-for="(suggestion, index) in visibleSuggestions" :key="suggestion.id" role="presentation">
                <button
                  type="button" role="option" tabindex="-1"
                :id="suggestionOptionId('desktop', index)"
                :aria-selected="index === activeSuggestionIndex"
                  class="flex min-h-20 w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                  :class="index === activeSuggestionIndex ? 'border-accent-primary bg-accent-soft' : 'border-border-default bg-surface hover:bg-surface-2'"
                  @click="goToSuggestion(suggestion)"
                >
                  <span class="block h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                    <BasePicture
                      product-image
                      :data="suggestion.primary_image.desktop || suggestion.primary_image.tablet || suggestion.primary_image.mobile ? suggestion.primary_image : cardPlaceholderImage"
                      :alt="suggestion.primary_image.alt_text || suggestion.name" preset="search" fit="contain" lazy
                    />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="header-search-result-title block text-sm font-semibold text-text-primary">{{ suggestion.name }}</span>
                    <span class="mt-1 block text-xs text-text-muted">{{ suggestion.fitment_summary }}</span>
                    <span class="mt-1 inline-flex rounded-md border px-2 py-0.5 text-xs" :class="suggestionStatusClass(suggestion)">{{ suggestionStatusLabel(suggestion) }}</span>
                  </span>
                  <span class="shrink-0 text-right text-sm font-bold text-accent-primary">{{ suggestion.price_available === false ? copy.askPrice : `${suggestionPriceLabel(suggestion)} GEL` }}</span>
                </button>
              </li>
            </ul>
            <p v-else-if="showNoResults" class="text-sm text-text-secondary">{{ copy.noResults }}</p>
            <BaseButton v-if="showSuggestionList" variant="ghost" class="mt-3 w-full items-center justify-center" @click="submitSearch">
              <span>{{ copy.viewResults }}</span>
              <span aria-hidden="true">→</span>
            </BaseButton>
          </div>
        </div>
      </transition>
    </div>

    <button
      v-if="!props.inline && !props.hideMobileTrigger && !props.sheetOnly"
      type="button"
      class="flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border border-header-border bg-header-surface px-4 text-left text-sm text-text-secondary md:hidden"
      @click="openMobileSheet"
    >
      <BaseIcon name="search" :size="18" />
      <span class="min-w-0 truncate">{{ mobileTriggerLabel }}</span>
    </button>

    <Dialog :open="isMobileOpen && (!props.inline || compactMobileFilters)" :initial-focus="compactMobileFilters ? mobileInputRef : undefined" class="relative z-[70] min-[769px]:hidden" @close="closeMobileSheet">
      <div class="fixed inset-0 bg-text-primary/40" aria-hidden="true" />
      <div class="fixed inset-0 flex">
        <DialogPanel class="flex h-[100dvh] w-full min-w-0 flex-col bg-surface">
          <div class="shrink-0 border-b border-header-border px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <div class="mb-3 flex items-center justify-between gap-3">
              <DialogTitle class="text-base font-bold text-text-primary">{{ copy.search }}</DialogTitle>
              <BaseButton variant="ghost" :aria-label="copy.closeSearch" @click="closeMobileSheet">
                <span aria-hidden="true" class="text-2xl leading-none">×</span>
              </BaseButton>
            </div>
            <form role="search" class="header-search-control flex items-center gap-2 rounded-lg border border-header-border bg-header-surface px-3 focus-within:border-accent-primary" @submit.prevent="submitSearch">
              <BaseIcon name="search" :size="18" class="shrink-0 text-text-muted" />
              <input
                :id="searchInputId + '-mobile'" name="q"
                ref="mobileInputRef" v-model="searchText" type="search"
                :placeholder="searchPlaceholder" :aria-label="searchPlaceholder"
                role="combobox" aria-autocomplete="list" aria-haspopup="listbox"
                :aria-expanded="suggestionListOpen('mobile')"
                :aria-controls="suggestionListOpen('mobile') ? suggestionListId('mobile') : undefined"
                :aria-activedescendant="activeSuggestionId('mobile')"
                autocomplete="off" spellcheck="false" maxlength="255"
                class="header-search-input h-12 min-w-0 flex-1 bg-transparent text-base text-text-primary placeholder:text-text-muted placeholder:text-[13px] focus:outline-none"
                @focus="resumeSuggestions" @click="resumeSuggestions" @keydown="handleInputKeydown"
              />
            </form>
          </div>
          <div class="header-search-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
            <HeaderSearchFilters
              :locale="props.locale"
              :make="selectedMake" :model="selectedModel" :year="selectedYear"
              :selected-categories="selectedCategories" :category-options="categoryOptions"
              :make-options="makeOptions" :model-options="modelOptions" :year-options="yearOptions"
              :categories-pending="categoriesPending" :makes-pending="makesPending"
              :vehicle-pending="vehiclePending" :error="filterError" :can-submit="canSubmit"
              :can-clear="canClear" :hide-actions="compactMobileFilters"
              @open-filter="dismissSuggestions"
              @make="updateMake" @model="updateModel" @year="updateYear"
              @categories="selectedCategories = $event" @search="submitSearch"
              @clear="clearFilters" @retry="ensureFiltersLoaded"
            />
            <div data-clarity-mask="true" v-if="isVinQuery && vinMessage" class="mt-4 space-y-2 border-t border-border-default pt-4 text-sm" role="status" aria-live="polite">

            <p class="text-warning">{{ vinMessage }}</p>

          </div>
          <div v-if="suggestionsEnabled && normalizedSearchText && !isVinQuery" class="mt-4 border-t border-border-default pt-4" aria-live="polite" :aria-busy="suggestionsPending">
              <p v-if="showTypingHint" class="text-sm text-text-muted">{{ copy.typingHint }}</p>
              <p v-else-if="suggestionsPending" class="text-sm text-text-muted">{{ copy.loading }}</p>
              <p v-else-if="suggestionsError" class="text-sm text-warning">{{ copy.resultsError }}</p>
              <ul v-else-if="showSuggestionList" :id="suggestionListId('mobile')" role="listbox" class="space-y-2" :aria-label="copy.results">
                <li v-for="(suggestion, index) in visibleSuggestions" :key="suggestion.id" role="presentation">
                  <button
                    type="button" role="option" tabindex="-1"
                :id="suggestionOptionId('mobile', index)"
                :aria-selected="index === activeSuggestionIndex"
                    class="flex w-full items-start gap-3 rounded-lg border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                    :class="index === activeSuggestionIndex ? 'border-accent-primary bg-accent-soft' : 'border-border-default bg-surface'"
                    @click="goToSuggestion(suggestion)"
                  >
                    <span class="block h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                      <BasePicture
                        product-image
                        :data="suggestion.primary_image.desktop || suggestion.primary_image.tablet || suggestion.primary_image.mobile ? suggestion.primary_image : cardPlaceholderImage"
                        :alt="suggestion.primary_image.alt_text || suggestion.name" preset="search" fit="contain" lazy
                      />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="header-search-result-title block text-sm font-semibold text-text-primary">{{ suggestion.name }}</span>
                      <span class="mt-1 block text-xs text-text-muted">{{ suggestion.fitment_summary }}</span>
                      <span class="mt-1 block text-sm font-bold text-accent-primary">{{ suggestion.price_available === false ? copy.askPrice : `${suggestionPriceLabel(suggestion)} GEL` }}</span>
                      <span class="mt-1 inline-flex rounded-md border px-2 py-0.5 text-xs" :class="suggestionStatusClass(suggestion)">{{ suggestionStatusLabel(suggestion) }}</span>
                    </span>
                  </button>
                </li>
              </ul>
              <p v-else-if="showNoResults" class="text-sm text-text-secondary">{{ copy.noResults }}</p>
              <BaseButton v-if="showSuggestionList && !compactMobileFilters" variant="ghost" class="mt-3 w-full justify-between" @click="submitSearch">
                <span>{{ copy.viewResults }}</span>
                <span aria-hidden="true">→</span>
              </BaseButton>
            </div>
          </div>
          <div v-if="compactMobileFilters" class="flex shrink-0 items-center gap-3 border-t border-header-border bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <BaseButton v-if="canClear" variant="ghost" size="sm" @click="clearFilters">{{ copy.clear }}</BaseButton>
            <BaseButton class="min-w-0 flex-1" :disabled="!canSubmit" @click="submitSearch">{{ copy.search }}</BaseButton>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  </div>
</template>

<style scoped>
.header-search-control:focus-within {
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus-ring) 18%, transparent);
}
.header-search-input:focus,
.header-search-input:focus-visible {
  outline: none !important;
  box-shadow: none !important;
}
.header-search-panel { max-height: min(720px, calc(100dvh - 160px)); }
.header-search-result-title { overflow-wrap: anywhere; }
.header-search-scroll { scrollbar-width: thin; scrollbar-color: var(--border-muted) transparent; }
.header-search-panel-enter-active,
.header-search-panel-leave-active { transition: opacity 150ms ease, transform 150ms ease; }
.header-search-panel-enter-from,
.header-search-panel-leave-to { opacity: 0; transform: translateY(-4px); }
@media (prefers-reduced-motion: reduce) {
  .header-search-panel-enter-active,
  .header-search-panel-leave-active { transition: none; }
}
</style>
