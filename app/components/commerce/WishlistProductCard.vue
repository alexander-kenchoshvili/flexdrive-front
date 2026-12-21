<script setup lang="ts">
import { uiText } from "~/utils/uiLocale";
import type { HomeLocale } from "~/utils/homeCopy";
import { commerceText } from "~/utils/commerceCopy";
import { commerceLocalePath } from "~/utils/commerceLocale";
import {
  ClockIcon,
  ShoppingCartIcon,
  TagIcon,
  TrashIcon,
} from "@heroicons/vue/24/outline";
import BaseButton from "~/components/common/BaseButton.vue";
import BasePicture from "~/components/common/BasePicture.vue";
import WishlistToggleButton from "~/components/commerce/WishlistToggleButton.vue";
import { useCatalogPlaceholderMedia } from "~/composables/catalog/useCatalogPlaceholderMedia";
import type { WishlistItem } from "~/types/commerce";

const props = withDefaults(
  defineProps<{
    item: WishlistItem;
    locale?: HomeLocale;
    addPending?: boolean;
    removePending?: boolean;
  }>(),
  {
    addPending: false,
    removePending: false,
  },
);

const emit = defineEmits<{
  addToCart: [];
  remove: [];
}>();

const { cardPlaceholderImage } = useCatalogPlaceholderMedia();

const resolveImage = () => {
  const asset = props.item.primary_image;
  if (asset?.desktop || asset?.tablet || asset?.mobile) {
    return asset;
  }
  return cardPlaceholderImage;
};

const imageAsset = computed(resolveImage);
const t = (value: string) => uiText(props.locale, commerceText(props.locale, value));
const translation = computed(() => props.locale ? props.item.localized_labels?.[props.locale] : undefined);
const name = computed(() => translation.value?.name || props.item.name);
const category = computed(() => translation.value?.category || props.item.category?.name);
const description = computed(() => translation.value?.short_description || props.item.short_description);
const productUrl = computed(() => commerceLocalePath(
  `/catalog/${props.item.slug}`,
  translation.value?.product_localized ? props.locale : undefined,
));

const formatMoney = (value: string | number | null | undefined) =>
  `${Number(value || 0).toFixed(2)} GEL`;

const hasDiscount = computed(() => {
  const oldPrice = Number(props.item.old_price || 0);
  const currentPrice = Number(props.item.price || 0);
  return oldPrice > currentPrice;
});

