<script setup lang="ts">
import { vehicleLocalePath, vehicleCopy } from "~/utils/vehicleLocale";
import { homeCountLabel } from "~/utils/homeCopy";
import { checkoutCount } from "~/utils/commerceCopy";
import { ArrowRightIcon } from "@heroicons/vue/20/solid";
import AppBreadcrumbs from "~/components/common/AppBreadcrumbs.vue";
import { sanitizeText } from "~/composables/helpers";
import { sanitizeSvg } from "~/utils/contentSanitizer";
import { buildBreadcrumbStructuredData, serializeStructuredData } from "~/utils/structuredData";
import type { ContentItemData, SmartComponentRenderData } from "~/types/page";
import VehicleModelCard from "./parts/VehicleModelCard.vue";

type VehicleInnerData = SmartComponentRenderData & Partial<ContentItemData>;
const props = defineProps<{ data?: VehicleInnerData }>();
const locale = computed(() => props.data?.displayLocale);
const copy = computed(() => vehicleCopy[locale.value ?? "ka"]);
const config = useRuntimeConfig();
const vehicle = computed(() => props.data?.vehicle);
const makeName = computed(() => sanitizeText(vehicle.value?.make.name));
const iconSvg = computed(() => sanitizeSvg(sanitizeText(props.data?.icon_svg)));
const models = computed(() => vehicle.value?.models ?? []);
const cards = models;
const breadcrumbs = computed(() => (vehicle.value?.breadcrumbs ?? []).map((item, index, items) => ({
  label: item.url === "/" ? copy.value.home : item.url === "/catalog" ? copy.value.catalog : item.name,
  ...(index < items.length - 1 ? { to: vehicleLocalePath(item.url, locale.value) } : {}),
})));
const breadcrumbSchema = computed(() => buildBreadcrumbStructuredData({
  items: breadcrumbs.value,
  siteUrl: String(config.public.siteUrl || "https://localhost:3000"),
  currentPath: vehicle.value?.url,
}));
useHead(() => ({ script: breadcrumbSchema.value ? [{
  key: "vehicle-make-breadcrumb-schema", type: "application/ld+json",
  textContent: serializeStructuredData(breadcrumbSchema.value),
}] : [] }));
</script>

<template>
  <section v-if="vehicle" class="vehicle-make-page py-4 sm:py-6 lg:py-8">
    <div class="container-fluid">
      <AppBreadcrumbs :items="breadcrumbs" />
      <header class="vehicle-make-header mt-5 flex flex-col gap-5 border-b border-border-default pb-6 sm:mt-6 sm:flex-row sm:items-center sm:justify-between lg:pb-8">
        <div class="vehicle-make-heading flex min-w-0 items-start gap-3 sm:items-center sm:gap-5">
          <span v-if="iconSvg" class="vehicle-make-emblem flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-border-default bg-surface p-2.5 text-text-primary sm:h-20 sm:w-20 sm:p-4" aria-hidden="true" v-html="iconSvg" />
          <div class="vehicle-make-copy min-w-0">
            <h1 class="vehicle-make-title upper break-words text-[24px] font-extrabold leading-[34px] text-text-primary sm:text-[32px] sm:leading-[42px]">{{ copy.heading.replace("{name}", makeName) }}</h1>
            <p class="vehicle-make-teaser mt-2 max-w-2xl text-sm leading-6 text-text-secondary">{{ copy.byModel }}</p>
            <p class="vehicle-make-counts mt-2 text-xs font-semibold leading-5 text-text-muted">{{ models.length }} {{ homeCountLabel(locale, models.length, "model") }} <span aria-hidden="true" class="px-1.5">·</span> {{ checkoutCount(locale, vehicle.product_count) }}</p>
          </div>
        </div>
        <NuxtLink :to="{ path: vehicleLocalePath('/catalog', locale), query: { make: vehicle.make.slug } }" class="vehicle-make-all-parts inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-border-default bg-surface px-4 py-2.5 text-sm font-bold text-accent-primary transition-colors hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary">
          {{ copy.allParts.replace("{name}", makeName) }} <ArrowRightIcon class="h-4 w-4" aria-hidden="true" />
        </NuxtLink>
      </header>

      <div class="vehicle-model-section py-6 sm:py-8">
        <h2 class="upper mb-4 text-lg font-extrabold text-text-primary sm:mb-5 sm:text-xl">{{ copy.selectModel }}</h2>
        <div v-if="cards.length" class="vehicle-model-grid grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3">
          <VehicleModelCard :locale="locale" v-for="model in cards" :key="model.id" :model="model" :make="vehicle.make" />
        </div>
        <p v-else class="rounded-xl border border-border-default bg-surface p-6 text-sm leading-6 text-text-secondary">{{ copy.noModels }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.vehicle-make-emblem :deep(svg) { display: block; width: 100%; height: 100%; fill: currentColor; }
.vehicle-make-emblem :deep(svg [fill]:not([fill="none"])) { fill: currentColor; }

@media (min-width: 640px) and (max-width: 1023px) {
  .vehicle-model-grid {
    gap: 20px;
  }
}

@media (max-width: 768px) {
  .vehicle-make-header {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 12px;
  }

  .vehicle-make-emblem {
    width: 56px;
    height: 56px;
    padding: 10px;
  }

  .vehicle-make-heading {
    display: contents;
  }

  .vehicle-make-copy {
    display: contents;
  }

  .vehicle-make-title {
    grid-column: 2;
    grid-row: 1;
    font-size: 20px;
    line-height: 24px;
  }

  .vehicle-make-teaser {
    display: none;
  }

  .vehicle-make-all-parts {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: start;
  }

  .vehicle-make-counts {
    grid-column: 1 / -1;
    grid-row: 3;
    margin-top: -4px;
  }
}

@media (min-width: 769px) {
  .vehicle-make-page {
    padding-block: 20px;
  }

  .vehicle-make-header {
    align-items: center;
    gap: 16px;
    margin-top: 16px;
    padding-bottom: 16px;
  }

  .vehicle-make-heading {
    align-items: center;
    gap: 16px;
  }

  .vehicle-make-emblem {
    width: 64px;
    height: 64px;
    padding: 12px;
  }

  .vehicle-make-title {
    font-size: 24px;
    line-height: 28px;
  }

  .vehicle-make-teaser {
    margin-top: 6px;
    line-height: 20px;
  }

  .vehicle-make-counts {
    margin-top: 6px;
    line-height: 16px;
  }

  .vehicle-make-all-parts {
    align-self: center;
  }

  .vehicle-model-section {
    padding-block: 20px;
  }

  .vehicle-model-section > h2 {
    margin-bottom: 16px;
    line-height: 26px;
  }
}
</style>
