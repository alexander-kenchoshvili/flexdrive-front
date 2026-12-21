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
    :default-title="t('კონფიდენციალურობის პოლიტიკა')"
    anchor-prefix="privacy-section"
    icon-set="privacy"
    :nav-label="t('კონფიდენციალურობის სექციები')"
    :empty-text="t('კონფიდენციალურობის სექციები ჯერ არ არის დამატებული.')"
  />
</template>
