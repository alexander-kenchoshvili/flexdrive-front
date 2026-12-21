<script setup lang="ts">
import { uiText } from "~/utils/uiLocale";
import type { HomeLocale } from "~/utils/homeCopy";
import { checkoutCount, commerceText } from "~/utils/commerceCopy";
import { commerceLocalePath } from "~/utils/commerceLocale";
import BaseButton from "~/components/common/BaseButton.vue";
import BasePicture from "~/components/common/BasePicture.vue";
import { useCatalogPlaceholderMedia } from "~/composables/catalog/useCatalogPlaceholderMedia";
import type { CommerceCheckoutSummaryItem } from "~/types/commerce";
import { calculateIncludedCheckoutVat } from "~/utils/checkoutVat";

type SummaryActionAs = "button" | "nuxt-link";

const props = withDefaults(
  defineProps<{
    locale?: HomeLocale;
    items: CommerceCheckoutSummaryItem[];
    itemCount: number;
    subtotal: string;
    total: string;
    showVat?: boolean;
    deliveryPrice?: string | null;
    deliveryLabel?: string;
    deliveryPending?: boolean;
    deliveryError?: string | null;
    errorMessage?: string | null;
    priceChangeMessage?: string | null;
    confirmationLabel?: string;
    submitLabel?: string;
    submitting?: boolean;
    confirming?: boolean;
    requiresConfirmation?: boolean;
    disabled?: boolean;
    secondaryActionLabel?: string;
    secondaryActionTo?: string;
    secondaryActionAs?: SummaryActionAs;
    secondaryActionDisabled?: boolean;
    allowSubmit?: boolean;
    sourceMode?: "cart" | "buy_now";
  }>(),
  {
    errorMessage: null,
    showVat: false,
    deliveryPrice: null,
    deliveryLabel: "",
    deliveryPending: false,
    deliveryError: null,
    priceChangeMessage: null,
    confirmationLabel: "განახლებული მონაცემების დადასტურება",
    submitLabel: "შეკვეთის დადასტურება",
    submitting: false,
    confirming: false,
    requiresConfirmation: false,
    disabled: false,
    secondaryActionLabel: "კალათაში დაბრუნება",
    secondaryActionTo: "/cart",
    secondaryActionAs: "nuxt-link",
    secondaryActionDisabled: false,
    allowSubmit: true,
    sourceMode: "cart",
  },
);
const t = (value: string) => uiText(props.locale, commerceText(props.locale, value));
const localPath = (path: string) => commerceLocalePath(path, props.locale);


defineEmits<{
  confirm: [];
  secondaryAction: [];
}>();

const { cardPlaceholderImage } = useCatalogPlaceholderMedia();

const includedVat = computed(() => calculateIncludedCheckoutVat(props.total));

const formatMoney = (value: string | number | null | undefined) =>
  `${Number(value || 0).toFixed(2)} GEL`;

const resolveThumbnail = (item: CommerceCheckoutSummaryItem) => {
  const asset = item.primary_image;
  if (asset?.desktop || asset?.tablet || asset?.mobile) {
    return asset;
  }
  return cardPlaceholderImage;
};

const priceChangeLabel = (item: CommerceCheckoutSummaryItem) => {
  if (item.price_change_direction === "increase") {
    return t("ფასი გაიზარდა");
  }

  if (item.price_change_direction === "decrease") {
    return t("ფასი შემცირდა");
  }

  return t("ფასი შეიცვალა");
};
</script>

