<script setup lang="ts">
import { catalogCopy } from "~/utils/catalogCopy";
import type { HomeLocale } from "~/utils/homeCopy";
import { XMarkIcon } from "@heroicons/vue/24/outline";
import { useDebounceFn } from "@vueuse/core";
import BaseInput from "~/components/common/BaseInput.vue";
import BaseSelect from "~/components/common/BaseSelect.vue";
import CatalogCategoryTree from "./CatalogCategoryTree.vue";
import type {
  CatalogFacetBrand,
  CatalogFacetOption,
  CatalogFilterCategory,
  CatalogVehicleEngine,
  CatalogVehicleMake,
  CatalogVehicleModel,
  CatalogVehicleYear,
} from "~/types/catalog";

type SelectOption = {
  label: string;
  value: string;
  disabled?: boolean;
};

const copy = computed(() => catalogCopy[props.locale ?? "ka"]);
const props = withDefaults(
  defineProps<{
    locale?: HomeLocale;
    categories?: CatalogFilterCategory[];
    brands?: CatalogFacetBrand[];
    placements?: CatalogFacetOption[];
    sides?: CatalogFacetOption[];
    vehicleMakes?: CatalogVehicleMake[];
    vehicleMakesPending?: boolean;
    allowVehicleRefinement?: boolean;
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
    hasAppliedVehicle?: boolean;
    selectedCategoryId?: number | null;
    selectedCategorySlug?: string | null;
    selectedCategorySlugs?: string[];
    linksToCategoryPages?: boolean;
    selectedBrand?: string;
    selectedPlacement?: string;
    selectedSide?: string;
    inStock?: boolean;
    onSale?: boolean;
    minPrice?: string;
    maxPrice?: string;
    disabled?: boolean;
  }>(),
  {
    categories: () => [],
    brands: () => [],
    placements: () => [],
    sides: () => [],
    vehicleMakes: () => [],
    vehicleMakesPending: false,
    allowVehicleRefinement: false,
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
    hasAppliedVehicle: false,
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
    disabled: false,
  },
);

const emit = defineEmits<{
  (e: "update:vehicleMake", value: string): void;
  (e: "update:vehicleModel", value: string): void;
  (e: "update:vehicleYear", value: string): void;
  (e: "update:vehicleEngine", value: string): void;
  (e: "update:selectedCategoryId", value: number | null): void;
  (e: "update:selectedCategorySlugs", value: string[]): void;
  (e: "update:selectedBrand", value: string): void;
  (e: "update:selectedPlacement", value: string): void;
  (e: "update:selectedSide", value: string): void;
  (e: "update:inStock", value: boolean): void;
  (e: "update:onSale", value: boolean): void;
  (e: "update:minPrice", value: string): void;
  (e: "update:maxPrice", value: string): void;
  (e: "resetVehicle"): void;
  (e: "apply"): void;
  (e: "reset"): void;
}>();

const toStringValue = (value: string | number | null) =>
  value === null ? "" : String(value);

const prependAllOption = (label: string, options: SelectOption[]) => [
  { label, value: "" },
  ...options,
];

