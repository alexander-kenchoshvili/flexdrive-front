<script setup lang="ts">
import { provide } from "vue";
import { enabledStorefrontLocales, uiLocaleFromPath, uiLocaleKey, uiText } from "~/utils/uiLocale";
import {
  ArrowPathIcon,
  HomeIcon,
  MagnifyingGlassCircleIcon,
  Squares2X2Icon,
} from "@heroicons/vue/24/outline";
import BaseButton from "~/components/common/BaseButton.vue";

type AppErrorProps = {
  error?: {
    message?: string;
    statusCode?: number;
    statusMessage?: string;
  };
};

const props = defineProps<AppErrorProps>();

const menuStore = useMenu();
const footerStore = useFooter();
const route = useRoute();
const config = useRuntimeConfig();
const locale = computed(() => {
  const language = uiLocaleFromPath(route.path);
  return language && enabledStorefrontLocales(config.public.storefrontLocales, import.meta.dev).includes(language)
    ? language
    : undefined;
});
const t = (value: string) => uiText(locale.value, value);
const homePath = computed(() => locale.value ? "/" + locale.value : "/");
const catalogPath = computed(() => locale.value ? "/" + locale.value + "/catalog" : "/catalog");
provide(uiLocaleKey, locale);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));

await Promise.allSettled([menuStore.fetchMenu(), footerStore.fetchFooter()]);

const statusCode = computed(() => Number(props.error?.statusCode || 500));
const isNotFound = computed(() => statusCode.value === 404);
const statusBadge = computed(() => String(statusCode.value || 500));

const pageTitle = computed(() =>
  isNotFound.value ? t("გვერდი ვერ მოიძებნა") : t("დროებითი შეფერხებაა"),
);

const pageDescription = computed(() =>
  isNotFound.value
    ? t("შესაძლოა მისამართი შეიცვალა, URL შეცდომით ჩაიწერა, ან ეს გვერდი ამჟამად აღარ არსებობს. შეგიძლია დაბრუნდე მთავარ გვერდზე ან კატალოგიდან გააგრძელო ძიება.")
    : t("გვერდის ჩატვირთვისას დროებითი შეფერხება დაფიქსირდა. სცადე ხელახლა, ან დაბრუნდი მთავარ გვერდზე და განაგრძე ნავიგაცია საიტზე."),
);

const helperLabel = computed(() =>
  isNotFound.value ? t("Not Found") : t("System Error"),
);

const detailCards = computed(() =>
  isNotFound.value
    ? [
        {
          title: t("შეამოწმე მისამართი"),
          description:
            t("თუ URL ხელით შეიყვანე, გადაამოწმე რომ ყველა ნაწილი სწორად იყოს მითითებული."),
          icon: MagnifyingGlassCircleIcon,
        },
        {
          title: t("დაბრუნდი მთავარზე"),
          description:
            t("საიტის მთავარი გვერდიდან სწრაფად იპოვი ძირითად სექციებს და აქტიურ კატეგორიებს."),
          icon: HomeIcon,
        },
        {
          title: t("გადადი კატალოგში"),
          description:
            t("თუ კონკრეტულ პროდუქტს ეძებ, კატალოგიდან ყველაზე მარტივად გააგრძელებ ნავიგაციას."),
          icon: Squares2X2Icon,
        },
      ]
    : [
        {
          title: t("ხელახლა სცადე"),
          description:
            t("ხარვეზი შეიძლება დროებითი იყოს და გვერდი რამდენიმე წამში უკვე სწორად ჩაიტვირთოს."),
          icon: ArrowPathIcon,
        },
        {
          title: t("დაუბრუნდი მთავარს"),
          description:
            t("სხვა გვერდებიდან შეგიძლია გააგრძელო მუშაობა, სანამ პრობლემური route აღდგება."),
          icon: HomeIcon,
        },
        {
          title: t("გამოიყენე კატალოგი"),
          description:
            t("ძირითადი პროდუქტები და კატეგორიები კატალოგში ხელმისაწვდომი რჩება ნავიგაციისთვის."),
          icon: Squares2X2Icon,
        },
      ],
);

