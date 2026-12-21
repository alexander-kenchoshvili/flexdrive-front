<script setup lang="ts">
import type { CatalogFilterCategory } from "~/types/catalog";
import { catalogCopy } from "~/utils/catalogCopy";
import { catalogLocalePath } from "~/utils/catalogLocale";
import type { HomeLocale } from "~/utils/homeCopy";
import { buildCatalogCategoryPath } from "~/utils/routePaths";

const props = withDefaults(defineProps<{
  locale?: HomeLocale;
  categories: CatalogFilterCategory[];
  parentId?: number | null;
  trail?: number[];
  selectedId?: number | null;
  selectedSlug?: string | null;
  selectedSlugs?: string[];
  disabled?: boolean;
  linksToCategoryPages?: boolean;
}>(), { parentId: null, trail: () => [], selectedId: null, selectedSlug: null, selectedSlugs: () => [], disabled: false });
const emit = defineEmits<{ (event: "select", id: number): void }>();
const nodes = computed(() => props.categories.filter(category => !props.trail.includes(category.id)
  && (category.parent === props.parentId || (props.parentId === null && (!category.parent || !props.categories.some(item => item.id === category.parent))))));
const hasChildren = (id: number) => props.categories.some(item => item.parent === id && !props.trail.includes(item.id));
const isSelected = (category: CatalogFilterCategory) => category.id === props.selectedId || category.slug === props.selectedSlug
  || props.selectedSlugs.includes(category.slug) || props.selectedSlugs.includes(String(category.id));
const showLinks = computed(() => props.linksToCategoryPages && !props.disabled && !props.selectedSlugs.length);
const parentClass = "mb-1 block w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-accent-primary disabled:opacity-50";
const leafClass = "flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary disabled:opacity-50";
const leafState = (category: CatalogFilterCategory) => isSelected(category)
  ? "border-accent-primary/45 bg-accent-primary/10 text-accent-primary"
  : "border-transparent text-text-secondary hover:border-border-default";

const selectFromLink = (event: MouseEvent, id: number) => {
  // Keep native link behavior for modified clicks and the existing filter/scroll flow for regular clicks.
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  emit("select", id);
};

const containsSelection = (id: number) => {
  return props.categories.filter(isSelected).some(selected => {
    let category: CatalogFilterCategory | undefined = selected;
    const seen = new Set<number>();
    while (category && !seen.has(category.id)) {
      if (category.id === id) return true;
      seen.add(category.id);
      category = props.categories.find(item => item.id === category?.parent);
    }
    return false;
  });
};
</script>

<template>
  <ul class="min-w-0 space-y-1" :class="{ 'ml-2 border-l border-border-default pl-2': parentId !== null }">
    <li v-for="category in nodes" :key="category.id" class="min-w-0">
      <details v-if="hasChildren(category.id)" :open="containsSelection(category.id)">
        <summary class="cursor-pointer rounded-lg px-2 py-2.5 text-sm font-semibold text-text-primary marker:text-accent-primary">
          <span class="break-words">{{ category.name }}</span>
          <span class="ml-1 text-xs font-normal text-text-muted">{{ category.count }}</span>
        </summary>
        <NuxtLink v-if="showLinks" v-slot="{ href }" :to="catalogLocalePath(buildCatalogCategoryPath(category.slug), props.locale)" custom no-prefetch>
          <a
            :href="href" :aria-current="isSelected(category) ? 'page' : undefined"
            :class="[parentClass, { 'bg-accent-primary/10': isSelected(category) }]"
            @click="selectFromLink($event, category.id)">
            <span class="sr-only">{{ category.name }} — </span>{{ catalogCopy[locale ?? "ka"].allParts }}
          </a>
        </NuxtLink>
        <button
          v-else type="button" :disabled="disabled" :aria-pressed="isSelected(category)"
          :class="[parentClass, { 'bg-accent-primary/10': isSelected(category) }]"
          @click="emit('select', category.id)">
          {{ catalogCopy[locale ?? "ka"].allParts }}
        </button>
        <CatalogCategoryTree
          :locale="locale"
          :categories="categories" :parent-id="category.id" :trail="[...trail, category.id]"
          :selected-id="selectedId" :selected-slug="selectedSlug" :selected-slugs="selectedSlugs" :disabled="disabled" :links-to-category-pages="linksToCategoryPages" @select="emit('select', $event)" />
      </details>
      <NuxtLink v-else-if="showLinks" v-slot="{ href }" :to="catalogLocalePath(buildCatalogCategoryPath(category.slug), props.locale)" custom no-prefetch>
        <a
          :href="href" :aria-current="isSelected(category) ? 'page' : undefined"
          :class="[leafClass, leafState(category)]" @click="selectFromLink($event, category.id)">
          <span class="min-w-0 break-words">{{ category.name }}</span>
          <span class="shrink-0 text-xs text-text-muted">{{ category.count }}</span>
        </a>
      </NuxtLink>
      <button
        v-else type="button" :disabled="disabled" :aria-pressed="isSelected(category)"
        :class="[leafClass, leafState(category)]"
        @click="emit('select', category.id)">
        <span class="min-w-0 break-words">{{ category.name }}</span>
        <span class="shrink-0 text-xs text-text-muted">{{ category.count }}</span>
      </button>
    </li>
  </ul>
</template>
