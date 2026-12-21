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
    :default-title="t('დაბრუნება და თანხის დაბრუნება')"
    anchor-prefix="returns-section"
    icon-set="returns"
    :nav-label="t('დაბრუნების სექციები')"
    :empty-text="t('დაბრუნების სექციები ჯერ არ არის დამატებული.')"
  />
</template>
