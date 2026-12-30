<script setup lang="ts">
import { Swiper, SwiperSlide } from "swiper/vue";
import { Autoplay } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import type { HeroSectionData } from "~/types/page";
import HeroLegacySlide from "./HeroLegacySlide.vue";
import HeroCatalogSlide from "./HeroCatalogSlide.vue";
import { heroPreviewLocale, heroInterfaceCopy } from "~/utils/russianHeroPreview";

const props = defineProps<{ data: HeroSectionData }>();
const slides = computed(() => (props.data.slides || []).filter((slide) =>
  slide.title && (slide.image?.mobile || slide.image?.tablet || slide.image?.desktop)));
const route = useRoute();
const locale = computed(() => heroPreviewLocale(route.path));
const copy = computed(() => locale.value ? heroInterfaceCopy[locale.value] : undefined);
const activeIndex = ref(0);
const reducedMotion = ref(false);
const modules = [Autoplay];
const autoplay = { delay: 5000, disableOnInteraction: false, pauseOnMouseEnter: false, waitForTransition: false };
let swiper: SwiperInstance | undefined;
let media: MediaQueryList | undefined;

const syncIndex = (instance: SwiperInstance) => { activeIndex.value = instance.realIndex; };
const handleSwiper = (instance: SwiperInstance) => {
  swiper = instance;
  syncIndex(instance);
  if (reducedMotion.value) instance.autoplay.stop();
};
const goToSlide = (index: number) => {
  if (swiper && !swiper.destroyed && !swiper.animating) {
    swiper.slideToLoop(index, reducedMotion.value ? 0 : 650);
  }
};
const syncMotion = () => {
  reducedMotion.value = Boolean(media?.matches);
  if (!swiper || swiper.destroyed) return;
  if (reducedMotion.value) swiper.autoplay.stop();
  else if (!swiper.autoplay.running) swiper.autoplay.start();
};
onMounted(() => {
  media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", syncMotion);
  syncMotion();
});
onBeforeUnmount(() => { media?.removeEventListener("change", syncMotion); });
</script>

<template>
  <section
    v-if="slides.length"
    class="hero-carousel relative overflow-hidden bg-surface-2"
    :lang="locale"
    :aria-roledescription="copy?.carousel ?? 'კარუსელი'"
    :aria-label="copy?.offers ?? 'FlexDrive-ის შეთავაზებები'"
  >
    <Swiper
      :modules="modules"
      :autoplay="autoplay"
      :loop="true"
      :slides-per-view="1"
      :slides-per-group="1"
      :speed="reducedMotion ? 0 : 650"
      :space-between="0"
      :resize-observer="true"
      :watch-overflow="true"
      @swiper="handleSwiper"
      @slide-change="syncIndex"
    >
      <SwiperSlide :inert="activeIndex !== 0" :aria-hidden="activeIndex !== 0" role="group" :aria-label="`1 / ${slides.length + 1}`">
        <HeroLegacySlide :data="data" :locale="locale" />
      </SwiperSlide>
      <SwiperSlide
        v-for="(slide, index) in slides"
        :key="slide.id"
        :inert="activeIndex !== index + 1"
        :aria-hidden="activeIndex !== index + 1"
        role="group"
        :aria-label="`${index + 2} / ${slides.length + 1}`"
      >
        <HeroCatalogSlide
          :slide="slide"
          :locale="locale"
        />
      </SwiperSlide>
    </Swiper>

    <div class="relative z-10 flex min-h-11 items-center justify-center bg-surface" role="group" :aria-label="copy?.chooseBanner ?? 'აირჩიე ბანერი'">
      <button
        v-for="number in slides.length + 1"
        :key="number"
        type="button"
        class="flex h-11 w-11 items-center justify-center rounded-full"
        :aria-label="`${number === 1 ? (copy?.installment ?? 'განვადება') : (copy?.parts ?? 'ავტონაწილები')} — ${copy?.banner ?? 'ბანერი'} ${number}`"
        :aria-current="activeIndex === number - 1 ? 'true' : undefined"
        @click="goToSlide(number - 1)"
      >
        <span class="block h-2 w-2 rounded-full transition-colors duration-200" :class="activeIndex === number - 1 ? 'bg-accent-primary' : 'bg-border-muted'" />
      </button>
    </div>
  </section>
  <HeroLegacySlide v-else :data="data" :locale="locale" />
</template>

<style scoped>
@media (max-width: 767px) {
  /* Reserve the same box before Swiper initializes and after slide changes. */
  .hero-carousel :deep(.swiper) { width: 100%; aspect-ratio: 375 / 500; }
  .hero-carousel :deep(.swiper-slide) { min-width: 100%; }
}

.hero-carousel :deep(.swiper-wrapper) { align-items: stretch; }
.hero-carousel :deep(.swiper-slide) { display: flex; height: auto; }
.hero-carousel :deep(.swiper-slide > *) { flex: 1 1 100%; }
</style>
