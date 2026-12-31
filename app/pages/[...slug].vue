<script setup lang="ts">
import { hasBlogTranslation, isBlogPath } from "~/utils/blogLocale";
import { isVehicleDirectoryPath, vehicleCopy, vehicleLocale } from "~/utils/vehicleLocale";
import { isSupportPath, supportLocale } from "~/utils/supportLocale";
import { accountLocale, accountSourcePath } from "~/utils/accountLocale";
import { useSocialImage } from "~/composables/useSocialImage";
import { storeToRefs } from "pinia";
import { resolveCmsCollectionSeoPolicy, vehicleMetadata } from "~/utils/cmsCollectionSeo";
import { useIndexingPolicy } from "~/composables/useIndexingPolicy";
import { enabledStorefrontLocales, uiLocaleFromPath, uiText } from "~/utils/uiLocale";
import { homeHeroTranslations } from "~/utils/russianHeroPreview";
import { getCatalogCategorySlugFromPath } from "~/utils/routePaths";
import { languageAlternateLinks, localizedCanonical, normalizeSeoPath, sourceSeoPath } from "~/utils/seoIndexing";

definePageMeta({
  key: false,
});

const globalStore = useGlobalStore();
const { pageSeo } = storeToRefs(globalStore);
const siteSettingsStore = useSiteSettings();
const { settings } = storeToRefs(siteSettingsStore);
const route = useRoute();
const config = useRuntimeConfig();

const normalizeUrl = (value: string) => value.replace(/\/+$/, "");

const siteUrl = computed(() =>
  normalizeUrl(String(config.public.siteUrl || "https://localhost:3000")),
);
const hasCollectionQuery = computed(() => Object.keys(route.query || {}).length > 0);
const siteName = computed(() =>
  String(settings.value?.site_name || config.public.siteName || "FlexDrive"),
);
const isModelCatalog = computed(() => Object.values(globalStore.components || {})
  .some((component) => component.conf.componentName === "ProductCatalog" && Boolean(component.data.vehicle_model)));
const collectionSeoPolicy = computed(() =>
  resolveCmsCollectionSeoPolicy(route.path || "/", route.query, isModelCatalog.value),
);
const locale = computed(() => uiLocaleFromPath(route.path));
const sourcePath = computed(() => sourceSeoPath(normalizeSeoPath(route.path)));
const isCategory = computed(() => Boolean(getCatalogCategorySlugFromPath(route.path)));
const availableLocales = computed(() => {
  const path = sourcePath.value;
  const components = globalStore.components || {};
  if (path === "/") return Object.keys(homeHeroTranslations(components) ?? {});
  if (path === "/catalog" || path === "/blogs" || isSupportPath(path) || isVehicleDirectoryPath(path)) {
    return ["en", "ru"];
  }
  const entries = Object.values(components);
  if (isBlogPath(path)) {
    const article = entries.find(({ conf }) => conf.componentName === "BlogInner");
    return (["en", "ru"] as const).filter((language) => hasBlogTranslation(article?.data.home_translations?.[language]));
  }
  const model = entries.find(({ data }) => data.vehicle_model)?.data.vehicle_model;
  return model ? (model.part ? Object.keys(model.localized_part_names ?? {}) : ["en", "ru"]) : [];
});
const canonicalPath = computed(() => {
  if (accountLocale(route.path)) return accountSourcePath(route.path);
  if (hasCollectionQuery.value) {
    return collectionSeoPolicy.value?.canonicalPath || route.path || "/";
  }
  return pageSeo.value?.canonical || route.path || "/";
});
const canonicalUrl = computed(() => localizedCanonical(siteUrl.value, canonicalPath.value,
  accountLocale(route.path) ? undefined : locale.value));
const { robots: defaultRobots } = useIndexingPolicy({
  pageNoindex: computed(() => Boolean(pageSeo.value?.noindex) || Boolean(
    locale.value && !isCategory.value && !availableLocales.value.includes(locale.value),
  )),
});
const robots = computed(() => {
  if (defaultRobots.value.startsWith("noindex")) {
    return defaultRobots.value;
  }

  return collectionSeoPolicy.value?.robots || defaultRobots.value;
});

