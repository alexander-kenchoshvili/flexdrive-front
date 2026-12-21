<script setup lang="ts">
import CardPaymentResultPage from "~/components/commerce/CardPaymentResultPage.vue";

definePageMeta({
  skipCmsLoader: true,
  alias: ["/en/checkout/payment/fail", "/ru/checkout/payment/fail"],
});
</script>

<template>
  <CardPaymentResultPage hint="fail" />
</template>
