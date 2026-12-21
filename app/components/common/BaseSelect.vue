<script setup lang="ts">
import { inject, type Ref } from "vue";
import type { HomeLocale } from "~/utils/homeCopy";
import { uiLocaleKey, uiText } from "~/utils/uiLocale";

const locale = inject<Ref<HomeLocale | undefined> | undefined>(uiLocaleKey, undefined);
const t = (value: string) => uiText(locale?.value, value);
import {
  Listbox,
  ListboxButton,
  ListboxLabel,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/vue";
import {
  CheckIcon,
  ChevronUpDownIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from "@heroicons/vue/24/solid";

defineOptions({ inheritAttrs: false });

export type BaseSelectOption = {
  label: string;
  value: string | number;
  disabled?: boolean;
};

type BaseSelectProps = {
  modelValue?: string | number | null;
  options?: BaseSelectOption[];
  label?: string;
  placeholder?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  busy?: boolean;
  error?: string;
  hint?: string;
  emptyText?: string;
  displayValue?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchEmptyText?: string;
  multiple?: boolean;
  selectedValues?: Array<string | number>;
  inlineOptions?: boolean;
  clearable?: boolean;
  clearLabel?: string;
};

const props = withDefaults(defineProps<BaseSelectProps>(), {
  modelValue: null,
  options: () => [],
  label: "",
  placeholder: "Select...",
  id: "",
  name: "",
  disabled: false,
  busy: false,
  error: "",
  hint: "",
  emptyText: "არჩევანი არ არის",
  displayValue: "",
  searchable: false,
  searchPlaceholder: "მოძებნე...",
  searchEmptyText: "შედეგი ვერ მოიძებნა",
  multiple: false,
  selectedValues: () => [],
  inlineOptions: false,
  clearable: false,
  clearLabel: "არჩევანის გასუფთავება",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string | number | null): void;
  (e: "update:selectedValues", value: Array<string | number>): void;
}>();

const attrs = useAttrs();
const uid = useId();
const searchInput = ref<HTMLInputElement | null>(null);
const searchQuery = ref("");

const selectId = computed(() => props.id || props.name || `select-${uid}`);
const interactionDisabled = computed(() => props.disabled || props.busy);

const showClear = computed(() => props.clearable && !props.multiple
  && props.modelValue !== null && props.modelValue !== undefined && props.modelValue !== "");

const clearSelection = () => {
  if (!showClear.value || interactionDisabled.value) return;
  searchQuery.value = "";
  emit("update:modelValue", "");
  // Keep keyboard focus on the stable control after its clear button disappears.
  if (typeof document !== "undefined") {
    void nextTick(() => document.getElementById(selectId.value)?.focus());
  }
};

const selectedOption = computed(() =>
  props.options.find((option) => option.value === props.modelValue),
);

const modelValueLabel = computed(() => {
  if (props.modelValue === null || props.modelValue === undefined || props.modelValue === "") {
    return "";
  }

  return String(props.modelValue);
});

const displayLabel = computed(
  () =>
    props.displayValue ||
    (props.multiple
      ? props.options.filter((option) => props.selectedValues.includes(option.value)).map((option) => option.label).join(", ") || t(props.placeholder)
      : "") ||
    selectedOption.value?.label ||
    modelValueLabel.value ||
    props.placeholder,
);

const filteredOptions = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase("ka-GE");
  if (!props.searchable || !query) {
    return props.options;
  }

  return props.options.filter((option) =>
    option.label.toLocaleLowerCase("ka-GE").includes(query),
  );
});

const rootClass = computed(() => (attrs.class as any) ?? undefined);
const rootStyle = computed(() => (attrs.style as any) ?? undefined);

const controlClasses = computed(() => {
  const base =
    "relative min-h-11 w-full rounded-lg border bg-surface py-3 pl-3 pr-10 text-left text-sm text-text-primary shadow-[0_1px_0_rgba(17,24,39,0.03)] transition-[border-color,background-color,box-shadow] duration-200 ease-out focus:outline-none focus-visible:outline-none";
  const withError = "border-error focus-visible:border-error";
  const normal =
    "border-border-default hover:border-border-muted focus-visible:border-accent-primary";
  const appearance = props.disabled
    ? "disabled:cursor-not-allowed disabled:bg-bg-muted disabled:text-text-muted disabled:opacity-80"
    : props.busy ? "cursor-wait" : "";
  return `${base} ${props.error ? withError : normal} ${appearance}`;
});

const optionsPanelClasses = computed(() =>
  `base-select-options-scroll ${props.inlineOptions ? 'relative' : 'absolute'} z-30 mt-2 max-h-64 w-full overflow-auto rounded-lg border border-border-default bg-surface py-1 shadow-[0_22px_48px_-30px_var(--shadow-color)] focus:outline-none`,
);

const optionClasses = (active: boolean, selected: boolean, disabled?: boolean) => {
  const base =
    "relative mx-1 cursor-pointer select-none rounded-md py-2.5 pl-3 pr-9 text-sm transition-colors duration-150";

  if (disabled) {
    return `${base} cursor-not-allowed text-text-muted opacity-50`;
  }

  if (active) {
    return `${base} bg-accent-soft text-text-primary`;
  }

  if (selected) {
    return `${base} bg-accent-soft text-text-primary`;
  }

  return `${base} text-text-primary hover:bg-surface-2`;
};

const optionLabelClasses = (selected: boolean) =>
  selected ? "block truncate font-semibold" : "block truncate font-normal";

const updateValue = (value: string | number | Array<string | number>) => {
  if (interactionDisabled.value) return;
  if (props.multiple && Array.isArray(value)) {
    emit("update:selectedValues", value);
    return;
  }
  if (Array.isArray(value)) return;
  searchQuery.value = "";
  emit("update:modelValue", value);
};