const vehicleDisabled = computed(() => props.disabled && !props.allowVehicleRefinement);
const vehicleMakeOptions = computed<SelectOption[]>(() =>
  props.vehicleMakes.map((make) => ({
    label: make.name,
    value: make.slug,
  })),
);
const vehicleModelOptions = computed<SelectOption[]>(() =>
  props.vehicleModels.map((model) => ({
    label: model.name,
    value: model.slug,
  })),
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
const brandModel = computed({
  get: () => props.selectedBrand,
  set: (value: string | number | null) => {
    emit("update:selectedBrand", toStringValue(value));
    emit("apply");
  },
});
const placementModel = computed({
  get: () => props.selectedPlacement,
  set: (value: string | number | null) => {
    emit("update:selectedPlacement", toStringValue(value));
    emit("apply");
  },
});
const sideModel = computed({
  get: () => props.selectedSide,
  set: (value: string | number | null) => {
    emit("update:selectedSide", toStringValue(value));
    emit("apply");
  },
});
const minPriceModel = ref(props.minPrice);
const maxPriceModel = ref(props.maxPrice);
const invalidPrice = computed(() => Boolean(minPriceModel.value.trim() && maxPriceModel.value.trim())
  && Number(minPriceModel.value) > Number(maxPriceModel.value));

watch(() => [props.minPrice, props.maxPrice], () => {
  minPriceModel.value = props.minPrice;
  maxPriceModel.value = props.maxPrice;
});

const resetFilters = () => {
  minPriceModel.value = "";
  maxPriceModel.value = "";
  emit("reset");
};

const hasVehicleDraft = computed(() =>
  Boolean(
    props.vehicleMake ||
      props.vehicleModel ||
      props.vehicleYear ||
      props.vehicleEngine,
  ),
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

const emitApplyDebounced = useDebounceFn(() => {
  if (invalidPrice.value || (minPriceModel.value === props.minPrice && maxPriceModel.value === props.maxPrice)) return;
  emit("update:minPrice", minPriceModel.value);
  emit("update:maxPrice", maxPriceModel.value);
  emit("apply");
}, 500);

const toggleCategory = (id: number) => {
  if (props.selectedCategorySlugs.length) {
    const category = props.categories.find(item => item.id === id);
    if (!category) return;
    const matches = (value: string) => value === category.slug || value === String(id);
    emit("update:selectedCategorySlugs", props.selectedCategorySlugs.some(matches)
      ? props.selectedCategorySlugs.filter(value => !matches(value))
      : [...props.selectedCategorySlugs, category.slug]);
  } else {
    emit("update:selectedCategoryId", id);
  }
  emit("apply");
};

const updateQuickFilter = (key: "inStock" | "onSale", value: boolean) => {
  if (key === "inStock") {
    emit("update:inStock", value);
  } else {
    emit("update:onSale", value);
  }
  emit("apply");
};

const getCheckedValue = (event: Event) =>
  (event.target as HTMLInputElement | null)?.checked ?? false;


watch([minPriceModel, maxPriceModel], () => {
  emitApplyDebounced();
});
</script>

<template>
  <aside
    class="catalog-filter-panel rounded-lg border border-border-default bg-surface p-4"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-base font-bold text-text-primary">{{ copy.filters }}</h2>
      <button
        type="button"
        class="text-xs font-semibold text-accent-primary transition-colors duration-200 hover:text-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="disabled"
        @click="resetFilters"
      >
        {{ copy.clear }}
      </button>
    </div>

    <section class="mt-4 border-t border-border-default pt-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <h3 class="text-sm font-bold text-text-primary">{{ copy.byVehicle }}</h3>
          <p class="mt-1 text-xs leading-5 text-text-muted">
            {{ copy.vehicleProgressive }}
          </p>
        </div>
        <button
          type="button"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface-2/70 text-text-muted transition-colors duration-200 hover:border-accent-primary hover:text-accent-primary disabled:cursor-not-allowed disabled:opacity-60"
          :class="{ invisible: !hasVehicleDraft && !hasAppliedVehicle }"
          :disabled="disabled || vehicleOptionsPending"
          :aria-label="copy.clearVehicle"
          :title="copy.clearVehicle"
          @click="emit('resetVehicle')"
        >
          <XMarkIcon class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div class="mt-3 grid gap-2">
        <BaseSelect
          v-model="vehicleMakeModel"
          clearable
          :clear-label="copy.clearMake"
          :options="vehicleMakeOptions"
          :placeholder="vehicleMakesPending ? copy.loadingMakes : copy.make"
          :empty-text="copy.emptyMakes"
          :disabled="vehicleDisabled || vehicleMakesPending"
          :aria-busy="vehicleMakesPending"
        />
        <BaseSelect
          v-model="vehicleModelModel"
          clearable
          :clear-label="copy.clearModel"
          :options="vehicleModelOptions"
          :placeholder="copy.model"
          :empty-text="copy.emptyModels"
          :disabled="vehicleDisabled || vehicleOptionsPending || !vehicleMake"
        />
        <BaseSelect
          v-model="vehicleYearModel"
          clearable
          :clear-label="copy.clearYear"
          :options="vehicleYearOptions"
          :placeholder="copy.year"
          :empty-text="copy.emptyYears"
          :disabled="vehicleDisabled || vehicleOptionsPending || !vehicleMake"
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

    <section class="mt-4 border-t border-border-default pt-4">
      <h3 class="text-sm font-bold text-text-primary">{{ copy.category }}</h3>
      <CatalogCategoryTree
        :locale="locale"
        class="catalog-filter-scroll mt-3 max-h-[420px] overflow-y-auto"
        :categories="categories" :selected-id="selectedCategoryId" :selected-slug="selectedCategorySlug"
        :selected-slugs="selectedCategorySlugs" :links-to-category-pages="linksToCategoryPages"
        :disabled="disabled" @select="toggleCategory" />
    </section>

    <section class="mt-4 border-t border-border-default pt-4">
      <h3 class="text-sm font-bold text-text-primary">{{ copy.refine }}</h3>
      <div class="mt-3 grid gap-2">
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

    <section class="mt-4 border-t border-border-default pt-4">
      <h3 class="text-sm font-bold text-text-primary">{{ copy.quickFilters }}</h3>
      <div class="mt-3 grid gap-2">
        <label
          class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border-default bg-surface px-3 py-2 text-sm font-semibold text-text-secondary transition-colors duration-200 hover:border-accent-primary hover:text-accent-primary"
        >
          <span>{{ copy.inStock }}</span>
          <input
            type="checkbox"
            :checked="inStock"
            :disabled="disabled"
            class="h-4 w-4 accent-[var(--accent-primary)]"
            @change="updateQuickFilter('inStock', getCheckedValue($event))"
          />
        </label>
        <label
          class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border-default bg-surface px-3 py-2 text-sm font-semibold text-text-secondary transition-colors duration-200 hover:border-accent-primary hover:text-accent-primary"
        >
          <span>{{ copy.sale }}</span>
          <input
            type="checkbox"
            :checked="onSale"
            :disabled="disabled"
            class="h-4 w-4 accent-[var(--accent-primary)]"
            @change="updateQuickFilter('onSale', getCheckedValue($event))"
          />
        </label>
      </div>
    </section>

    <section class="mt-4 border-t border-border-default pt-4">
      <h3 class="text-sm font-bold text-text-primary">{{ copy.priceRange }}</h3>
      <div class="mt-3 grid grid-cols-2 gap-2">
        <BaseInput
          v-model="minPriceModel"
          type="number"
          :placeholder="copy.from"
          inputmode="numeric"
          min="0"
        />
        <BaseInput
          v-model="maxPriceModel"
          type="number"
          :placeholder="copy.to"
          inputmode="numeric"
          min="0"
        />
      </div>
      <p v-if="invalidPrice" role="status" class="mt-2 text-xs text-error">{{ copy.invalidPrice }}</p>
    </section>
  </aside>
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

.catalog-filter-scroll {
  scrollbar-width: thin;
  scrollbar-color: var(--accent-primary) var(--surface-2);
}

.catalog-filter-scroll::-webkit-scrollbar {
  width: 8px;
}

.catalog-filter-scroll::-webkit-scrollbar-track {
  border-radius: 999px;
  background: var(--surface-2);
}

.catalog-filter-scroll::-webkit-scrollbar-thumb {
  border: 2px solid var(--surface-2);
  border-radius: 999px;
  background-color: var(--accent-primary);
  background-clip: padding-box;
}

.catalog-filter-scroll::-webkit-scrollbar-thumb:hover {
  background-color: var(--accent-hover);
}

.catalog-filter-scroll::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}
</style>