<template>
  <aside
    class="w-full min-w-0 max-w-full overflow-hidden rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
  >
    <div class="flex min-w-0 items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="checkout-copy text-xs font-semibold uppercase tracking-[0.12em] text-accent-primary">
          {{ t("შეკვეთა") }}
        </p>
        <h2 class="checkout-section-title mt-1.5 break-words text-[22px] font-extrabold leading-tight text-text-primary sm:mt-2 sm:text-[18px]">
          {{ t("შეკვეთის დეტალები") }}
        </h2>
      </div>

      <span
        class="inline-flex shrink-0 whitespace-nowrap rounded-full border border-border-default bg-surface-2 px-3 py-1 text-xs font-semibold text-text-secondary"
      >
        {{ checkoutCount(locale, itemCount, "ც.") }}
      </span>
    </div>

    <div class="mt-4 space-y-2.5 sm:mt-6 sm:space-y-3">
      <article
        v-for="item in items"
        :key="item.id"
        class="flex w-full min-w-0 items-center gap-2.5 rounded-[18px] border border-border-default bg-surface-2 p-2.5 sm:gap-3 sm:p-3"
      >
        <div class="h-14 w-14 shrink-0 overflow-hidden rounded-[14px] bg-white/95 sm:h-16 sm:w-16">
          <BasePicture
            product-image
            :data="resolveThumbnail(item)"
            :alt="item.name"
            preset="thumb"
            class="h-full w-full"
            fit="contain"
            lazy
          />
        </div>

        <div class="min-w-0 flex-1">
          <p class="truncate text-[13px] font-bold text-text-primary">
            {{ locale ? item.localized_labels?.[locale]?.name ?? item.name : item.name }}
          </p>
          <p class="checkout-copy mt-1 text-xs text-text-muted">
            {{ checkoutCount(locale, item.quantity, "ცალი") }}
          </p>

          <div
            v-if="item.price_changed"
            class="mt-2 min-w-0 rounded-[14px] border border-warning/30 bg-warning/10 px-3 py-2"
          >
            <p class="break-words text-[11px] font-semibold uppercase tracking-[0.08em] text-warning">
              {{ priceChangeLabel(item) }}
            </p>
            <p class="checkout-copy mt-1 break-words text-[11px] leading-5 text-text-secondary">
              {{ t("იყო {old}, ახლა {new}").replace("{old}", formatMoney(item.price_snapshot)).replace("{new}", formatMoney(item.price)) }}
            </p>
          </div>
        </div>

        <div class="min-w-0 shrink-0 text-right">
          <p class="break-words text-xs font-semibold text-text-primary sm:text-sm">
            {{ formatMoney(item.line_total) }}
          </p>
        </div>
      </article>
    </div>

    <div class="mt-4 space-y-2.5 rounded-[20px] border border-border-default bg-surface-2 p-3 sm:mt-6 sm:space-y-3 sm:p-4">
      <div class="checkout-copy flex min-w-0 items-center justify-between gap-3 text-sm text-text-secondary">
        <span>{{ t("პროდუქტები") }}</span>
        <span class="shrink-0">{{ formatMoney(subtotal) }}</span>
      </div>

      <div class="checkout-copy flex min-w-0 items-center justify-between gap-3 text-sm text-text-secondary">
        <span>{{ deliveryLabel || t("მიწოდება") }}</span>
        <span
          class="shrink-0 font-semibold"
          :class="deliveryError ? 'text-error' : 'text-success'"
        >
          {{
            deliveryPending
              ? t("ითვლება...")
              : deliveryError
                ? t("ვერ დაითვალა")
                : deliveryPrice === null
                  ? t("აირჩიე მისამართი")
                  : Number(deliveryPrice) === 0
                    ? t("უფასო")
                    : formatMoney(deliveryPrice)
          }}
        </span>
      </div>

      <p
        v-if="deliveryError"
        class="checkout-copy break-words text-xs leading-5 text-error"
      >
        {{ deliveryError }}
      </p>

      <div class="flex min-w-0 items-center justify-between gap-3 border-t border-border-default pt-3">
        <span class="shrink-0 text-base font-semibold text-text-primary">{{ t("სულ") }}</span>
        <span class="min-w-0 break-words text-right text-[24px] font-extrabold leading-none text-accent-primary sm:text-[28px]">
          {{ formatMoney(total) }}
        </span>
      </div>
      <div
        v-if="showVat"
        class="checkout-copy flex min-w-0 items-baseline justify-between gap-3 text-xs leading-5 text-text-secondary"
      >
        <span class="min-w-0 break-words">{{ t("მათ შორის დღგ (18%)") }}</span>
        <span class="shrink-0 tabular-nums">
          {{ includedVat !== null ? `${includedVat} GEL` : '—' }}
        </span>
      </div>
    </div>

    <div class="mt-4 hidden space-y-2 sm:mt-6 sm:space-y-3 lg:block">
      <div
        v-if="priceChangeMessage || errorMessage"
        data-checkout-submit-feedback="desktop"
        class="hidden rounded-[20px] px-4 py-3 text-sm break-words lg:block"
        :class="
          priceChangeMessage
            ? 'border border-warning/30 bg-warning/10 text-text-secondary'
            : 'border border-error/30 bg-error/10 text-error'
        "
      >
        {{ t(priceChangeMessage || errorMessage || "") }}
      </div>

      <BaseButton
        v-if="requiresConfirmation"
        type="button"
        variant="primary"
        :loading="confirming"
        :disabled="disabled"
        class="min-w-0 whitespace-normal px-4 py-2.5 text-center text-[12px] leading-tight upper sm:px-6 sm:py-3.5 sm:text-sm"
        full-width
        @click="$emit('confirm')"
      >
        {{ t(confirmationLabel) }}
      </BaseButton>

      <BaseButton
        v-else-if="allowSubmit"
        type="submit"
        variant="primary"
        :loading="submitting"
        :disabled="disabled"
        class="min-w-0 whitespace-normal px-4 py-2.5 text-center text-[12px] leading-tight upper sm:px-6 sm:py-3.5 sm:text-sm"
        full-width
      >
        {{ t(submitLabel) }}
      </BaseButton>

      <BaseButton
        :as="secondaryActionAs"
        :to="secondaryActionAs === 'nuxt-link' ? secondaryActionTo : undefined"
        :type="secondaryActionAs === 'button' ? 'button' : undefined"
        variant="secondary"
        :disabled="secondaryActionDisabled"
        class="min-w-0 whitespace-normal px-4 py-2.5 text-center text-[12px] leading-tight upper sm:px-6 sm:py-3.5 sm:text-sm"
        full-width
        @click="$emit('secondaryAction')"
      >
        {{ t(secondaryActionLabel) }}
      </BaseButton>

      <BaseButton
        v-if="sourceMode === 'buy_now' && !allowSubmit"
        as="nuxt-link"
        :to="localPath('/catalog')"
        variant="secondary"
        class="min-w-0 whitespace-normal px-4 py-2.5 text-center text-[12px] leading-tight upper sm:px-6 sm:py-3.5 sm:text-sm"
        full-width
      >
        {{ t("კატალოგში დაბრუნება") }}
      </BaseButton>
    </div>
  </aside>
</template>
