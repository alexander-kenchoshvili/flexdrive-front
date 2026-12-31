<script setup lang="ts">
import { catalogCopy, catalogCountLabel } from "~/utils/catalogCopy";
import type { HomeLocale } from "~/utils/homeCopy";
import { XMarkIcon } from "@heroicons/vue/24/outline";
import BaseButton from "~/components/common/BaseButton.vue";
import BaseInput from "~/components/common/BaseInput.vue";
import BaseSelect from "~/components/common/BaseSelect.vue";
import CatalogCategoryTree from "./CatalogCategoryTree.vue";
import type {
  CatalogFacetBrand,
  CatalogFacetOption,
  CatalogFilterCategory,
  CatalogSort,
  CatalogVehicleEngine,
  CatalogVehicleMake,
  CatalogVehicleModel,
  CatalogVehicleSelection,
  CatalogVehicleYear,
} from "~/types/catalog";

type CatalogSortOption = {
  label: string;
  value: CatalogSort;
  disabled?: boolean;
};
type SelectOption = {
  label: string;
  value: string;
  disabled?: boolean;
};

const copy = computed(() => catalogCopy[props.locale ?? "ka"]);
const props = withDefaults(
  defineProps<{
    locale?: HomeLocale;
    open?: boolean;
    categories?: CatalogFilterCategory[];
    brands?: CatalogFacetBrand[];
    placements?: CatalogFacetOption[];
    sides?: CatalogFacetOption[];
    vehicleMakes?: CatalogVehicleMake[];
    vehicleMakesPending?: boolean;
    vehicleModels?: CatalogVehicleModel[];
    vehicleYears?: CatalogVehicleYear[];
    vehicleEngines?: CatalogVehicleEngine[];
    vehicleMake?: string;
    vehicleModel?: string;
    vehicleYear?: string;
    vehicleEngine?: string;
    vehicleEngineDisplayValue?: string;
    vehicleEngineOptionsReady?: boolean;
    vehicleOptionsPending?: boolean;
    vehicleOptionsError?: boolean;
    hasInvalidVehicle?: boolean;
    selectedCategoryId?: number | null;
    selectedCategorySlug?: string | null;
    selectedCategorySlugs?: string[];
    selectedBrand?: string;
    selectedPlacement?: string;
    selectedSide?: string;
    inStock?: boolean;
    onSale?: boolean;
    minPrice?: string;
    maxPrice?: string;
    sort?: CatalogSort;
    sortOptions?: CatalogSortOption[];
    disabled?: boolean;
  }>(),
  {
    open: false,
    categories: () => [],
    brands: () => [],
    placements: () => [],
    sides: () => [],
    vehicleMakes: () => [],
    vehicleMakesPending: false,
    vehicleModels: () => [],
    vehicleYears: () => [],
    vehicleEngines: () => [],
    vehicleMake: "",
    vehicleModel: "",
    vehicleYear: "",
    vehicleEngine: "",
    vehicleEngineDisplayValue: "",
    vehicleEngineOptionsReady: true,
    vehicleOptionsPending: false,
    vehicleOptionsError: false,
    hasInvalidVehicle: false,
    selectedCategoryId: null,
    selectedCategorySlug: null,
    selectedCategorySlugs: () => [],
    selectedBrand: "",
    selectedPlacement: "",
    selectedSide: "",
    inStock: false,
    onSale: false,
    minPrice: "",
    maxPrice: "",
    sort: "recommended",
    sortOptions: () => [
      { value: "recommended", label: catalogCopy.ka.recommended },
      { value: "newest", label: catalogCopy.ka.newest },
      { value: "price_asc", label: catalogCopy.ka.priceAsc },
      { value: "price_desc", label: catalogCopy.ka.priceDesc },
    ],
    disabled: false,
  },
);

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:vehicleMake", value: string): void;
  (e: "update:vehicleModel", value: string): void;
  (e: "update:vehicleYear", value: string): void;
  (e: "update:vehicleEngine", value: string): void;
  (e: "resetVehicleDraft"): void;
  (
    e: "apply",
    value: {
      selectedCategoryId: number | null;
      selectedCategorySlugs: string[];
      minPrice: string;
      maxPrice: string;
      sort: CatalogSort;
      selectedBrand: string;
      selectedPlacement: string;
      selectedSide: string;
      inStock: boolean;
      onSale: boolean;
      vehicle: CatalogVehicleSelection;
    },
  ): void;
}>();