const prepareSearch = () => {
  if (!props.searchable || interactionDisabled.value) {
    return;
  }

  searchQuery.value = "";
  window.setTimeout(() => searchInput.value?.focus(), 100);
};

const handleSearchKeydown = (event: KeyboardEvent) => {
  if (event.key === "Escape") return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    // Hand navigation back to the listbox; typing stays in the search input.
    const listbox = searchInput.value?.closest<HTMLElement>('[role="listbox"]');
    void nextTick(() => listbox?.focus());
    return;
  }
  event.stopPropagation();
  if (event.key === "Enter") event.preventDefault();
};
</script>

<template>
  <div :class="rootClass" :style="rootStyle">
    <Listbox
      :model-value="multiple ? selectedValues : modelValue"
      :multiple="multiple"
      :disabled="interactionDisabled"
      @update:model-value="updateValue"
    >
      <div class="relative">
        <ListboxLabel
          v-if="label"
          :for="selectId"
          class="mb-2 block text-sm font-semibold text-text-secondary"
        >
          {{ label }}
        </ListboxLabel>

        <div class="relative">
          <ListboxButton
            :id="selectId"
            :name="name || undefined"
            :class="controlClasses"
            :aria-busy="busy || undefined"
            :style="showClear ? { paddingRight: '4.5rem' } : undefined"
            @click="prepareSearch"
            @keydown.enter="prepareSearch"
            @keydown.space="prepareSearch"
            @keydown.down="prepareSearch"
          >
            <span class="block truncate">{{ displayLabel }}</span>
            <span class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <ChevronUpDownIcon class="h-5 w-5 text-text-muted" aria-hidden="true" />
            </span>
          </ListboxButton>
          <button
            v-if="showClear"
            type="button"
            class="absolute right-8 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded border-0 bg-transparent p-0 text-text-muted transition-colors hover:text-accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary disabled:cursor-not-allowed disabled:opacity-50 max-[767px]:h-5 max-[767px]:w-5"
            :disabled="interactionDisabled"
            :aria-label="t(clearLabel)"
            :title="t(clearLabel)"
            @click.stop="clearSelection"
          >
            <XMarkIcon class="h-3.5 w-3.5 max-[767px]:h-3 max-[767px]:w-3" aria-hidden="true" />
          </button>
        </div>

        <transition
          enter-active-class="transition duration-100 ease-out"
          enter-from-class="scale-95 opacity-0"
          enter-to-class="scale-100 opacity-100"
          leave-active-class="transition duration-75 ease-in"
          leave-from-class="scale-100 opacity-100"
          leave-to-class="scale-95 opacity-0"
        >
          <ListboxOptions :class="optionsPanelClasses">
            <li
              v-if="searchable && options.length"
              class="sticky top-0 z-10 border-b border-border-default bg-surface p-2"
            >
              <div class="relative">
                <MagnifyingGlassIcon
                  class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  ref="searchInput"
                  v-model="searchQuery"
                  type="search"
                  :placeholder="t(searchPlaceholder)"
                  :aria-label="t(searchPlaceholder)"
                  autocomplete="off"
                  class="h-10 w-full rounded-md border border-border-default bg-surface-2 py-2 pl-9 pr-3 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-accent-primary focus-visible:!outline-none"
                  @click.stop
                  @keydown="handleSearchKeydown"
                />
              </div>
            </li>

            <li
              v-if="!filteredOptions.length"
              class="mx-1 select-none rounded-md px-3 py-2.5 text-sm text-text-muted"
            >
              {{ t(searchQuery ? searchEmptyText : emptyText) }}
            </li>

            <ListboxOption
              v-for="option in filteredOptions"
              :key="String(option.value)"
              :value="option.value"
              :disabled="option.disabled"
              as="template"
              v-slot="{ active, selected }"
            >
              <li :class="optionClasses(active, selected, option.disabled)">
                <span :class="optionLabelClasses(selected)">{{ option.label }}</span>
                <span
                  v-if="selected"
                  class="absolute inset-y-0 right-0 flex items-center pr-3 text-accent-primary"
                >
                  <CheckIcon class="h-5 w-5" aria-hidden="true" />
                </span>
              </li>
            </ListboxOption>
          </ListboxOptions>
        </transition>
      </div>
    </Listbox>

    <p v-if="error" class="mt-2 text-sm font-medium text-error">{{ error }}</p>
    <p v-else-if="hint" class="mt-2 text-xs leading-5 text-text-muted">{{ hint }}</p>
  </div>
</template>

<style scoped>
:global(html.dark .base-select-options-scroll) {
  scrollbar-color: color-mix(
      in srgb,
      var(--accent-primary) 74%,
      var(--surface-3)
    )
    transparent;
  scrollbar-width: thin;
}

:global(html.dark .base-select-options-scroll::-webkit-scrollbar) {
  width: 10px;
}

:global(html.dark .base-select-options-scroll::-webkit-scrollbar-track) {
  background: transparent;
}

:global(html.dark .base-select-options-scroll::-webkit-scrollbar-thumb) {
  border: 3px solid var(--surface);
  border-radius: 999px;
  background-color: color-mix(
    in srgb,
    var(--accent-primary) 76%,
    var(--surface-3)
  );
  background-clip: padding-box;
}

@media (hover: hover) and (pointer: fine) {
  :global(html.dark .base-select-options-scroll::-webkit-scrollbar-thumb:hover) {
    background-color: var(--accent-hover);
  }
}

:global(html.dark .base-select-options-scroll::-webkit-scrollbar-button) {
  display: none;
  width: 0;
  height: 0;
}
</style>
