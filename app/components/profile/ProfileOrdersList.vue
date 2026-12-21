<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { accountOrderCount, accountText } from "~/utils/accountCopy";
import { accountLocalePath } from "~/utils/accountLocale";
import { checkoutCount, commerceText } from "~/utils/commerceCopy";
import OrderRefundSummary from "~/components/commerce/OrderRefundSummary.vue";
import {
  BanknotesIcon,
  CalendarDaysIcon,
  CubeIcon,
} from "@heroicons/vue/24/outline";
import BaseButton from "~/components/common/BaseButton.vue";
import ProfileStatusBadge from "~/components/profile/ProfileStatusBadge.vue";
import { useCommercePresentation } from "~/composables/commerce/useCommercePresentation";
import type {
  OwnedOrderListItem,
  OwnedOrdersSummary,
} from "~/types/commerce";

const props = defineProps<{
  locale?: HomeLocale;
  orders: OwnedOrderListItem[];
  summary: OwnedOrdersSummary | null;
  currentPage: number;
  totalPages: number;
  totalCount: number;
}>();

const t = (value: string) => commerceText(props.locale, accountText(props.locale, value));
const localPath = (path: string) => accountLocalePath(path, props.locale);


const emit = defineEmits<{
  (event: "change-page", page: number): void;
}>();

const { getPaymentMethodLabel, getPaymentStatusLabel } = useCommercePresentation();

const formatDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return t("თარიღი მიუწვდომელია");
  }

  return new Intl.DateTimeFormat(props.locale ?? "ka-GE", {
    dateStyle: "long",
  }).format(date);
};

