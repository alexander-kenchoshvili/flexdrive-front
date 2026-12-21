<script setup lang="ts">
import CardPaymentResultPage from "~/components/commerce/CardPaymentResultPage.vue";

definePageMeta({
  skipCmsLoader: true,
  alias: ["/en/checkout/payment/success", "/ru/checkout/payment/success"],
});
</script>

<template>
  <CardPaymentResultPage hint="success" />
</template>
