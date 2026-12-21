<script setup lang="ts">
import type { HomeLocale } from "~/utils/homeCopy";
import { commerceText } from "~/utils/commerceCopy";
import { accountLocalePath } from "~/utils/accountLocale";
import { commerceLocalePath } from "~/utils/commerceLocale";
import AppBreadcrumbs from "~/components/common/AppBreadcrumbs.vue";
import ProfileSidebar from "~/components/profile/ProfileSidebar.vue";

type BreadcrumbItem = {
  label: string;
  to?: string;
};

type ProfileSectionKey = "info" | "orders" | "wishlist";

const props = withDefaults(
  defineProps<{
    activeSection: ProfileSectionKey;
    locale?: HomeLocale;
    title?: string;
    eyebrow?: string;
    subtitle?: string;
    hideSidebarWhenGuest?: boolean;
    compactMobile?: boolean;
  }>(),
  {
    title: "პროფილი",
    eyebrow: "ანგარიში",
    subtitle:
      "აქ შეგიძლია იხილო პირადი და ძირითადი მიწოდების ინფორმაციის ისტორია.",
    hideSidebarWhenGuest: false,
    compactMobile: false,
  },
);

const globalStore = useGlobalStore();
const t = (value: string) => commerceText(props.locale, value);
const showSidebar = computed(
  () => !(props.hideSidebarWhenGuest && !globalStore.currentUser),
);

const breadcrumbItems = computed<BreadcrumbItem[]>(() => [
  { label: t("მთავარი"), to: accountLocalePath("/", props.locale) },
  { label: props.title },
]);
</script>

<template>
  <main
    :class="
      compactMobile
        ? 'py-4 pb-8 sm:py-8 sm:pb-16 md:py-10 md:pb-20'
        : 'py-8 pb-16 md:py-10 md:pb-20'
    "
  >
    <div class="container-fluid">
      <div :class="compactMobile ? 'space-y-4 sm:space-y-8' : 'space-y-8'">
        <AppBreadcrumbs :items="breadcrumbItems" />

        <section
          :class="[
            'flex flex-col lg:flex-row lg:items-end lg:justify-between',
            compactMobile ? 'gap-2 sm:gap-3' : 'gap-3',
          ]"
        >
          <div class="max-w-3xl">
            <p
              v-if="eyebrow"
              class="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-primary sm:text-xs"
            >
              {{ eyebrow }}
            </p>
            <h1
              :class="[
                'title-under-xs upper font-extrabold leading-tight text-text-primary',
                compactMobile ? 'text-[30px] sm:text-[34px] md:text-[44px]' : 'text-[34px] md:text-[44px]',
                eyebrow ? (compactMobile ? 'mt-2 sm:mt-3' : 'mt-3') : '',
              ]"
            >
              {{ title }}
            </h1>
            <p
              :class="[
                'subtitle-under-xs text-sm text-text-secondary md:text-base',
                compactMobile ? 'mt-2 leading-6 sm:mt-3 sm:leading-7' : 'mt-3 leading-7',
              ]"
            >
              {{ subtitle }}
            </p>
          </div>
        </section>

        <section
          :class="
            showSidebar
              ? [
                  'grid xl:grid-cols-[minmax(220px,24%)_minmax(0,1fr)] xl:items-start',
                  compactMobile ? 'gap-4 sm:gap-6' : 'gap-6',
                ]
              : 'min-w-0'
          "
        >
          <aside v-if="showSidebar" class="min-w-0 xl:sticky xl:top-40">
            <ProfileSidebar :locale="locale"
              :active-section="activeSection"
              :compact-mobile="compactMobile"
            />
          </aside>

          <div class="min-w-0">
            <slot />
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
