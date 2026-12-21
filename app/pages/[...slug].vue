<script setup lang="ts">
import { blogLocale, blogSourcePath } from "~/utils/blogLocale";
import { vehicleCopy, vehicleLocale, vehicleSourcePath } from "~/utils/vehicleLocale";
import { supportLocale, supportSourcePath } from "~/utils/supportLocale";
import { accountLocale, accountSourcePath } from "~/utils/accountLocale";
import { useSocialImage } from "~/composables/useSocialImage";
import { storeToRefs } from "pinia";
import { resolveCmsCollectionSeoPolicy } from "~/utils/cmsCollectionSeo";
import { useIndexingPolicy } from "~/composables/useIndexingPolicy";
import { catalogLocale, catalogSourcePath } from "~/utils/catalogLocale";
import { uiLocaleFromPath, uiText } from "~/utils/uiLocale";
import { isHeroPreview } from "~/utils/russianHeroPreview";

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

const toAbsoluteUrl = (siteUrl: string, pathOrUrl: string) => {
  if (!pathOrUrl) return "";
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;

  const normalizedSiteUrl = normalizeUrl(siteUrl);
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${normalizedSiteUrl}${normalizedPath}`;
};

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
const canonicalPath = computed(
  () => {
    if (isHeroPreview(route.path)) return "/";
    if (catalogLocale(route.path)) return catalogSourcePath(route.path);
    if (supportLocale(route.path)) return supportSourcePath(route.path);
    if (accountLocale(route.path)) return accountSourcePath(route.path);
    if (blogLocale(route.path)) return blogSourcePath(route.path);
    if (vehicleLocale(route.path)) return vehicleSourcePath(route.path);
    if (hasCollectionQuery.value) {
      return collectionSeoPolicy.value?.canonicalPath || route.path || "/";
    }

    return pageSeo.value?.canonical || route.path || "/";
  },
);
const canonicalUrl = computed(() =>
  toAbsoluteUrl(siteUrl.value, canonicalPath.value),
);
const { robots: defaultRobots } = useIndexingPolicy({
  pageNoindex: computed(() => isHeroPreview(route.path) || Boolean(catalogLocale(route.path)) || Boolean(supportLocale(route.path)) || Boolean(blogLocale(route.path)) || Boolean(vehicleLocale(route.path)) || Boolean(pageSeo.value?.noindex)),
});
const robots = computed(() => {
  if (defaultRobots.value.startsWith("noindex")) {
    return defaultRobots.value;
  }

  return collectionSeoPolicy.value?.robots || defaultRobots.value;
});

const locale = computed(() => uiLocaleFromPath(route.path));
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
const seoTitle = computed(() => {
  const language = locale.value;
  const source = pageSeo.value?.title;
  if (!language) return source || undefined;
  const suffix = ` | ${siteName.value}`;
  const base = source?.endsWith(suffix) ? source.slice(0, -suffix.length) : source;
  const localizedTitle = localizedVehicleTitle.value || localizedSeo.value?.seo_title
    || (base ? uiText(language, base) : undefined);
  return localizedTitle ? localizedTitle + suffix : undefined;
});
const seoDescription = computed(() => {
  const language = locale.value;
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
  link: [{ rel: "canonical", href: canonicalUrl.value }],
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
