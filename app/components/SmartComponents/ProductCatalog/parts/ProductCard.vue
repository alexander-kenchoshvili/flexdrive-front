<script setup lang="ts">
import { homeInterface, homeCountLabel, type HomeLocale } from "~/utils/homeCopy";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  TagIcon,
  XCircleIcon,
} from "@heroicons/vue/20/solid";
import BaseButton from "~/components/common/BaseButton.vue";
import BasePicture from "~/components/common/BasePicture.vue";
import WishlistToggleButton from "~/components/commerce/WishlistToggleButton.vue";
import { useCatalogPlaceholderMedia } from "~/composables/catalog/useCatalogPlaceholderMedia";
import ProductCompatibilityBadge from "~/components/catalog/ProductCompatibilityBadge.vue";
import { catalogLocalePath } from "~/utils/catalogLocale";
import type { CatalogProductCardData, CatalogVinContext } from "~/types/catalog";

const props = defineProps<{
  locale?: HomeLocale;
  localizedLink?: boolean;
  product: CatalogProductCardData;
  vinContext?: CatalogVinContext;
  compactOnMobile?: boolean;
  priorityImage?: boolean;
}>();
const copy = computed(() => homeInterface[props.locale ?? "ka"]);

const hasDiscount = computed(
  () =>
    typeof props.product.oldPrice === "number" &&
    props.product.oldPrice > props.product.price,
);
const priceAvailable = computed(() => props.product.priceAvailable !== false);
const formattedPrice = computed(() => props.product.price.toFixed(2));
const formattedOldPrice = computed(() =>
  typeof props.product.oldPrice === "number"
    ? props.product.oldPrice.toFixed(2)
    : "",
);

const { cardPlaceholderImage } = useCatalogPlaceholderMedia();
const productUrl = computed(() => ({
  path: catalogLocalePath(`/catalog/${props.product.slug}`, props.localizedLink ? props.locale : undefined),
  query: props.vinContext,
}));
const imageAsset = computed(() => {
  const asset = props.product.image;

  if (asset?.desktop || asset?.tablet || asset?.mobile) {
    return asset;
  }

  return cardPlaceholderImage;
});

const badge = computed(() => {
  if (props.product.isNew) {
    return {
      label: copy.value.new,
      class: "border-accent-primary bg-accent-primary text-text-invert",
      icon: TagIcon,
    };
  }

  if (props.product.onSale || hasDiscount.value) {
    return {
      label: copy.value.sale,
      class: "border-error bg-error text-text-invert",
      icon: TagIcon,
    };
  }

  return null;
});

const availability = computed(() => {
  if (!priceAvailable.value) {
    return {
      label: copy.value.askPrice,
      class: "border-warning/35 bg-surface text-warning",
      icon: ExclamationCircleIcon,
    };
  }

  if (props.product.inStock === false) {
    return {
      label: copy.value.outOfStock,
      class: "border-error/35 bg-surface text-error",
      icon: XCircleIcon,
    };
  }

  return {
    label: copy.value.inStock,
    class: "border-success/35 bg-surface text-success",
    icon: CheckCircleIcon,
  };
});
const description = computed(() => props.product.card?.description ?? props.product.subtitle ?? "");
const hasDescription = computed(() => Boolean(description.value.trim()));

const productMetaItems = computed(() =>
  [
    props.product.brand ? `${copy.value.brand}: ${props.product.brand}` : "",
  ].filter(Boolean),
);
const analyticsItem = computed(() => ({
  id: props.product.id,
  slug: props.product.slug,
  name: props.product.name,
  sku: props.product.sku,
  manufacturerPartNumber: props.product.manufacturerPartNumber,
  category: props.product.category,
  brand: props.product.brand,
  price: props.product.price,
}));
</script>