const formatMoney = (value: string | number) => {
  const amount = Number(value || 0);

  if (Number.isNaN(amount)) {
    return "0.00";
  }

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

const getOrderUnits = (order: OwnedOrderListItem) => {
  if (typeof order.total_quantity === "number" && !Number.isNaN(order.total_quantity)) {
    return order.total_quantity;
  }

  return order.item_count;
};

const summaryCards = computed(() => [
  {
    key: "orders",
    label: t("სულ შეკვეთები"),
    value: String(props.summary?.total_orders ?? props.totalCount),
    helper: t("პროფილის სრული ისტორია"),
    icon: CubeIcon,
  },
  {
    key: "spent",
    label: t("დახარჯული თანხა"),
    value: `${formatMoney(props.summary?.total_spent ?? "0.00")} GEL`,
    helper: t("გაუქმებულების გარეშე"),
    icon: BanknotesIcon,
  },
  {
    key: "last-order",
    label: t("ბოლო შეკვეთა"),
    value: props.summary?.last_order_at
      ? formatDate(props.summary.last_order_at)
      : t("ჯერ არა"),
    helper: t("ყველაზე ახალი აქტივობა"),
    icon: CalendarDaysIcon,
  },
]);

const previousPage = computed(() =>
  props.currentPage > 1 ? props.currentPage - 1 : null,
);

const nextPage = computed(() =>
  props.currentPage < props.totalPages ? props.currentPage + 1 : null,
);

const goToPage = (page: number | null) => {
  if (!page || page === props.currentPage) return;
  emit("change-page", page);
};
</script>

<template>
  <section
    class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:rounded-[28px] sm:p-6 md:p-7"
  >
    <div
      class="flex flex-col gap-3 border-b border-border-default pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-6"
    >
      <div>
        <p
          class="text-xs font-semibold uppercase tracking-[0.14em] text-accent-primary"
        >
          {{ t("შეკვეთების ისტორია") }}
        </p>
        <h2 class="mt-2 text-[24px] font-extrabold leading-tight text-text-primary sm:text-[28px]">
          {{ t("ჩემი შეკვეთები") }}
        </h2>
        <p class="mt-2 text-sm leading-6 text-text-secondary sm:mt-3 sm:leading-7">
          {{ t("გადახედე უკვე შექმნილ შეკვეთებს, მიმდინარე სტატუსებს და შენს აქტივობას ერთ სივრცეში.") }}
        </p>
      </div>

      <div
        class="inline-flex w-fit items-center gap-2 rounded-full border border-border-default bg-surface-2 px-3 py-1.5 text-sm font-semibold text-text-secondary sm:px-4 sm:py-2"
      >
        <CubeIcon class="h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
        {{ accountOrderCount(locale, totalCount) }}
      </div>
    </div>

    <div class="mt-4 grid gap-3 sm:mt-6 md:grid-cols-3">
      <article
        v-for="card in summaryCards"
        :key="card.key"
        class="rounded-[18px] border border-border-default bg-surface-2 px-3 py-3 shadow-[0_18px_44px_-38px_var(--shadow-color)] sm:rounded-[22px] sm:px-4 sm:py-4"
      >
        <div class="flex items-start gap-2.5 sm:gap-3">
          <span
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-accent-primary/20 bg-accent-primary/10 text-accent-primary sm:h-11 sm:w-11 sm:rounded-2xl"
          >
            <component :is="card.icon" class="h-5 w-5" aria-hidden="true" />
          </span>

          <div class="min-w-0">
            <p
              class="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted"
            >
              {{ card.label }}
            </p>
            <p class="mt-1.5 text-base font-extrabold leading-tight text-text-primary sm:mt-2 sm:text-lg">
              {{ card.value }}
            </p>
            <p class="mt-1.5 text-xs leading-5 text-text-secondary sm:mt-2 sm:leading-6">
              {{ card.helper }}
            </p>
          </div>
        </div>
      </article>
    </div>

    <div v-if="orders.length" class="mt-4 space-y-3 sm:mt-6 sm:space-y-4">
      <article
        v-for="order in orders"
        :key="order.public_token"
        class="rounded-[20px] border border-border-default bg-surface-2 px-3.5 py-4 shadow-[0_20px_44px_-38px_var(--shadow-color)] sm:rounded-[22px] sm:px-5 sm:py-5"
      >
        <div class="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 sm:gap-3">
              <p class="text-base font-extrabold text-text-primary sm:text-lg">
                {{ order.order_number }}
              </p>
              <ProfileStatusBadge :status="order.status" />
            </div>

            <div
              class="mt-2 flex flex-col gap-1.5 text-sm text-text-secondary sm:mt-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4"
            >
              <span class="inline-flex items-center gap-2">
                <CalendarDaysIcon
                  class="h-4 w-4 shrink-0 text-text-muted"
                  aria-hidden="true"
                />
                {{ formatDate(order.created_at) }}
              </span>
              <span>{{ checkoutCount(locale, getOrderUnits(order), "ცალი") }}</span>
              <span>{{ t(getPaymentMethodLabel(order.payment_method)) }}</span>
              <span>{{ t(getPaymentStatusLabel(order.payment_status, order.payment_method)) }}</span>
          <OrderRefundSummary :locale="locale" :refund="order.refund_summary" />
            </div>
          </div>

          <div
            class="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3 lg:shrink-0"
          >
            <div class="text-left sm:text-right">
              <p
                class="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted"
              >
                {{ t("ჯამი") }}
              </p>
              <p class="mt-1 text-xl font-extrabold leading-none text-accent-primary sm:text-2xl">
                {{ formatMoney(order.total) }} GEL
              </p>
            </div>

            <BaseButton
              as="nuxt-link"
              :to="localPath(`/profile/orders/${order.public_token}`)"
              variant="accent-outline"
              class="whitespace-nowrap px-4 py-2.5 sm:px-5 sm:py-3"
            >
              {{ t("დეტალების ნახვა") }}
            </BaseButton>
          </div>
        </div>
      </article>
    </div>

    <div
      v-else
      class="mt-4 rounded-[20px] border border-border-default bg-surface-2 px-4 py-6 text-center sm:mt-6 sm:rounded-[22px] sm:px-6 sm:py-8"
    >
      <p class="text-lg font-bold text-text-primary">{{ t("შეკვეთები ჯერ არ არის") }}</p>
      <p class="mt-3 text-sm leading-7 text-text-secondary">
        {{ t("პირველი შეკვეთის შემდეგ ისტორია აქ დაგხვდება.") }}
      </p>
      <BaseButton
        as="nuxt-link"
        :to="localPath('/catalog')"
        variant="primary"
        class="mt-5 px-6 py-3.5"
      >
        {{ t("კატალოგში დაბრუნება") }}
      </BaseButton>
    </div>

    <div
      v-if="orders.length && totalPages > 1"
      class="mt-4 flex flex-col gap-3 border-t border-border-default pt-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:pt-5"
    >
      <p class="text-sm text-text-secondary">
        {{ t("გვერდი") }} {{ currentPage }} / {{ totalPages }}
      </p>

      <div class="flex items-center gap-3">
        <BaseButton
          type="button"
          variant="secondary"
          class="px-4 py-2.5"
          :disabled="!previousPage"
          @click="goToPage(previousPage)"
        >
          {{ t("წინა") }}
        </BaseButton>
        <BaseButton
          type="button"
          variant="primary"
          class="px-4 py-2.5"
          :disabled="!nextPage"
          @click="goToPage(nextPage)"
        >
          {{ t("შემდეგი") }}
        </BaseButton>
      </div>
    </div>
  </section>
</template>
