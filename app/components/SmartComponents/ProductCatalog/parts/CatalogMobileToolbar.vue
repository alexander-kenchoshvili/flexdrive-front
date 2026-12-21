<script setup lang="ts">
import { uiText } from "~/utils/uiLocale";
import { catalogCopy, catalogCountLabel } from "~/utils/catalogCopy";
import type { HomeLocale } from "~/utils/homeCopy";
import { AdjustmentsHorizontalIcon, XMarkIcon } from "@heroicons/vue/24/outline";

type ActiveFilterKey = "part" | "vehicle" | "category" | `category:${string}` | "brand" | "placement" | "side" | "price" | "in_stock" | "on_sale";
type ActiveFilter = { key: ActiveFilterKey; label: string; value?: string };

const copy = computed(() => catalogCopy[props.locale ?? "ka"]);
const props = withDefaults(
  defineProps<{
    locale?: HomeLocale;
    resultCount?: number;
    vehicleLabel?: string;
    searchQuery?: string;
    activeFilters?: ActiveFilter[];
    activeFilterCount?: number;
    hasActiveFilters?: boolean;
    disabled?: boolean;
  }>(),
  {
    resultCount: 0,
    vehicleLabel: "",
    searchQuery: "",
    activeFilters: () => [],
    activeFilterCount: 0,
    hasActiveFilters: false,
    disabled: false,
  },
);

const t = (value: string) => uiText(props.locale, value);

const emit = defineEmits<{
  (e: "open-filters"): void;
  (e: "remove-vehicle"): void;
  (e: "remove-search"): void;
  (e: "remove-filter", key: ActiveFilterKey): void;
}>();
</script>

<template>
  <div
    class="rounded-[20px] p-0 xs:border border-border-default bg-surface xs:p-3 sm:p-4"
  >
    <button
      v-if="vehicleLabel"
      type="button"
      class="mb-3 hidden min-[769px]:flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-xl border border-border-default bg-accent-soft px-3 py-2 text-center text-xs font-semibold leading-relaxed text-accent-primary transition-colors duration-200 hover:border-accent-primary hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
      :disabled="disabled"
      :aria-label="`${t('მანქანის ფილტრის მოხსნა')} — ${vehicleLabel}`"
      @click="emit('remove-vehicle')"
    >
      <span class="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{{ vehicleLabel }}</span>
      <XMarkIcon class="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>

    <div
      class="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between"
    >
      <button
        type="button"
        class="relative inline-flex min-h-11 items-center gap-2 rounded-[16px] border px-4 py-1 text-sm min-[769px]:min-h-[46px] min-[769px]:py-3 font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60"
        :class="
          hasActiveFilters
            ? 'border-accent-primary/45 bg-accent-primary/10 text-accent-primary'
            : 'border-border-default bg-surface-2/70 text-text-primary hover:border-accent-primary hover:text-accent-primary'
        "
        :disabled="disabled"
        @click="emit('open-filters')"
      >
        <AdjustmentsHorizontalIcon class="h-5 w-5" aria-hidden="true" />
        <span>{{ copy.filterSort }}</span>
        <span v-if="activeFilterCount" class="ml-auto inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft px-1.5 text-xs text-accent-primary min-[769px]:hidden">
          <span class="sr-only">{{ t("აქტიური ფილტრების რაოდენობა:") }} </span>{{ activeFilterCount }}
        </span>
        <span
          v-if="hasActiveFilters"
          class="absolute right-2 top-2 hidden min-[769px]:block h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent-primary"
          aria-hidden="true"
        />
      </button>

      <p class="hidden xs:block text-sm text-text-secondary">
        {{ copy.found }}
        <span class="font-semibold text-text-primary">{{
          props.resultCount
        }}</span>
        {{ catalogCountLabel(locale, resultCount, "product") }}
      </p>
    </div>
    <div v-if="searchQuery || activeFilters.length" class="mt-2 flex min-w-0 flex-wrap gap-2 min-[769px]:hidden" :aria-label="t('არჩეული ძიება და ფილტრები')">
      <button
        v-if="searchQuery" type="button"
        class="inline-flex min-h-9 min-w-0 max-w-full items-center gap-2 rounded-full border border-border-default bg-accent-soft px-3 py-1 text-left text-xs font-semibold text-accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-60"
        :disabled="disabled" :aria-label="`${t('საძიებო სიტყვის მოხსნა')} — ${searchQuery}`"
        @click="emit('remove-search')"
      >
        <span class="min-w-0 [overflow-wrap:anywhere]">{{ searchQuery }}</span>
        <XMarkIcon class="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      <button
        v-for="filter in activeFilters" :key="filter.key" type="button"
        class="inline-flex min-h-9 min-w-0 max-w-full items-center gap-2 rounded-full border border-border-default bg-accent-soft px-3 py-1 text-left text-xs font-semibold text-accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-60"
        :disabled="disabled" :aria-label="`${t('ფილტრის მოხსნა')} — ${filter.value ? `${filter.label}: ${filter.value}` : filter.label}`"
        @click="emit('remove-filter', filter.key)"
      >
        <span class="min-w-0 [overflow-wrap:anywhere]">{{ filter.value || filter.label }}</span>
        <XMarkIcon class="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
