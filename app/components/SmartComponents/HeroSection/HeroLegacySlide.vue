<script setup lang="ts">
import titleFont from "~/assets/fonts/NotoSansGeorgian-ExtraBold.woff2?url";
import { catalogLocalePath } from "~/utils/catalogLocale";
import { sanitizeText } from "~/composables/helpers";
import type { HeroSectionData } from "~/types/page";
import { heroInterfaceCopy, type HeroPreviewLocale } from "~/utils/russianHeroPreview";

const props = defineProps<{
  data: HeroSectionData;
  locale?: HeroPreviewLocale;
}>();

useHead({
  link: [{
    key: "hero-title-font", rel: "preload", as: "font", type: "font/woff2",
    href: titleFont, crossorigin: "anonymous", media: "(max-width: 767px)",
  }],
});

const translated = computed(() => props.locale ? props.data.translations?.[props.locale] : undefined);
const copy = computed(() => props.locale ? heroInterfaceCopy[props.locale] : undefined);
const accentPatterns = {
  ka: /(თანხის\s+გაყოფ(?:ით|ა)|განვად(?:ებით|ება))/giu,
  ru: /(частями|в рассрочку)/giu,
  en: /(split payments|installments)/giu,
};
const heroTitle = computed(() => sanitizeText(translated.value?.title ?? props.data?.title));
const heroTitleParts = computed(() => heroTitle.value
  .split(accentPatterns[props.locale ?? "ka"])
  .map((text, index) => ({ text, accent: index % 2 === 1 })));
const heroSubtitle = computed(() => sanitizeText(translated.value?.subtitle ?? props.data?.subtitle));
const heroPrimaryCtaText = computed(() => sanitizeText(translated.value?.buttonText ?? props.data?.buttonText));

const heroImageData = computed(() => props.data?.image || null);

const hasHeroImage = computed(() =>
  Boolean(
    heroImageData.value?.desktop ||
    heroImageData.value?.tablet ||
    heroImageData.value?.mobile,
  ),
);
const heroImageAlt = computed(() => heroTitle.value || "FlexDrive hero image");

</script>

<template>
  <section
    :lang="locale"
    class="hero-section relative isolate aspect-[375/500] w-full overflow-hidden bg-surface-2"
  >
    <BasePicture
      v-if="hasHeroImage"
      :data="heroImageData"
      :alt="heroImageAlt"
      preset="hero"
      fit="cover"
      position="center center"
      :lazy="false"
      fetchpriority="high"
      preload-mobile
      class="hero-image absolute inset-0 -z-20 h-full w-full max-[767px]:[&_img]:!object-bottom"
    />

    <div
      v-else
      class="hero-fallback absolute inset-0 -z-20"
      aria-hidden="true"
    />

    <div class="hero-overlay absolute inset-0 -z-10" aria-hidden="true" />

    <div class="hero-inner absolute inset-0 z-0">
      <div class="hero-content-frame container-fluid flex h-full items-center">
        <div
          class="hero-copy max-w-[560px] py-8 sm:py-10 md:py-12 lg:max-w-[620px]"
        >
          <p
            class="upper mb-3 inline-flex max-[439px]:hidden min-h-[32px] items-center rounded-full border border-accent-primary/25 bg-surface/80 px-3 text-[14px] font-bold leading-5 text-accent-primary shadow-[0_12px_28px_-24px_var(--shadow-color)] backdrop-blur"
          >
            {{ copy?.quality ?? 'პრემიუმ ხარისხის ავტონაწილები' }}
          </p>

          <h1
            v-if="heroTitle"
            class="hero-title upper text-[22px] font-extrabold leading-[24px] text-text-primary min-[769px]:text-[24px] min-[769px]:leading-8"
          >
            <span
              v-for="(part, index) in heroTitleParts"
              :key="index"
              :class="{ 'text-accent-primary': part.accent }"
            >{{ part.text }}</span>
          </h1>

          <p
            v-if="heroSubtitle"
            class="hero-subtitle max-[439px]:hidden mt-3 max-w-[520px] text-[16px] font-medium leading-[24px] text-text-secondary"
          >
            {{ heroSubtitle }}
          </p>

          <div
            v-if="heroPrimaryCtaText"
            class="mt-5 flex flex-wrap items-center gap-3"
          >
            <BaseButton
              as="nuxt-link"
              :to="catalogLocalePath('/catalog', locale)"
              variant="primary"
              class="upper rounded-[8px] px-5 py-3 text-[14px] leading-5"
            >
              {{ heroPrimaryCtaText }}
            </BaseButton>
          </div>
        </div>
      </div>
    </div>
    <aside class="hero-financing-position" :aria-label="copy?.financing ?? 'კრედოს განვადება და თანხის გაყოფა'">
      <div class="hero-financing-panel">
        <div class="hero-financing-offer">
          <span class="hero-financing-logo-slot">
            <img
              src="/payments/credo-ge.svg"
              :alt="copy ? 'Credo Bank' : 'კრედო ბანკი'"
              width="200"
              height="32"
              class="hero-financing-logo hero-financing-logo--credo"
              decoding="async"
            >
          </span>
          <span class="hero-financing-caption">{{ copy?.installment ?? 'განვადება' }}</span>
        </div>
        <span class="hero-financing-divider" aria-hidden="true" />
        <div class="hero-financing-offer">
          <span class="hero-financing-logo-slot">
            <img
              src="/payments/dayavi.svg"
              :alt="copy ? 'Dayavi' : 'დაყავი'"
              width="100"
              height="40"
              class="hero-financing-logo hero-financing-logo--dayavi"
              decoding="async"
            >
          </span>
          <span class="hero-financing-caption">{{ copy?.splitPayment ?? 'თანხის გაყოფა' }}</span>
        </div>
      </div>
    </aside>
  </section>
