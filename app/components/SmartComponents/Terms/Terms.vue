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
    :default-title="t('წესები და პირობები')"
    anchor-prefix="terms-section"
    icon-set="terms"
    :nav-label="t('წესების სექციები')"
    :empty-text="t('წესების სექციები ჯერ არ არის დამატებული.')"
  />
</template>
