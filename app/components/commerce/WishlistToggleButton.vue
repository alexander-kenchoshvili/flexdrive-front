<script setup lang="ts">
import { HeartIcon as HeartSolidIcon } from "@heroicons/vue/24/solid";
import { HeartIcon as HeartOutlineIcon } from "@heroicons/vue/24/outline";
import { useAuthBootstrap } from "~/composables/useAuthBootstrap";
import type { EcommerceAnalyticsItemInput } from "~/composables/useEcommerceAnalytics";

import { inject, type Ref } from "vue";
import type { HomeLocale } from "~/utils/homeCopy";
import { uiLocaleKey, uiText } from "~/utils/uiLocale";

const locale = inject<Ref<HomeLocale | undefined> | undefined>(uiLocaleKey, undefined);
const t = (value: string) => uiText(locale?.value, value);

const props = withDefaults(
  defineProps<{
    productId: number;
    size?: "sm" | "md";
    label?: string;
    analyticsItem?: EcommerceAnalyticsItemInput | null;
  }>(),
  {
    size: "md",
    label: "სასურველებში შენახვა",
    analyticsItem: null,
  },
);

const globalStore = useGlobalStore();
const wishlistStore = useWishlistStore();
const { ensureAuthResolved } = useAuthBootstrap();
const { trackAddToWishlist } = useEcommerceAnalytics();

const isSaved = computed(() => wishlistStore.hasProduct(props.productId));
const isPending = computed(() => wishlistStore.isMutatingProduct(props.productId));

const sizeClasses = computed(() =>
  props.size === "sm"
    ? "h-9 w-9 rounded-full"
    : "h-11 w-11 rounded-[14px]",
);

const iconClasses = computed(() => (props.size === "sm" ? "h-5 w-5" : "h-6 w-6"));

const buttonClasses = computed(() => [
  "inline-flex items-center justify-center border shadow-[0_10px_22px_-18px_var(--shadow-color)] transition-[border-color,background-color,color,box-shadow] duration-200",
  sizeClasses.value,
  isSaved.value
    ? "border-accent-primary/35 bg-surface text-accent-primary hover:border-accent-primary/50 hover:bg-accent-soft"
    : "border-border-default bg-surface text-text-secondary hover:border-accent-primary/40 hover:bg-surface hover:text-accent-primary",
  isPending.value ? "cursor-default opacity-80" : "cursor-pointer",
]);

const handleClick = async () => {
  if (isPending.value) return;

  const wasSaved = isSaved.value;

  if (!globalStore.authResolved) {
    await ensureAuthResolved();
  }

  try {
    await wishlistStore.toggleItem(props.productId);
    if (!wasSaved && isSaved.value && props.analyticsItem) {
      trackAddToWishlist(props.analyticsItem);
    }
  } catch {
    // Store-level error is enough for v1.
  }
};
</script>

<template>
  <button
    type="button"
    :aria-label="t(label)"
    :aria-pressed="isSaved"
    :title="t(label)"
    :disabled="isPending"
    :class="buttonClasses"
    @click.prevent.stop="handleClick"
  >
    <HeartSolidIcon v-if="isSaved" :class="iconClasses" aria-hidden="true" />
    <HeartOutlineIcon v-else :class="iconClasses" aria-hidden="true" />
  </button>
</template>