const handlePrimaryAction = async () => {
  if (isNotFound.value) {
    await clearError({ redirect: homePath.value });
    return;
  }

  await clearError({ redirect: route.fullPath || homePath.value });
};

const handleSecondaryAction = async () => {
  await clearError({ redirect: isNotFound.value ? catalogPath.value : homePath.value });
};

useSeoMeta({
  title: () => pageTitle.value,
  description: () => pageDescription.value,
  robots: "noindex, nofollow",
  ogTitle: () => pageTitle.value,
  ogDescription: () => pageDescription.value,
  twitterTitle: () => pageTitle.value,
  twitterDescription: () => pageDescription.value,
});
</script>

<template>
  <NuxtLayout name="default">
    <section class="py-8 pb-16 md:py-10 md:pb-20 lg:py-14">
      <div class="container-fluid">
        <div class="mx-auto max-w-[1160px]">
          <section
            class="relative overflow-hidden rounded-[30px] border border-border-default bg-surface shadow-[0_28px_80px_-42px_var(--shadow-color)]"
          >
            <div
              class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,107,53,0.14),transparent_42%),radial-gradient(circle_at_bottom_right,rgba(255,107,53,0.08),transparent_36%)]"
            />

            <div
              class="relative grid gap-8 px-6 py-10 md:px-10 md:py-14 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-center lg:gap-12 lg:px-14"
            >
              <div class="flex flex-col items-start">
                <span
                  class="inline-flex items-center rounded-full border border-border-default bg-surface-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-accent-primary"
                >
                  {{ helperLabel }}
                </span>

                <div
                  class="mt-6 inline-flex h-28 w-28 items-center justify-center rounded-[28px] border border-border-default bg-surface-2 text-[40px] font-extrabold leading-none text-text-primary shadow-[0_18px_42px_-28px_var(--shadow-color)] md:h-32 md:w-32 md:text-[48px]"
                >
                  {{ statusBadge }}
                </div>
              </div>

              <div class="min-w-0">
                <h1
                  class="title-under-xs text-[34px] font-extrabold leading-tight text-text-primary md:text-[46px] lg:text-[56px]"
                >
                  {{ pageTitle }}
                </h1>

                <p
                  class="subtitle-under-xs mt-4 max-w-3xl text-sm leading-7 text-text-secondary md:text-base lg:text-[17px] lg:leading-8"
                >
                  {{ pageDescription }}
                </p>

                <div class="mt-8 flex flex-col gap-3 sm:flex-row">
                  <BaseButton
                    type="button"
                    variant="primary"
                    class="px-6 py-3.5 text-sm upper sm:min-w-[220px]"
                    @click="handlePrimaryAction"
                  >
                    {{ isNotFound ? t("მთავარზე დაბრუნება") : t("ხელახლა ცდა") }}
                  </BaseButton>

                  <BaseButton
                    type="button"
                    variant="secondary"
                    class="px-6 py-3.5 text-sm upper sm:min-w-[220px]"
                    @click="handleSecondaryAction"
                  >
                    {{ isNotFound ? "კატალოგში გადასვლა" : "მთავარ გვერდზე" }}
                  </BaseButton>
                </div>

                <div class="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <article
                    v-for="card in detailCards"
                    :key="card.title"
                    class="rounded-[22px] border border-border-default bg-surface-2/80 p-5"
                  >
                    <div
                      class="inline-flex h-12 w-12 items-center justify-center rounded-[16px] border border-border-default bg-surface text-accent-primary"
                    >
                      <component :is="card.icon" class="h-6 w-6" aria-hidden="true" />
                    </div>

                    <h2 class="mt-4 text-lg font-bold text-text-primary">
                      {{ card.title }}
                    </h2>

                    <p class="mt-2 text-sm leading-6 text-text-secondary">
                      {{ card.description }}
                    </p>
                  </article>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </section>
  </NuxtLayout>
</template>
