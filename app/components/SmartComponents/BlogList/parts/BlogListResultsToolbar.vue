<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { blogResultLabel, blogText } from "~/utils/blogLocale";
import BaseSelect from "~/components/common/BaseSelect.vue";
import type { BlogSort } from "~/types/blog";

const props = withDefaults(
  defineProps<{
    locale?: HomeLocale;
    resultCount?: number;
    sort?: BlogSort;
    disabled?: boolean;
  }>(),
  {
    resultCount: 0,
    sort: "newest",
    disabled: false,
  },
);

const t = (value: string) => blogText(props.locale, value);

const emit = defineEmits<{
  (e: "update:sort", value: BlogSort): void;
}>();

const sortOptions = computed(() => [
  { value: "newest", label: t("უახლესი → უძველესი") },
  { value: "oldest", label: t("უძველესი → უახლესი") },
  { value: "read_time_asc", label: t("კითხვის დრო: მოკლე → გრძელი") },
  { value: "read_time_desc", label: t("კითხვის დრო: გრძელი → მოკლე") },
]);

const sortModel = computed({
  get: () => props.sort ?? "newest",
  set: (value: string | number | null) => {
    if (typeof value === "string") {
      emit("update:sort", value as BlogSort);
    }
  },
});
</script>

<template>
  <div
    class="flex flex-col gap-3 rounded-lg border border-border-default bg-surface p-3 sm:p-4 md:flex-row md:items-center md:justify-between"
  >
    <p class="text-sm leading-6 text-text-secondary">
      {{ t("ნაპოვნია") }}
      <span class="font-semibold text-text-primary">{{ resultCount }}</span>
      {{ blogResultLabel(locale, resultCount) }}
    </p>

    <div class="flex flex-col gap-2 text-sm text-text-secondary sm:flex-row sm:items-center">
      <span class="shrink-0">{{ t("დალაგება") }}</span>
      <BaseSelect
        v-model="sortModel"
        :options="sortOptions"
        :placeholder="t('დალაგება')"
        :disabled="disabled"
        class="w-full sm:w-[250px]"
      />
    </div>
  </div>
</template>