const savedAtLabel = computed(() => {
  if (!props.item.saved_at) return null;

  const parsedDate = new Date(props.item.saved_at);
  if (Number.isNaN(parsedDate.getTime())) return null;

  return new Intl.DateTimeFormat(props.locale ?? "ka-GE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsedDate);
});

const availability = computed(() => {
  if (!props.item.in_stock) {
    return {
      label: t("მარაგი ამოიწურა"),
      className: "border-border-default bg-surface text-text-muted",
    };
  }

  if (props.item.stock_qty <= 3) {
    return {
      label: t("მცირე მარაგი"),
      className: "border-warning/25 bg-warning/10 text-warning",
    };
  }

  return {
    label: t("მარაგშია"),
    className: "border-success/25 bg-success/10 text-success",
  };
});
</script>

<template>
  <article
    :class="[
      'group flex h-full flex-col overflow-hidden rounded-[24px] border border-border-default bg-surface shadow-[0_24px_60px_-38px_var(--shadow-color)] transition-colors duration-200',
      item.in_stock ? 'hover:border-accent-primary/40' : '',
    ]"
  >
    <div class="relative overflow-hidden border-b border-border-default">
      <div class="absolute left-3 top-3 z-[2] flex flex-wrap gap-2 sm:left-4 sm:top-4">
        <span
          v-if="item.is_new"
          class="inline-flex rounded-full bg-accent-primary px-2.5 py-1 text-[11px] font-bold text-text-invert"
        >
          {{ t("ახალი") }}
        </span>

        <span
          v-else-if="item.on_sale || hasDiscount"
          class="inline-flex rounded-full bg-error px-2.5 py-1 text-[11px] font-bold text-text-invert"
        >
          {{ t("ფასდაკლება") }}
        </span>
      </div>

      <div class="absolute right-3 top-3 z-[2] sm:right-4 sm:top-4">
        <WishlistToggleButton
          :product-id="item.product_id"
          size="sm"
          :label="t('სასურველებიდან წაშლა')"
        />
      </div>

      <NuxtLink
        :to="productUrl"
        class="relative block aspect-[4/3] overflow-hidden bg-[linear-gradient(135deg,rgba(255,123,44,0.16)_0%,rgba(255,159,75,0.08)_52%,rgba(255,201,104,0.16)_100%)]"
      >
        <BasePicture
          product-image
          :data="imageAsset"
          :alt="name"
          preset="card"
          class="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          lazy
        />

        <div
          v-if="!item.in_stock"
          class="absolute inset-0 flex items-center justify-center bg-surface/72 backdrop-blur-[2px]"
        >
          <span
            class="inline-flex rounded-full border border-border-default bg-surface px-4 py-2 text-xs font-semibold text-text-secondary"
          >
            {{ t("მარაგი ამოიწურა") }}
          </span>
        </div>
      </NuxtLink>
    </div>

    <div class="flex flex-1 flex-col p-3 sm:p-5 md:p-6">
      <div class="flex items-start justify-between gap-3 sm:gap-4">
        <div class="min-w-0">
          <p
            v-if="category"
            class="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-primary"
          >
            {{ category }}
          </p>

          <NuxtLink
            :to="productUrl"
            class="wishlist-title mt-1.5 block text-[20px] font-extrabold leading-tight text-text-primary transition-colors duration-200 hover:text-accent-primary sm:mt-2 sm:text-[22px]"
          >
            {{ name }}
          </NuxtLink>
        </div>
      </div>

      <p
        v-if="description"
        class="wishlist-description mt-2 text-sm leading-6 text-text-secondary sm:mt-3 sm:leading-7"
      >
        {{ description }}
      </p>

      <div class="mt-3 flex flex-wrap items-center gap-2.5 sm:mt-4 sm:gap-3">
        <span
          class="text-[24px] font-extrabold leading-none text-accent-primary sm:text-[28px]"
        >
          {{ formatMoney(item.price) }}
        </span>

        <span
          v-if="hasDiscount && item.old_price"
          class="text-sm text-text-muted line-through"
        >
          {{ formatMoney(item.old_price) }}
        </span>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-2.5">
        <span
          :class="[
            'inline-flex rounded-full border px-3 py-1 text-xs font-semibold',
            availability.className,
          ]"
        >
          {{ availability.label }}
        </span>

        <span
          v-if="savedAtLabel"
          class="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-surface-2 px-3 py-1 text-xs font-medium text-text-secondary"
        >
          <ClockIcon class="h-3.5 w-3.5" aria-hidden="true" />
          {{ savedAtLabel }}
        </span>

        <span
          v-if="item.on_sale || hasDiscount"
          class="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-surface-2 px-3 py-1 text-xs font-medium text-text-secondary"
        >
          <TagIcon class="h-3.5 w-3.5" aria-hidden="true" />
          {{ t("მიმდინარე ფასი") }}
        </span>
      </div>

      <div class="mt-auto flex flex-col gap-2 pt-4 sm:gap-3 sm:pt-6">
        <BaseButton
          type="button"
          variant="primary"
          :loading="addPending"
          :disabled="!item.in_stock || addPending || removePending"
          full-width
          @click="emit('addToCart')"
        >
          <template #left>
            <ShoppingCartIcon class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ item.in_stock ? t("კალათაში დამატება") : t("მარაგში არ არის") }}
        </BaseButton>

        <BaseButton
          type="button"
          variant="secondary"
          :loading="removePending"
          :disabled="addPending || removePending"
          full-width
          @click="emit('remove')"
        >
          <template #left>
            <TrashIcon class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t("წაშლა") }}
        </BaseButton>
      </div>
    </div>
  </article>
</template>

<style scoped>
.wishlist-title,
.wishlist-description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
}

.wishlist-title {
  -webkit-line-clamp: 2;
}

.wishlist-description {
  -webkit-line-clamp: 3;
}
</style>