const localizedSeo = computed(() => {
  const language = locale.value;
  if (!language) return undefined;
  const copies = Object.values(globalStore.components || {}).map(({ data }) => data.home_translations?.[language]);
  return copies.find((copy) => copy?.seo_title || copy?.seo_description) ?? copies.find(Boolean);
});
const localizedVehicleTitle = computed(() => {
  const locale = supportLocale(route.path) ? undefined : vehicleLocale(route.path);
  if (!locale) return undefined;
  const copy = vehicleCopy[locale];
  const data = Object.values(globalStore.components || {})[0]?.data;
  const vehicle = data?.vehicle_model;
  if (vehicle) return data?.home_translations?.[locale]?.title
    || copy.modelTitle.replace("{name}", vehicle.make.name + " " + vehicle.model.name);
  return data?.vehicle?.make.name ? copy.heading.replace("{name}", data.vehicle.make.name)
    : data?.home_translations?.[locale]?.title;
});
const vehicleSeo = computed(() => {
  for (const { data } of Object.values(globalStore.components || {})) {
    const vehicle = data?.vehicle_model || data?.vehicle;
    if (vehicle && vehicle.url === sourcePath.value) return vehicleMetadata(vehicle, locale.value);
  }
  return undefined;
});
const seoTitle = computed(() => {
  if (vehicleSeo.value) return vehicleSeo.value.title;
  const language = locale.value;
  const saved = pageSeo.value?.listing_seo?.[language ?? "ka"]?.title;
  if (saved) return saved;
  const source = pageSeo.value?.title;
  if (!language) return source || undefined;
  const suffix = ` | ${siteName.value}`;
  const base = source?.endsWith(suffix) ? source.slice(0, -suffix.length) : source;
  const localizedTitle = localizedVehicleTitle.value || localizedSeo.value?.seo_title
    || (base ? uiText(language, base) : undefined);
  return localizedTitle ? localizedTitle + suffix : undefined;
});
const seoDescription = computed(() => {
  if (vehicleSeo.value) return vehicleSeo.value.description;
  const language = locale.value;
  const saved = pageSeo.value?.listing_seo?.[language ?? "ka"]?.description;
  if (saved) return saved;
  const source = pageSeo.value?.description;
  if (!language) return source || undefined;
  const model = Object.values(globalStore.components || {}).find(({ data }) => data.vehicle_model);
  return localizedSeo.value?.seo_description || localizedSeo.value?.description
    || (model ? vehicleCopy[language].modelSubtitle : undefined)
    || (source ? uiText(language, source) : undefined);
});
// A CMS SEO image may override the common banner only for a real blog article.
const articleSeoImage = computed(() => {
  const isArticle = globalStore.isSingleView && Object.values(globalStore.components || {})
    .some((component) => component.conf.componentName === "BlogInner");
  return isArticle ? pageSeo.value?.image : undefined;
});
useSocialImage(articleSeoImage, seoTitle);

useHead(() => ({
  htmlAttrs: { lang: locale.value ?? "ka" },
  link: [
    { rel: "canonical", href: canonicalUrl.value },
    ...(!isCategory.value && robots.value === "index, follow" ? languageAlternateLinks(
      siteUrl.value, canonicalUrl.value, availableLocales.value,
      enabledStorefrontLocales(config.public.storefrontLocales, import.meta.dev),
    ) : []),
  ],
}));

useSeoMeta({
  title: () => seoTitle.value,
  description: () => seoDescription.value,
  robots: () => robots.value,
  ogSiteName: () => siteName.value,
  ogUrl: () => canonicalUrl.value,
  ogTitle: () => seoTitle.value,
  ogDescription: () => seoDescription.value,
  twitterTitle: () => seoTitle.value,
  twitterDescription: () => seoDescription.value,
});
</script>

<template>
  <ComponentsLoader />
</template>
