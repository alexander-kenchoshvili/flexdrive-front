<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { vehicleLocalePath, vehicleCopy } from "~/utils/vehicleLocale";
import { checkoutCount } from "~/utils/commerceCopy";
import { ArrowRightIcon, PhotoIcon } from "@heroicons/vue/24/outline";
import type { VehicleModelCardData } from "~/types/page";
const props = defineProps<{ locale?: HomeLocale; model: VehicleModelCardData; make: { id: number; name: string; slug: string } }>();
const copy = computed(() => vehicleCopy[props.locale ?? "ka"]);
const imageFailed = ref(false);
const imageUrl = computed(() => props.model.image_url?.trim() || "");
const destination = computed(() => props.model.url && /^\/[a-z0-9-]+$/.test(props.model.url)
  ? vehicleLocalePath(props.model.url, props.locale)
  : { path: vehicleLocalePath("/catalog", props.locale), query: { make: props.make.slug, model: props.model.slug } });
watch(imageUrl, () => { imageFailed.value = false; });
</script>

<template>
  <NuxtLink :to="destination" :aria-label="`${make.name} ${model.name} — ${copy.viewParts}`" class="vehicle-model-card group grid min-h-[132px] min-w-0 grid-cols-[43%_minmax(0,1fr)] overflow-hidden rounded-lg border border-border-default bg-surface transition-colors hover:border-accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary">
    <div class="vehicle-model-photo relative flex min-w-0 items-center justify-center overflow-hidden">
      <img v-if="imageUrl && !imageFailed" :src="imageUrl" :alt="`${make.name} ${model.name}`" width="960" height="640" loading="lazy" decoding="async" class="absolute inset-0 h-full w-full object-contain" @error="imageFailed = true" />
      <PhotoIcon v-else class="h-10 w-10 text-text-muted opacity-40" aria-hidden="true" />
    </div>
    <div class="flex min-w-0 flex-col justify-center gap-1.5 py-3 pl-2.5 pr-3">
      <h3 class="upper break-words text-[17px] font-extrabold leading-[22px] text-text-primary group-hover:text-accent-primary">{{ make.name }} {{ model.name }}</h3>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span class="inline-flex rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-bold leading-4 text-accent-primary">{{ copy.allYears }}</span>
        <span class="text-[10px] leading-4 text-text-muted">{{ checkoutCount(locale, model.product_count) }}</span>
      </div>
      <span class="mt-0.5 inline-flex min-h-9 items-center justify-center gap-1 rounded-md bg-accent-primary px-2 py-1.5 text-center text-[11px] font-bold leading-4 text-text-invert transition-colors group-hover:bg-accent-hover">
        {{ copy.viewParts }} <ArrowRightIcon class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </span>
    </div>
  </NuxtLink>
</template>

<style scoped>
.vehicle-model-photo {
  background-color: #fff;
}

.vehicle-model-photo img {
  object-position: left center;
}

@media (max-width: 639px) {
  .vehicle-model-photo img {
    object-fit: cover;
    object-position: center;
  }
}

@media (max-width: 480px), (min-width: 640px) and (max-width: 1023px) {
  .vehicle-model-card {
    grid-template-columns: minmax(0, 1fr);
  }

  .vehicle-model-photo {
    aspect-ratio: 3 / 2;
  }

  .vehicle-model-photo img {
    object-fit: contain;
    object-position: center;
  }
}

@media (min-width: 1024px) and (max-width: 1400px) {
  .vehicle-model-photo img {
    object-fit: cover;
    object-position: center;
  }
}
</style>
