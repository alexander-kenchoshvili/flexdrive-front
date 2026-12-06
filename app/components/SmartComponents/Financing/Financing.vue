<script setup lang="ts">
import FinancingInner from "./parts/FinancingInner.vue";
import type { LegalPageData } from "~/composables/useLegalPageSections";

defineProps<{ data?: LegalPageData }>();
</script>

<template>
  <FinancingInner :data="data" />
</template>
