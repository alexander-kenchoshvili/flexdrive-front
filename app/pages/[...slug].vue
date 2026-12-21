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
import { heroPreviewLocale, isHeroPreview } from "~/utils/russianHeroPreview";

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

const localizedSeo = computed(() => {
  const locale = supportLocale(route.path) ?? blogLocale(route.path) ?? vehicleLocale(route.path);
  const component = Object.values(globalStore.components || {})[0];
  return locale ? component?.data.home_translations?.[locale] : undefined;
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
const seoTitle = computed(() => localizedVehicleTitle.value ? localizedVehicleTitle.value + " | " + siteName.value : localizedSeo.value?.seo_title
  ? `${localizedSeo.value.seo_title} | ${siteName.value}` : pageSeo.value?.title || undefined);
const seoDescription = computed(() => localizedSeo.value?.seo_description || localizedSeo.value?.description || pageSeo.value?.description || undefined);
// A CMS SEO image may override the common banner only for a real blog article.
const articleSeoImage = computed(() => {
  const isArticle = globalStore.isSingleView && Object.values(globalStore.components || {})
    .some((component) => component.conf.componentName === "BlogInner");
  return isArticle ? pageSeo.value?.image : undefined;
});
useSocialImage(articleSeoImage, () => pageSeo.value?.title);

useHead(() => ({
  htmlAttrs: { lang: heroPreviewLocale(route.path) ?? catalogLocale(route.path) ?? accountLocale(route.path) ?? supportLocale(route.path) ?? blogLocale(route.path) ?? vehicleLocale(route.path) ?? "ka" },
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
