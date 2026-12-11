<script setup lang="ts">
import { ClockIcon, CreditCardIcon, TruckIcon } from "@heroicons/vue/24/outline";
import type { Component } from "vue";
import BasePicture from "~/components/common/BasePicture.vue";
import type { ImageAsset } from "~/types/page";

export type ValuePropositionIcon = "time" | "payment" | "delivery";

const props = defineProps<{
  title: string;
  description: string;
  icon: ValuePropositionIcon;
  image?: ImageAsset | null;
}>();

const iconMap: Record<ValuePropositionIcon, Component> = {
  time: ClockIcon,
  payment: CreditCardIcon,
  delivery: TruckIcon,
};
const iconComponent = computed(() => iconMap[props.icon]);
const hasImage = computed(() =>
  Boolean(props.image?.desktop || props.image?.tablet || props.image?.mobile),
);
</script>

<template>
  <article
    class="group grid w-full min-w-0 grid-cols-1 grid-rows-[auto_1fr] overflow-hidden rounded-lg border border-white/10 bg-[#101817] shadow-[0_16px_36px_-28px_rgba(0,0,0,0.65)] transition-[border-color,box-shadow] duration-200 hover:border-[#b7dd66]/35 min-[560px]:grid-cols-2 min-[560px]:grid-rows-1 lg:grid-cols-1 lg:grid-rows-[auto_1fr]"
  >
    <div class="relative isolate order-1 aspect-[16/7] min-w-0 overflow-hidden bg-[#080d0b] min-[560px]:order-2 min-[560px]:aspect-auto min-[560px]:min-h-[230px] lg:order-1 lg:aspect-[16/7] lg:min-h-0">
      <BasePicture
        v-if="hasImage"
        :data="image"
        :alt="title"
        preset="card"
        position="center right"
        class="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-[1.025]"
        lazy
      />
      <div class="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,13,11,0.04)_55%,rgba(16,24,23,0.65)_100%)]" aria-hidden="true" />
      <span class="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-[#b7dd66]/35 bg-[#111a12]/90 text-[#b7dd66] sm:left-5 sm:top-5" aria-hidden="true">
        <component :is="iconComponent" class="h-[18px] w-[18px]" />
      </span>
    </div>

    <div class="relative order-2 flex min-w-0 flex-col p-5 min-[560px]:order-1 min-[560px]:justify-center lg:order-2 lg:justify-start xl:p-6">
      <h3 class="upper text-[17px] font-extrabold leading-6 text-footer-text-primary lg:min-h-[48px] xl:text-[18px] xl:leading-[26px] xl:min-h-[26px]">
        {{ title }}
      </h3>
      <p v-if="description" class="mt-2 text-[14px] font-medium leading-[22px] text-footer-text-secondary">
        {{ description }}
      </p>
    </div>
  </article>
</template>