</template>

<style scoped>
/* Let desktop/tablet copy set the height instead of clipping it to the image. */
@media (min-width: 768px) {
  .hero-section {
    --hero-min-height: calc(100vw * 470 / 768);
    aspect-ratio: auto;
  }

  .hero-inner {
    position: relative;
    inset: auto;
  }

  .hero-content-frame {
    height: auto;
    min-height: var(--hero-min-height);
  }
}

@media (min-width: 1024px) {
  .hero-section {
    --hero-min-height: calc(100vw * 660 / 1440);
  }

  .hero-title {
    font-size: clamp(32px, 2.5vw, 44px);
    line-height: 1.15;
  }
}

@media (min-width: 1440px) {
  .hero-section {
    --hero-min-height: calc(100vw * 768 / 1920);
  }
}

/* Keep the official SVG colors crisp on an opaque plate in both themes. */
.hero-financing-position {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 12px 13px;
  pointer-events: none;
}

.hero-financing-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) 1px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  width: min(340px, 100%);
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--accent-primary) 35%, #dce3ce);
  border-radius: 16px;
  background: #f8faf4;
  box-shadow: 0 8px 24px -14px rgb(25 40 12 / 35%);
}

.hero-financing-offer {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.hero-financing-logo-slot {
  display: flex;
  width: 100%;
  height: 28px;
  align-items: center;
  justify-content: center;
}

.hero-financing-logo {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: 28px;
  object-fit: contain;
}

.hero-financing-logo--credo {
  width: 180px;
}

.hero-financing-logo--dayavi {
  width: 70px;
}

.hero-financing-caption {
  color: #263619;
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
  text-align: center;
}

.hero-financing-divider {
  height: 38px;
  background: #cfdab9;
}

/* Preserve the parts image on the narrowest phones; larger layouts stay intact. */
@media (max-width: 375px) {
  .hero-financing-position {
    padding: 6px 12px;
  }

  .hero-financing-panel {
    grid-template-columns: minmax(0, 1.45fr) 1px minmax(0, 1fr);
    gap: 8px;
    width: min(300px, 100%);
    padding: 6px 10px;
    border-radius: 12px;
  }

  .hero-financing-offer {
    gap: 3px;
  }

  .hero-financing-logo-slot {
    height: 20px;
  }

  .hero-financing-logo {
    max-height: 20px;
  }

  .hero-financing-logo--credo {
    width: 140px;
  }

  .hero-financing-logo--dayavi {
    width: 50px;
  }

  .hero-financing-divider {
    height: 30px;
  }
}

@media (min-width: 768px) {
  .hero-financing-position {
    align-items: flex-start;
    justify-content: flex-end;
    padding: 20px 24px;
  }

  .hero-financing-panel {
    width: clamp(280px, 27vw, 340px);
  }
}

@media (min-width: 1440px) {
  .hero-financing-position {
    padding: 28px max(32px, calc((100vw - 1320px) / 2));
  }
}

.hero-fallback {
  background: linear-gradient(
    115deg,
    var(--surface) 0%,
    var(--surface-2) 48%,
    var(--accent-soft) 100%
  );
}

.hero-title {
  max-width: 550px;
}

.hero-subtitle {
  max-width: 520px;
}

.hero-copy {
  position: relative;
  z-index: 1;
}

.hero-overlay {
  background:
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--surface) 96%, transparent) 0%,
      color-mix(in srgb, var(--surface) 86%, transparent) 34%,
      color-mix(in srgb, var(--surface) 28%, transparent) 58%,
      transparent 100%
    ),
    linear-gradient(
      0deg,
      color-mix(in srgb, var(--surface) 22%, transparent),
      transparent 42%
    );
}