const sheetRef = ref<HTMLElement | null>(null);
const draftSelectedCategoryId = ref<number | null>(props.selectedCategoryId);
const draftSelectedCategorySlugs = ref<string[]>([...props.selectedCategorySlugs]);
const draftMinPrice = ref(props.minPrice);
const draftMaxPrice = ref(props.maxPrice);
const draftSort = ref<CatalogSort>(props.sort);
const draftSelectedBrand = ref(props.selectedBrand);
const draftSelectedPlacement = ref(props.selectedPlacement);
const draftSelectedSide = ref(props.selectedSide);
const draftInStock = ref(props.inStock);
const draftOnSale = ref(props.onSale);

let previousBodyOverflow = "";

const toStringValue = (value: string | number | null) =>
  value === null ? "" : String(value);
const prependAllOption = (label: string, options: SelectOption[]) => [
  { label, value: "" },
  ...options,
];

const vehicleMakeOptions = computed<SelectOption[]>(() =>
  props.vehicleMakes.map((make) => ({ label: make.name, value: make.slug })),
);
const vehicleModelOptions = computed<SelectOption[]>(() =>
  props.vehicleModels.map((model) => ({ label: model.name, value: model.slug })),
);
const vehicleYearOptions = computed<SelectOption[]>(() =>
  props.vehicleYears.map((item) => ({
    label: String(item.year),
    value: String(item.year),
  })),
);
const brandOptions = computed<SelectOption[]>(() =>
  prependAllOption(copy.value.allBrands, props.brands.map((brand) => ({
    label: `${brand.name} (${brand.count})`,
    value: String(brand.id) === props.selectedBrand ? props.selectedBrand : brand.slug,
  }))),
);
const placementOptions = computed<SelectOption[]>(() =>
  prependAllOption(copy.value.allPositions, props.placements.map((option) => ({
    label: `${option.label} (${option.count})`,
    value: option.value,
  }))),
);
const sideOptions = computed<SelectOption[]>(() =>
  prependAllOption(copy.value.allSides, props.sides.map((option) => ({
    label: `${option.label} (${option.count})`,
    value: option.value,
  }))),
);

const vehicleMakeModel = computed({
  get: () => props.vehicleMake,
  set: (value: string | number | null) =>
    emit("update:vehicleMake", toStringValue(value)),
});
const vehicleModelModel = computed({
  get: () => props.vehicleModel,
  set: (value: string | number | null) =>
    emit("update:vehicleModel", toStringValue(value)),
});
const vehicleYearModel = computed({
  get: () => props.vehicleYear,
  set: (value: string | number | null) =>
    emit("update:vehicleYear", toStringValue(value)),
});
const sortModel = computed({
  get: () => draftSort.value,
  set: (value: string | number | null) => {
    if (typeof value === "string") {
      draftSort.value = value as CatalogSort;
    }
  },
});
const brandModel = computed({
  get: () => draftSelectedBrand.value,
  set: (value: string | number | null) => {
    draftSelectedBrand.value = toStringValue(value);
  },
});
const placementModel = computed({
  get: () => draftSelectedPlacement.value,
  set: (value: string | number | null) => {
    draftSelectedPlacement.value = toStringValue(value);
  },
});
const sideModel = computed({
  get: () => draftSelectedSide.value,
  set: (value: string | number | null) => {
    draftSelectedSide.value = toStringValue(value);
  },
});

const hasDraftControls = computed(
  () =>
    draftSelectedCategoryId.value !== null ||
    draftSelectedCategorySlugs.value.length > 0 ||
    Boolean(draftMinPrice.value.trim()) ||
    Boolean(draftMaxPrice.value.trim()) ||
    draftSort.value !== "recommended" ||
    Boolean(draftSelectedBrand.value) ||
    Boolean(draftSelectedPlacement.value) ||
    Boolean(draftSelectedSide.value) ||
    draftInStock.value ||
    draftOnSale.value ||
    Boolean(
      props.vehicleMake ||
        props.vehicleModel ||
        props.vehicleYear ||
        props.vehicleEngine,
    ),
);
const invalidPrice = computed(() => Boolean(draftMinPrice.value.trim() && draftMaxPrice.value.trim())
  && Number(draftMinPrice.value) > Number(draftMaxPrice.value));
