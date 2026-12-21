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
    :default-title="t('მიწოდების პირობები')"
    anchor-prefix="delivery-section"
    icon-set="delivery"
    :nav-label="t('მიწოდების სექციები')"
    :empty-text="t('მიწოდების სექციები ჯერ არ არის დამატებული.')"
  />
</template>
