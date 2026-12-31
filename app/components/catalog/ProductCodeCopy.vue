<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { CheckIcon, DocumentDuplicateIcon, ExclamationCircleIcon } from "@heroicons/vue/24/outline";
import type { HomeLocale } from "~/utils/homeCopy";

const props = defineProps<{ code: string; kind: "SKU" | "OEM"; locale?: HomeLocale }>();
const labels = computed(() => ({
  ka: [props.kind + "-ის კოპირება", "კოპირებულია", "კოპირება ვერ მოხერხდა"],
  en: ["Copy " + props.kind, "Copied", "Copy failed"],
  ru: ["Скопировать " + props.kind, "Скопировано", "Не удалось скопировать"],
})[props.locale ?? "ka"]);
const state = ref<0 | 1 | 2>(0);
let reset: ReturnType<typeof setTimeout> | undefined;
let sequence = 0;

async function copyCode() {
  const current = ++sequence;
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(props.code.trim());
    if (current !== sequence) return;
    state.value = 1;
  } catch {
    if (current !== sequence) return;
    state.value = 2;
  }
  reset = setTimeout(() => { state.value = 0; }, 1800);
}

onBeforeUnmount(() => {
  sequence++;
  clearTimeout(reset);
});
</script>

<template>
  <button
    type="button"
    :aria-label="labels[0]"
    :title="labels[state]"
    class="-my-1.5 -mr-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary active:bg-accent-primary/20"
    :class="state === 2 ? 'text-error' : state === 1 ? 'text-success' : 'text-text-secondary hover:text-accent-primary'"
    @click="copyCode"
  >
    <component
      :is="state === 1 ? CheckIcon : state === 2 ? ExclamationCircleIcon : DocumentDuplicateIcon"
      class="size-4"
      aria-hidden="true"
      stroke-width="1.8"
    />
    <span class="sr-only" role="status">{{ state ? labels[state] : "" }}</span>
  </button>
</template>
