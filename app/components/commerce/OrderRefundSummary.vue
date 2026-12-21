<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { accountText } from "~/utils/accountCopy";
import type { CommerceRefundSummary } from "~/types/commerce";
const props = defineProps<{ locale?: HomeLocale; refund?: CommerceRefundSummary | null }>();
const t = (value: string) => accountText(props.locale, value);
const money = (value: string) => `${Number(value).toFixed(2)} ₾`;
</script>

<template>
  <div v-if="refund" class="mt-3 w-full rounded-lg border border-border-default bg-surface-2 p-3 text-sm text-text-secondary">
    <template v-if="refund.status === 'refunded'">
      <p class="font-semibold text-text-primary">{{ t("დაბრუნებული თანხა:") }} {{ money(refund.amount) }}</p>
      <p v-if="Number(refund.retained_return_fee) > 0" class="mt-1">{{ t("უკუმიტანის შეთანხმებული საფასური:") }} {{ money(refund.retained_return_fee!) }}</p>
    </template>
    <p v-else-if="refund.status === 'refund_pending'">{{ t("დაბრუნება მოწმდება:") }} {{ money(refund.amount) }}. {{ t("ველოდებით ბანკის საბოლოო დადასტურებას.") }}</p>
    <p v-else>{{ t("ბანკმა დაბრუნების მოთხოვნა უარყო. გთხოვთ, დაგვიკავშირდეთ.") }}</p>
  </div>
</template>
