<script setup lang="ts">
import { ArrowRightIcon } from "@heroicons/vue/20/solid";
import AppBreadcrumbs from "~/components/common/AppBreadcrumbs.vue";
import BaseButton from "~/components/common/BaseButton.vue";
import BaseRichText from "~/components/common/BaseRichText.vue";
import { sanitizeText } from "~/composables/helpers";
import type { LegalPageData } from "~/composables/useLegalPageSections";

const props = defineProps<{ data?: LegalPageData }>();
const title = computed(() => sanitizeText(props.data?.title) || "ავტონაწილები განვადებით და თანხის გაყოფით");
const subtitle = computed(() => sanitizeText(props.data?.subtitle));
const sections = computed(() => [...(props.data?.contentData?.list || [])]
  .sort((a, b) => Number(a.position || 0) - Number(b.position || 0)));
const offerSlugs = ["credo-installment", "credo-dayavi"];
const offers = computed(() => sections.value.filter((item) => offerSlugs.includes(item.slug || "")));
const details = computed(() => sections.value.filter((item) => !offerSlugs.includes(item.slug || "")));
const breadcrumbs = computed(() => [{ label: "მთავარი", to: "/" }, { label: title.value }]);
</script>

<template>
  <section class="bg-bg-primary py-4 sm:py-6 lg:py-8">
    <div class="container-fluid">
      <AppBreadcrumbs :items="breadcrumbs" />
      <header class="mt-4 rounded-2xl border border-border-default bg-surface p-4 sm:p-6 lg:p-8">
        <p class="text-xs font-semibold leading-5 text-accent-primary">კრედო ბანკი · განვადება · დაყავი</p>
        <h1 class="upper mt-2 max-w-3xl break-words text-2xl font-extrabold leading-8 text-text-primary sm:text-[32px] sm:leading-10">{{ title }}</h1>
        <p v-if="subtitle" class="mt-3 max-w-2xl text-sm leading-6 text-text-secondary sm:text-base sm:leading-7">{{ subtitle }}</p>
        <BaseButton as="nuxt-link" to="/catalog" variant="primary" class="upper mt-5 w-full sm:w-auto">
          ავტონაწილების არჩევა
          <template #right><ArrowRightIcon class="h-4 w-4" aria-hidden="true" /></template>
        </BaseButton>
      </header>

      <div class="mt-4 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <article v-for="offer in offers" :key="offer.id" class="min-w-0 rounded-2xl border border-border-default bg-surface p-4 sm:p-6">
          <div class="flex h-12 w-fit max-w-full items-center rounded-lg border border-border-default bg-white px-3">
            <img
              :src="offer.slug === 'credo-dayavi' ? '/payments/dayavi.svg' : '/payments/credo-ge.svg'"
              :alt="offer.slug === 'credo-dayavi' ? 'დაყავი' : 'კრედო ბანკი'"
              :width="offer.slug === 'credo-dayavi' ? 80 : 175"
              :height="offer.slug === 'credo-dayavi' ? 32 : 28"
              class="max-h-8 max-w-full object-contain"
            >
          </div>
          <h2 class="upper mt-4 break-words text-lg font-bold leading-6 text-text-primary">{{ sanitizeText(offer.title) }}</h2>
          <p class="mt-2 text-sm leading-6 text-text-secondary">{{ sanitizeText(offer.description) }}</p>
          <BaseRichText :html="offer.editor || ''" class="mt-3" />
        </article>
      </div>

      <div class="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <article v-for="section in details" :key="section.id" class="min-w-0 rounded-2xl border border-border-default bg-surface-2 p-4 sm:p-6">
          <h2 class="upper break-words text-lg font-bold leading-6 text-text-primary">{{ sanitizeText(section.title) }}</h2>
          <p v-if="section.description" class="mt-2 text-sm font-medium leading-6 text-text-secondary">{{ sanitizeText(section.description) }}</p>
          <BaseRichText :html="section.editor || ''" class="mt-3" />
        </article>
      </div>
      <p class="mt-5 text-sm leading-6 text-text-secondary">
        სხვა გადახდის ვარიანტებიც გაინტერესებს?
        <NuxtLink to="/payment-methods" class="inline-flex min-h-11 items-center font-semibold text-accent-primary underline underline-offset-4">ნახე გადახდის მეთოდები</NuxtLink>.
      </p>
    </div>
  </section>
</template>
