<script setup lang="ts">
import { catalogLocalePath } from "~/utils/catalogLocale";
import { ArrowRightIcon } from "@heroicons/vue/20/solid";
import { sanitizeText } from "~/composables/helpers";
import { heroDestination } from "~/utils/hero";
import type { HeroSlideData } from "~/types/page";

import { heroInterfaceCopy, type HeroPreviewLocale } from "~/utils/russianHeroPreview";

const props = defineProps<{ slide: HeroSlideData; locale?: HeroPreviewLocale }>();
const translated = computed(() => props.locale ? props.slide.translations?.[props.locale] : undefined);
const copy = computed(() => props.locale ? heroInterfaceCopy[props.locale] : undefined);
</script>

<template>
  <div :lang="locale" class="catalog-slide relative isolate h-full w-full overflow-hidden bg-surface-2">
    <div class="catalog-backdrop absolute inset-0 -z-20" aria-hidden="true" />
    <BasePicture
      :data="props.slide.image"
      :alt="sanitizeText(translated?.title ?? props.slide.title)"
      preset="hero"
      fit="contain"
      position="center bottom"
      :lazy="true"
      fetchpriority="low"
      :optimize="false"
      class="catalog-art absolute inset-0 -z-10 h-full w-full"
    />
    <div class="container-fluid relative z-0 flex h-full items-start md:items-center">
      <div class="catalog-copy w-full max-w-[360px] pb-5 pt-3 min-[400px]:pt-4 md:max-w-[44%] md:py-10 lg:max-w-[46%] lg:py-12">
        <p class="upper mb-2 hidden text-[12px] font-bold leading-4 tracking-wide text-accent-primary min-[400px]:block md:mb-3 md:text-[13px] md:leading-5">
          {{ copy?.catalogLabel ?? 'ავტონაწილების კატალოგი' }}
        </p>
        <h2 class="upper text-[23px] font-extrabold leading-[26px] text-text-primary min-[400px]:text-[26px] min-[400px]:leading-[29px] md:text-[24px] md:leading-[30px] lg:text-[32px] lg:leading-[40px] xl:text-[42px] xl:leading-[50px]">
          {{ sanitizeText(translated?.title ?? props.slide.title) }}
        </h2>
        <p v-if="translated?.subtitle ?? props.slide.subtitle" class="mt-2 max-w-[340px] text-[14px] font-medium leading-5 text-text-secondary max-[359px]:hidden md:mt-3 md:text-[15px] md:leading-6 lg:max-w-[440px] lg:text-[17px] lg:leading-[26px]">
          {{ sanitizeText(translated?.subtitle ?? props.slide.subtitle) }}
        </p>
        <BaseButton
          v-if="translated?.buttonText ?? props.slide.buttonText"
          as="nuxt-link"
          :to="catalogLocalePath(heroDestination(props.slide.buttonUrl), heroDestination(props.slide.buttonUrl) === '/catalog' ? locale : undefined)"
          variant="primary"
          class="upper mt-3 min-h-11 rounded-[8px] px-5 py-2.5 text-[14px] leading-5 md:mt-6 md:py-3"
        >
          {{ sanitizeText(translated?.buttonText ?? props.slide.buttonText) }}
          <template #right><ArrowRightIcon class="h-4 w-4" aria-hidden="true" /></template>
        </BaseButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.catalog-slide {
  min-height: calc(100vw * 500 / 375);
}
.catalog-backdrop {
  background:
    radial-gradient(ellipse at 70% 78%, var(--accent-soft), transparent 65%),
    linear-gradient(145deg, var(--surface), var(--surface-2));
}
.dark .catalog-backdrop {
  --studio-x: 50%;
  --studio-y: 76%;
  background:
    radial-gradient(
      ellipse 60% 42% at var(--studio-x) var(--studio-y),
      color-mix(in srgb, var(--text-primary) 17%, transparent),
      transparent 78%
    ),
    radial-gradient(
      ellipse 70% 65% at 95% 100%,
      color-mix(in srgb, var(--brand-primary) 9%, transparent),
      transparent 80%
    ),
    linear-gradient(
      125deg,
      color-mix(in srgb, var(--bg-primary) 35%, #111519),
      color-mix(in srgb, var(--surface-2) 20%, #1c2127)
    );
}
@media (max-width: 767px) {
  .catalog-art { transform: translateY(-24px); }
}
@media (min-width: 768px) {
  .catalog-slide { min-height: calc(100vw * 470 / 768); }
  .dark .catalog-backdrop {
    --studio-x: 78%;
    --studio-y: 65%;
  }
}
@media (min-width: 768px) and (max-width: 1023px) {
  .catalog-art { transform: translateX(5%); }
}
@media (min-width: 1024px) {
  .catalog-slide { min-height: calc(100vw * 660 / 1440); }
}
@media (min-width: 1440px) {
  .catalog-slide { min-height: calc(100vw * 768 / 1920); }
}
</style>
