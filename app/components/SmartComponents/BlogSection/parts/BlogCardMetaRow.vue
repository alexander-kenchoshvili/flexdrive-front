<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { CalendarDaysIcon } from "@heroicons/vue/24/outline";
import { formatGeorgianDate } from "~/composables/formatGeorgianDate";

const props = defineProps<{
  locale?: HomeLocale;
  publishedAt?: string | null;
}>();

const formattedDate = computed(() => {
  if (!props.locale) return formatGeorgianDate(props.publishedAt);
  const day = props.publishedAt?.slice(0, 10);
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return "";
  return new Intl.DateTimeFormat(props.locale === "en" ? "en-GB" : "ru", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(date);
});
</script>

<template>
  <div
    v-if="formattedDate"
    class="flex items-center gap-2 text-sm text-text-muted"
  >
    <CalendarDaysIcon
      class="h-4 w-4 shrink-0 text-accent-primary"
      aria-hidden="true"
    />
    <span>{{ formattedDate }}</span>
  </div>
</template>