const canApplyFilters = computed(
  () =>
    !props.disabled &&
    !invalidPrice.value &&
    !props.hasInvalidVehicle &&
    !props.vehicleOptionsPending,
);
const vehicleHelperText = computed(() => {
  if (props.vehicleOptionsError) {
    return copy.value.vehicleError;
  }

  if (props.hasInvalidVehicle) {
    return copy.value.vehicleInvalid;
  }

  return (
    copy.value.vehicleHint
  );
});

const applyFilters = () => {
  if (!canApplyFilters.value) return;

  emit("apply", {
    selectedCategoryId: draftSelectedCategoryId.value,
    selectedCategorySlugs: draftSelectedCategorySlugs.value,
    minPrice: draftMinPrice.value.trim(),
    maxPrice: draftMaxPrice.value.trim(),
    sort: draftSort.value,
    selectedBrand: draftSelectedBrand.value,
    selectedPlacement: draftSelectedPlacement.value,
    selectedSide: draftSelectedSide.value,
    inStock: draftInStock.value,
    onSale: draftOnSale.value,
    vehicle: {
      make: props.vehicleMake,
      model: props.vehicleModel,
      year: props.vehicleYear,
      engine: props.vehicleEngine,
    },
  });
};

const clearDraftFilters = () => {
  draftSelectedCategoryId.value = null;
  draftSelectedCategorySlugs.value = [];
  draftMinPrice.value = "";
  draftMaxPrice.value = "";
  draftSort.value = "recommended";
  draftSelectedBrand.value = "";
  draftSelectedPlacement.value = "";
  draftSelectedSide.value = "";
  draftInStock.value = false;
  draftOnSale.value = false;
  emit("resetVehicleDraft");
};

const selectCategory = (id: number) => {
  if (draftSelectedCategorySlugs.value.length) {
    const category = props.categories.find(item => item.id === id);
    if (!category) return;
    const matches = (value: string) => value === category.slug || value === String(id);
    draftSelectedCategorySlugs.value = draftSelectedCategorySlugs.value.some(matches)
      ? draftSelectedCategorySlugs.value.filter(value => !matches(value))
      : [...draftSelectedCategorySlugs.value, category.slug];
  } else {
    draftSelectedCategoryId.value = id;
  }
};

const handleWindowKeydown = (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    emit("close");
  }
};

const lockBodyScroll = () => {
  if (!import.meta.client) return;
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
};

const unlockBodyScroll = () => {
  if (!import.meta.client) return;
  document.body.style.overflow = previousBodyOverflow;
};

const syncDraftFromProps = () => {
  draftSelectedCategoryId.value = props.selectedCategoryId;
  draftSelectedCategorySlugs.value = [...props.selectedCategorySlugs];
  draftMinPrice.value = props.minPrice;
  draftMaxPrice.value = props.maxPrice;
  draftSort.value = props.sort;
  draftSelectedBrand.value = props.selectedBrand;
  draftSelectedPlacement.value = props.selectedPlacement;
  draftSelectedSide.value = props.selectedSide;
  draftInStock.value = props.inStock;
  draftOnSale.value = props.onSale;
};

watch(
  () => props.open,
  async (isOpen) => {
    if (!import.meta.client) return;

    if (isOpen) {
      syncDraftFromProps();
      lockBodyScroll();
      window.addEventListener("keydown", handleWindowKeydown);
      await nextTick();
      sheetRef.value?.focus();
      return;
    }

    unlockBodyScroll();
    window.removeEventListener("keydown", handleWindowKeydown);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (!import.meta.client) return;
  unlockBodyScroll();
  window.removeEventListener("keydown", handleWindowKeydown);
});
</script>

