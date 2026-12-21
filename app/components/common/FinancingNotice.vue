<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { catalogDetailsCopy } from "~/utils/catalogDetailsCopy";
import { ChevronRightIcon } from "@heroicons/vue/20/solid";

defineProps<{ locale?: HomeLocale }>();
</script>

<template>
  <NuxtLink
    to="/installments"
    class="group mt-3 flex min-w-0 items-center gap-3 rounded-xl border border-accent-primary/25 bg-accent-primary/5 p-3 text-text-primary transition-colors hover:border-accent-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
    data-product-financing
  >
    <span class="min-w-0 flex-1">
      <span class="block text-sm font-bold leading-5">{{ catalogDetailsCopy[locale ?? "ka"].financing }}</span>
      <span class="mt-2 flex flex-wrap items-center gap-1.5" aria-hidden="true">
        <span class="inline-flex h-7 items-center rounded-md border border-border-default bg-white px-1.5">
          <img src="/payments/credo-ge.svg" alt="" width="100" height="16" class="h-4 w-[100px] object-contain" >
        </span>
        <span class="inline-flex h-7 items-center rounded-md border border-border-default bg-white px-1.5">
          <img src="/payments/dayavi.svg" alt="" width="44" height="18" class="h-[18px] w-[44px] object-contain" >
        </span>
      </span>
      <span class="sr-only">{{ catalogDetailsCopy[locale ?? "ka"].financingLabel }}</span>
      <span class="mt-2 block text-xs leading-[18px] text-text-secondary">{{ catalogDetailsCopy[locale ?? "ka"].financingMinimum }}</span>
      <span class="mt-1 block text-xs font-semibold leading-5 text-accent-primary underline underline-offset-4">{{ catalogDetailsCopy[locale ?? "ka"].financingTerms }}</span>
    </span>
    <ChevronRightIcon class="h-5 w-5 shrink-0 text-accent-primary" aria-hidden="true" />
  </NuxtLink>
</template>