<template>
  <article
    :class="{ 'product-card-compact': compactOnMobile }"
    class="product-card-shell group relative flex h-full flex-col overflow-hidden rounded-lg border border-border-default bg-surface shadow-[0_18px_44px_-38px_var(--shadow-color)] transition-[border-color,box-shadow,background-color] duration-200"
  >
    <div class="absolute right-2.5 top-2.5 z-[3]">
      <WishlistToggleButton
        :product-id="product.id"
        :analytics-item="analyticsItem"
        size="sm"
        :label="copy.save"
      />
    </div>

    <NuxtLink
      :to="productUrl"
      class="relative block aspect-[16/11] overflow-hidden border-b border-border-default bg-white focus-visible:outline-none"
    >
      <div class="relative h-full w-full">
        <BasePicture
          product-image
          v-if="imageAsset.desktop || imageAsset.tablet || imageAsset.mobile"
          :data="imageAsset"
          :alt="product.name"
          preset="card"
          fit="contain"
          class="h-full w-full"
          :lazy="!priorityImage"
          :fetchpriority="priorityImage ? 'high' : 'auto'"
          :preload-mobile="priorityImage"
        />

        <div
          v-else
          class="flex h-full w-full items-center justify-center rounded-md border border-dashed border-border-muted bg-white px-4 text-center text-sm font-bold leading-5 text-text-secondary"
        >
          {{ product.name }}
        </div>
      </div>

      <span
        v-if="badge"
        :class="[
          'absolute left-2.5 top-2.5 z-[2] inline-flex min-h-7 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-bold leading-[14px]',
          badge.class,
        ]"
      >
        <component :is="badge.icon" class="h-3.5 w-3.5" aria-hidden="true" />
        {{ badge.label }}
      </span>

    </NuxtLink>

    <div class="flex flex-1 flex-col px-3 py-1 sm:px-4 min-[769px]:py-4">
      <div class="flex min-h-8 items-center justify-between gap-2">
        <p
          class="min-w-0 truncate text-[12px] font-semibold leading-[18px] text-text-muted"
        >
          {{ product.category || copy.autoPart }}
        </p>

        <span
          :class="[
            'inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-bold leading-[14px]',
            availability.class,
          ]"
        >
          <component
            :is="availability.icon"
            class="h-3.5 w-3.5"
            aria-hidden="true"
          />
          {{ availability.label }}
        </span>
      </div>

      <h3
        class="product-card-title mt-1.5 min-h-[42px] text-[15px] font-bold leading-[21px] text-text-primary sm:text-[16px] sm:leading-[22px]"
      >
        <NuxtLink
          :to="productUrl"
          class="transition-colors duration-200 hover:text-accent-primary"
        >
          {{ product.name }}
        </NuxtLink>
      </h3>

      <p
        :class="{ 'product-card-subtitle-empty': !hasDescription }"
        class="product-card-subtitle mt-1.5 min-[769px]:mt-1 min-h-[36px] text-[12px] font-medium leading-[18px] text-text-secondary sm:text-[13px] sm:leading-5"
      >
        {{ description }}
      </p>

      <div
        v-if="product.card?.fitment || productMetaItems.length || (vinContext && product.compatibility?.variant)"
        class="product-card-fitment mt-1.5 min-[769px]:mt-2 min-h-[26px] space-y-1"
      >
        <p v-if="product.card?.fitment" class="text-[13px] font-semibold leading-[18px] text-text-primary">
          {{ product.card.fitment }}
          <NuxtLink v-if="product.card.additional_models" :to="productUrl" class="ml-1 inline-block text-[12px] text-text-secondary underline">
            + {{ locale ? "" : "კიდევ" }} {{ product.card.additional_models }} {{ homeCountLabel(locale, product.card.additional_models, "model") }}
          </NuxtLink>
        </p>
        <p
          v-if="productMetaItems.length"
          class="truncate text-[12px] font-semibold leading-[18px] text-text-muted"
        >
          {{ productMetaItems.join(" · ") }}
        </p>
        <ProductCompatibilityBadge v-if="vinContext" :compatibility="product.compatibility" />
      </div>

      <div class="mt-1.5 min-[769px]:mt-3 flex items-end justify-between gap-2">
        <span
          class="min-w-0 text-[20px] font-extrabold leading-none text-accent-primary sm:text-[22px]"
        >
          {{ formattedPrice }} GEL
        </span>
        <span
          v-if="hasDiscount && typeof product.oldPrice === 'number'"
          class="shrink-0 text-[12px] font-semibold leading-4 text-text-muted line-through sm:text-[13px]"
        >
          {{ formattedOldPrice }} GEL
        </span>
      </div>

      <BaseButton
        as="nuxt-link"
        :to="productUrl"
        variant="primary"
        size="sm"
        :full-width="true"
        class="upper mt-3 !rounded-lg text-[13px] leading-5"
      >
        {{ copy.details }}
        <template #right>
          <ArrowRightIcon class="h-4 w-4" aria-hidden="true" />
        </template>
      </BaseButton>
    </div>
  </article>
</template>

<style scoped>
.product-card-shell {
  --product-card-hover-border: color-mix(
    in srgb,
    var(--accent-primary) 72%,
    transparent
  );
  --product-card-hover-glow: rgba(79, 111, 31, 0.18);
}

:global(html.dark) .product-card-shell {
  --product-card-hover-border: color-mix(
    in srgb,
    var(--accent-primary) 78%,
    transparent
  );
  --product-card-hover-glow: rgba(183, 221, 102, 0.2);
}

.product-card-shell:hover,
.product-card-shell:focus-within {
  border-color: var(--product-card-hover-border);
  box-shadow:
    0 0 0 1px var(--product-card-hover-border),
    0 22px 54px -36px var(--shadow-color),
    0 14px 34px -28px var(--product-card-hover-glow);
}

.product-card-title,
.product-card-subtitle {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
}

.product-card-title {
  -webkit-line-clamp: 2;
}

.product-card-subtitle {
  -webkit-line-clamp: 2;
}

@media (width < 560px) {
  .product-card-compact .product-card-title {
    display: block;
    min-height: 0;
    overflow-wrap: anywhere;
  }

  .product-card-compact .product-card-fitment,
  .product-card-compact .product-card-subtitle {
    min-height: 0;
  }

  .product-card-compact .product-card-subtitle-empty {
    display: none;
  }
}
</style>
