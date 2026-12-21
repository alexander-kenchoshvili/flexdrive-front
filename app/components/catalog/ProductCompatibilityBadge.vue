<script setup lang="ts">
import { CheckCircleIcon, ExclamationCircleIcon, InformationCircleIcon } from "@heroicons/vue/20/solid";
import type { CatalogProductCompatibility } from "~/types/catalog";

import { inject, type Ref } from "vue";
import type { HomeLocale } from "~/utils/homeCopy";
import { uiLocaleKey, uiText } from "~/utils/uiLocale";

const locale = inject<Ref<HomeLocale | undefined> | undefined>(uiLocaleKey, undefined);
const t = (value: string) => uiText(locale?.value, value);

const props = defineProps<{ compatibility?: CatalogProductCompatibility | null }>();

const badges = {
  mentioned: {
    label: "მოდელი, წელი და კომპლექტაციის აღნიშვნა ემთხვევა",
    icon: CheckCircleIcon,
    color: "border-success/30 bg-success/10 text-success",
  },
  unverified: {
    label: "მოდელი და წელი ემთხვევა",
    icon: InformationCircleIcon,
    color: "border-blue-600/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  different: {
    label: "განსხვავებული კომპლექტაციაა მითითებული — გადაამოწმეთ თავსებადობა",
    icon: ExclamationCircleIcon,
    color: "border-orange-600/30 bg-orange-500/10 text-orange-800 dark:text-orange-300",
  },
};

const badge = computed(() => {
  const assessment = props.compatibility?.variant;
  return assessment ? badges[assessment.status] : undefined;
});
</script>

<template>
  <span
    v-if="badge"
    class="inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold leading-[14px]"
    :class="badge.color"
  >
    <component :is="badge.icon" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    {{ t(badge.label) }}
  </span>
</template>