@media (min-width: 1024px) {
  :deep(.hero-image img) {
    object-fit: cover !important;
    object-position: 58% 38% !important;
  }
}

@media (max-width: 1023px) {
  .hero-title {
    max-width: 430px;
  }

  .hero-subtitle {
    max-width: 370px;
  }
}

@media (min-width: 1440px) {
  .hero-title {
    max-width: 620px;
  }
}

.dark .hero-overlay {
  background:
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--bg-primary) 94%, transparent) 0%,
      color-mix(in srgb, var(--bg-primary) 82%, transparent) 38%,
      color-mix(in srgb, var(--bg-primary) 38%, transparent) 62%,
      color-mix(in srgb, var(--bg-primary) 10%, transparent) 100%
    ),
    linear-gradient(
      0deg,
      color-mix(in srgb, var(--bg-primary) 28%, transparent),
      transparent 48%
    );
}

@media (max-width: 767px) {
  .hero-inner {
    align-items: flex-start;
  }

  .hero-title,
  .hero-subtitle {
    max-width: none;
  }

  .hero-content-frame {
    align-items: flex-start;
  }

  .hero-copy {
    padding-bottom: 24px;
  }

  .hero-overlay {
    background:
      linear-gradient(
        155deg,
        color-mix(in srgb, var(--surface) 98%, transparent) 0%,
        color-mix(in srgb, var(--surface) 96%, transparent) 26%,
        color-mix(in srgb, var(--surface) 78%, transparent) 44%,
        color-mix(in srgb, var(--surface) 34%, transparent) 62%,
        transparent 80%
      ),
      linear-gradient(
        180deg,
        color-mix(in srgb, var(--surface) 22%, transparent) 0%,
        transparent 26%
      );
  }

  .dark .hero-overlay {
    background:
      linear-gradient(
        155deg,
        color-mix(in srgb, var(--bg-primary) 97%, transparent) 0%,
        color-mix(in srgb, var(--bg-primary) 94%, transparent) 24%,
        color-mix(in srgb, var(--bg-primary) 82%, transparent) 42%,
        color-mix(in srgb, var(--bg-primary) 34%, transparent) 60%,
        transparent 78%
      ),
      linear-gradient(
        180deg,
        color-mix(in srgb, var(--bg-primary) 22%, transparent) 0%,
        transparent 20%
      );
  }

  .dark .hero-subtitle {
    color: color-mix(in srgb, var(--text-primary) 92%, var(--surface));
  }
}
@media (max-width: 768px) {
  .hero-copy {
    padding-top: 4px;
  }
}
</style>
