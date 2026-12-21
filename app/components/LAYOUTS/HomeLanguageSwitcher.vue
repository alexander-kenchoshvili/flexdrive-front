<script setup lang="ts">
import { enabledStorefrontLocales, uiText } from "~/utils/uiLocale";
import { blogLocalePath, blogSourcePath, hasBlogTranslation, isBlogListPath, isBlogPath } from "~/utils/blogLocale";
import { isVehicleDirectoryPath, vehicleLocalePath, vehicleSourcePath } from "~/utils/vehicleLocale";
import { isSupportPath, supportLocalePath, supportSourcePath } from "~/utils/supportLocale";
import { accountLocalePath, accountSourcePath, isAccountPath } from "~/utils/accountLocale";
import { GlobeAltIcon } from "@heroicons/vue/24/outline";
import { commerceLocale, commerceLocalePath, isCommercePath } from "~/utils/commerceLocale";
import { catalogLocalePath, catalogSourcePath } from "~/utils/catalogLocale";
import { homeHeroTranslations, type HeroPreviewLocale } from "~/utils/russianHeroPreview";

const props = defineProps<{ locale?: HeroPreviewLocale }>();
const store = useGlobalStore();
const route = useRoute();
const previewAvailability = useState<{ path: string; locales: string[] } | null>("catalog-preview-availability", () => null);
const sourcePath = computed(() => catalogSourcePath(route.path).replace(/\/+$/, "") || "/");
const inVehicle = computed(() => isVehicleDirectoryPath(vehicleSourcePath(route.path))
  || Object.values(store.components || {}).some((component) => component.data.vehicle_model?.url === vehicleSourcePath(route.path)));
const inBlog = computed(() => isBlogPath(route.path));
const inSupport = computed(() => isSupportPath(route.path));
const inAccount = computed(() => isAccountPath(route.path));
const inCommerce = computed(() => isCommercePath(route.path));
const inCatalog = computed(() => /^\/catalog(?:\/|$)/.test(sourcePath.value));
const catalogLocales = computed(() => sourcePath.value === "/catalog" ? ["en", "ru"] :
  previewAvailability.value?.path === route.path ? previewAvailability.value.locales : []);
const control = ref<HTMLDetailsElement>();
const config = useRuntimeConfig();
const languages = [
  { code: "ka", name: "ქართული", path: "/" },
  { code: "en", name: "English", path: "/en" },
  { code: "ru", name: "Русский", path: "/ru" },
] as const;
const enabledLanguages = computed(() => {
  const locales = enabledStorefrontLocales(config.public.storefrontLocales, import.meta.dev);
  return languages.filter(({ code }) => code === "ka" || locales.includes(code));
});
const available = computed(() => {
  const enabled = enabledLanguages.value;
  const translations = homeHeroTranslations(store.components);
  if (inBlog.value) {
    if (isBlogListPath(route.path)) return enabled;
    const article = Object.values(store.components || {}).find((component) => component.conf.componentName === "BlogInner");
    return enabled.filter(({ code }) => code === "ka" || hasBlogTranslation(article?.data.home_translations?.[code]));
  }
  if (inCommerce.value || inAccount.value || inSupport.value || inVehicle.value) return enabled;
  if (inCatalog.value) return enabled.filter(({ code }) => code === "ka" || catalogLocales.value.includes(code));
  if (!/^\/(?:en\/?|ru\/?)?$/.test(route.path)) return [];
  return enabled.filter(({ code }) => code === "ka" || translations?.[code]);
});
const languageTarget = (language: (typeof languages)[number]) => {
  const locale = language.code === "ka" ? undefined : language.code;
  const query = route.query;
  if (inBlog.value) {
    const blogQuery = { ...query };
    if (isBlogListPath(route.path)) delete blogQuery.page;
    return { path: blogLocalePath(blogSourcePath(route.path), locale), query: blogQuery };
  }
  if (inSupport.value) {
    return { path: supportLocalePath(supportSourcePath(route.path), locale), query, hash: route.hash };
  }
  if (inAccount.value) {
    return { path: accountLocalePath(accountSourcePath(route.path), locale), query };
  }
  if (inCommerce.value) {
    const sourcePath = commerceLocale(route.path) ? route.path.slice(3) : route.path;
    return { path: commerceLocalePath(sourcePath, locale), query };
  }
  if (inVehicle.value) return { path: vehicleLocalePath(vehicleSourcePath(route.path), locale), query, hash: route.hash };
  if (inCatalog.value) return { path: catalogLocalePath(sourcePath.value, locale), query };
  return language.path;
};
const current = computed(() => props.locale ?? "ka");
const close = () => { if (control.value) control.value.open = false; };
const escape = () => {
  if (!control.value?.open) return;
  close();
  control.value.querySelector("summary")?.focus();
};
const leave = (event: FocusEvent) => {
  if (!control.value?.contains(event.relatedTarget as Node | null)) close();
};
watch(current, close);
</script>

<template>
  <details
    v-if="available.length > 1"
    ref="control"
    class="relative shrink-0"
    @keydown.esc.stop="escape"
    @focusout="leave"
  >
    <summary
      aria-label="ენის შეცვლა / Change language / Выбрать язык"
      class="flex h-10 min-w-10 cursor-pointer list-none items-center justify-center gap-1 rounded-[10px] border border-header-border px-2 text-xs font-bold uppercase text-text-secondary hover:border-accent-primary hover:bg-header-hover hover:text-accent-primary focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] max-[399px]:h-[34px] max-[399px]:min-w-[34px] max-[399px]:px-1 [&::-webkit-details-marker]:hidden"
    >
      <GlobeAltIcon class="hidden h-5 w-5 sm:block" aria-hidden="true" />
      {{ current === "ka" ? "GE" : current.toUpperCase() }}
    </summary>
    <nav :aria-label="uiText(locale, 'გვერდის ენა')" class="absolute right-0 top-full z-50 mt-2 min-w-36 rounded-xl border border-header-border bg-header-bg p-1 shadow-lg">
      <NuxtLink
        v-for="language in available"
        :key="language.code"
        :to="languageTarget(language)"
        :lang="language.code"
        :aria-current="current === language.code ? 'page' : undefined"
        class="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-text-primary hover:bg-header-hover focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] aria-[current=page]:text-accent-primary"
        @click="close"
      >
        {{ language.name }}
      </NuxtLink>
    </nav>
  </details>
</template>
