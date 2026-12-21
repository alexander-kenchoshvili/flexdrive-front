<script setup lang="ts">
import { supportText } from "~/utils/supportCopy";
import LegalSmartPage from "~/components/common/LegalSmartPage.vue";
import type { LegalPageData } from "~/composables/useLegalPageSections";

const props = defineProps<{
  data?: LegalPageData;
}>();
const t = (value: string) => supportText(props.data?.displayLocale, value);
</script>

<template>
  <LegalSmartPage
    :data="data"
    :default-title="t('გადახდის მეთოდები')"
    anchor-prefix="payment-methods-section"
    icon-set="payment"
    :nav-label="t('გადახდის მეთოდების სექციები')"
    :empty-text="t('გადახდის მეთოდების სექციები ჯერ არ არის დამატებული.')"
  />
</template>