<template>
  <transition name="catalog-filter-sheet">
    <div
      v-if="open"
      class="fixed inset-0 z-50 bg-[rgba(2,6,23,0.52)] lg:hidden"
      @click="emit('close')"
    >
      <section
        ref="sheetRef"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-mobile-filter-title"
        class="absolute inset-x-0 bottom-0 flex h-[88dvh] flex-col overflow-hidden rounded-t-[22px] border-t border-border-default bg-surface shadow-[0_-18px_48px_rgba(2,6,23,0.38)] outline-none"
        @click.stop
      >
        <div class="flex shrink-0 justify-center px-4 pb-2 pt-3">
          <span class="h-1.5 w-12 rounded-full bg-border-default" aria-hidden="true" />
        </div>

        <div
          class="flex shrink-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-border-default px-4 pb-4 pt-2 sm:px-5"
        >
          <div class="min-w-0 flex-1">
            <h2
              id="catalog-mobile-filter-title"
              class="text-lg font-bold text-text-primary"
            >
              {{ copy.mobileFilters }}
            </h2>
            <p class="mt-1 text-sm leading-5 text-text-secondary">
              {{ copy.mobileHint }}
            </p>
          </div>

          <button
            type="button"
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface-2/70 text-text-secondary transition-colors duration-200 hover:border-accent-primary hover:text-accent-primary"
            :aria-label="copy.closeFilter"
            @click="emit('close')"
          >
            <XMarkIcon class="h-5 w-5" aria-hidden="true" />
          </button>
          <div v-if="hasDraftControls" class="flex w-full justify-end">
            <button
              type="button"
              class="inline-flex min-h-9 items-center rounded text-sm font-semibold text-accent-primary transition-colors duration-200 hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="disabled"
              @click="clearDraftFilters"
            >
              {{ copy.clear }}
            </button>
          </div>
        </div>

        <div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
          <section class="rounded-lg border border-border-default bg-surface-2/55 p-4">
            <h3 class="text-sm font-bold text-text-primary">{{ copy.byVehicle }}</h3>
            <div class="mt-3 grid gap-3 min-[520px]:grid-cols-2">
              <BaseSelect
                v-model="vehicleMakeModel"
                clearable
                :clear-label="copy.clearMake"
                :options="vehicleMakeOptions"
                :placeholder="vehicleMakesPending ? copy.loadingMakes : copy.make"
                :empty-text="copy.emptyMakes"
                :disabled="disabled || vehicleMakesPending"
                :aria-busy="vehicleMakesPending"
              />
              <BaseSelect
                v-model="vehicleModelModel"
                clearable
                :clear-label="copy.clearModel"
                :options="vehicleModelOptions"
                :placeholder="copy.model"
                :empty-text="copy.emptyModels"
                :disabled="disabled || vehicleOptionsPending || !vehicleMake"
              />
              <BaseSelect
                v-model="vehicleYearModel"
                clearable
                :clear-label="copy.clearYear"
                :options="vehicleYearOptions"
                :placeholder="copy.year"
                :empty-text="copy.emptyYears"
                :disabled="disabled || vehicleOptionsPending || !vehicleMake"
              />
            </div>
            <p
              class="mt-2 text-xs leading-5"
              :class="
                hasInvalidVehicle || vehicleOptionsError
                  ? 'text-warning'
                  : 'text-text-muted'
              "
            >
              {{ vehicleHelperText }}
            </p>
          </section>

          <section class="rounded-lg border border-border-default bg-surface-2/55 p-4">
            <h3 class="text-sm font-bold text-text-primary">{{ copy.sort }}</h3>
            <BaseSelect
              v-model="sortModel"
              :options="props.sortOptions"
              :placeholder="copy.sort"
              :disabled="disabled"
              class="mt-3"
            />
          </section>

          <section class="rounded-lg border border-border-default bg-surface-2/55 p-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-bold text-text-primary">{{ copy.category }}</h3>
              <span class="text-xs text-text-muted">{{ categories.length }} {{ catalogCountLabel(locale, categories.length, "option") }}</span>
            </div>

            <CatalogCategoryTree

              :locale="locale"
              class="mt-3" :categories="categories"
              :selected-id="draftSelectedCategoryId" :selected-slugs="draftSelectedCategorySlugs"
              :disabled="disabled" @select="selectCategory" />
          </section>

          <section class="rounded-lg border border-border-default bg-surface-2/55 p-4">
            <h3 class="text-sm font-bold text-text-primary">{{ copy.refine }}</h3>
            <div class="mt-3 grid gap-3 min-[520px]:grid-cols-2">
              <BaseSelect
                v-model="brandModel"
                :options="brandOptions"
                :placeholder="copy.brand"
                :empty-text="copy.emptyBrands"
                :disabled="disabled"
              />
              <BaseSelect
                v-model="placementModel"
                :options="placementOptions"
                :placeholder="copy.position"
                :empty-text="copy.emptyPositions"
                :disabled="disabled"
              />
              <BaseSelect
                v-model="sideModel"
                :options="sideOptions"
                :placeholder="copy.side"
                :empty-text="copy.emptySides"
                :disabled="disabled"
              />
            </div>
          </section>

          <section class="rounded-lg border border-border-default bg-surface-2/55 p-4">
            <h3 class="text-sm font-bold text-text-primary">{{ copy.quickFilters }}</h3>
            <div class="mt-3 flex flex-wrap gap-2">
              <label
                class="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border-default bg-surface px-3 py-2 text-sm font-semibold text-text-secondary"
              >
                <input
                  v-model="draftInStock"
                  type="checkbox"
                  :disabled="disabled"
                  class="h-4 w-4 accent-[var(--accent-primary)]"
                />
                {{ copy.inStock }}
              </label>
              <label
                class="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border-default bg-surface px-3 py-2 text-sm font-semibold text-text-secondary"
              >
                <input
                  v-model="draftOnSale"
                  type="checkbox"
                  :disabled="disabled"
                  class="h-4 w-4 accent-[var(--accent-primary)]"
                />
                {{ copy.sale }}
              </label>
            </div>
          </section>

          <section class="rounded-lg border border-border-default bg-surface-2/55 p-4">
            <h3 class="text-sm font-bold text-text-primary">{{ copy.priceRange }}</h3>
            <div class="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
              <BaseInput
                v-model="draftMinPrice"
                :label="copy.from"
                type="number"
                placeholder="0"
                inputmode="numeric"
                min="0"
                :disabled="disabled"
              />
              <BaseInput
                v-model="draftMaxPrice"
                :label="copy.to"
                type="number"
                placeholder="0"
                inputmode="numeric"
                min="0"
                :disabled="disabled"
              />
            </div>
            <p v-if="invalidPrice" role="status" class="mt-2 text-xs text-error">{{ copy.invalidPrice }}</p>
          </section>
        </div>

        <div
          class="flex shrink-0 items-center gap-3 border-t border-border-default bg-surface px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5"
        >
          <BaseButton
            type="button"
            class="min-w-0 flex-1"
            :full-width="true"
            :loading="vehicleOptionsPending"
            :disabled="!canApplyFilters"
            @click="applyFilters"
          >
            {{ copy.search }}
          </BaseButton>
        </div>
      </section>
    </div>
  </transition>
</template>

<style scoped>
:deep(input[type="number"]) {
  appearance: textfield;
  -moz-appearance: textfield;
}

:deep(input[type="number"]::-webkit-outer-spin-button),
:deep(input[type="number"]::-webkit-inner-spin-button) {
  -webkit-appearance: none;
  margin: 0;
}

.catalog-filter-sheet-enter-active,
.catalog-filter-sheet-leave-active {
  transition: opacity 0.22s ease;
}

.catalog-filter-sheet-enter-active section,
.catalog-filter-sheet-leave-active section {
  transition: transform 0.26s ease;
}

.catalog-filter-sheet-enter-from,
.catalog-filter-sheet-leave-to {
  opacity: 0;
}

.catalog-filter-sheet-enter-from section,
.catalog-filter-sheet-leave-to section {
  transform: translateY(32px);
}

@media (prefers-reduced-motion: reduce) {
  .catalog-filter-sheet-enter-active,
  .catalog-filter-sheet-leave-active,
  .catalog-filter-sheet-enter-active section,
  .catalog-filter-sheet-leave-active section {
    transition: none;
  }
}
</style>
