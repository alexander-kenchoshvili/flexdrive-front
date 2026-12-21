import { createError } from "h3";
import { markPagePending } from "~/utils/pageScrollCoordinator";
import type { LocationQueryRaw } from "vue-router";
import { apiFetchRaw } from "~/composables/apiFetch";
import type { CatalogCategoryItem } from "~/types/catalog";
import {
  resolveHttpStatusCode,
  resolveHttpStatusMessage,
} from "~/utils/httpError";
import {
  buildCatalogCategoryPath,
  getCatalogCategorySlugFromPath,
} from "~/utils/routePaths";
import { catalogLocale, catalogLocalePath, catalogSourcePath } from "~/utils/catalogLocale";
import { blogLocale, blogLocalePath, blogSourcePath, hasBlogTranslation, isBlogListPath } from "~/utils/blogLocale";
import { vehicleLocale, vehicleLocalePath, vehicleSourcePath, isVehicleDirectoryPath } from "~/utils/vehicleLocale";
import { isSupportPath, supportLocale, supportSourcePath } from "~/utils/supportLocale";
import { accountLocale, accountSourcePath, isAuthCmsPath } from "~/utils/accountLocale";
import { commerceLocale } from "~/utils/commerceLocale";
import { enabledStorefrontLocales, uiLocaleFromPath } from "~/utils/uiLocale";
import { normalizeSeoPath } from "~/utils/seoIndexing";
import { heroPreviewLocale, homeHeroTranslations, isHeroPreview } from "~/utils/russianHeroPreview";

const firstQueryValue = (value: unknown) => {
  if (Array.isArray(value)) {
    return value[0] ?? undefined;
  }

  return typeof value === "string" ? value : undefined;
};

const withoutCategoryQuery = (query: LocationQueryRaw) => {
  const nextQuery: LocationQueryRaw = { ...query };
  delete nextQuery.category;
  return nextQuery;
};

const resolveCatalogCategorySlug = async (value: string) => {
  const normalizedValue = String(value || "").trim();

  if (!normalizedValue) {
    return null;
  }

  if (!/^\d+$/.test(normalizedValue)) {
    return normalizedValue;
  }

  try {
    const categories = await apiFetchRaw<CatalogCategoryItem[]>(
      "/catalog/categories/",
    );
    const matchedCategory = categories.find(
      (category) => category.id === Number(normalizedValue),
    );

    return matchedCategory?.slug || null;
  } catch {
    return null;
  }
};

const throwRouteLoadError = (error: unknown) => {
  const statusCode = resolveHttpStatusCode(error) ?? 500;
  const statusMessage =
    resolveHttpStatusMessage(error) ||
    (statusCode === 404
      ? "გვერდი ვერ მოიძებნა"
      : "გვერდის ჩატვირთვა ვერ მოხერხდა");

  throw createError({
    cause: error,
    statusCode,
    statusMessage,
  });
};

const isCatalogCollectionPath = (path: string) => {
  const normalizedPath = normalizeSeoPath(path);
  return (
    catalogSourcePath(normalizedPath) === "/catalog" ||
    Boolean(getCatalogCategorySlugFromPath(normalizedPath))
  );
};

export default defineNuxtRouteMiddleware(async (to, from) => {
  const requestedLanguage = uiLocaleFromPath(to.path);
  if (requestedLanguage && !enabledStorefrontLocales(
    useRuntimeConfig().public.storefrontLocales,
    import.meta.dev,
  ).includes(requestedLanguage)) {
    throw createError({ statusCode: 404 });
  }

  const store = useGlobalStore();
  const skipCmsLoader = Boolean(to.meta?.skipCmsLoader);
  const locale = heroPreviewLocale(to.path);
  const catalogLanguage = catalogLocale(to.path);
  const blogLanguage = blogLocale(to.path);
  const existingLocale = blogLanguage || catalogLanguage || commerceLocale(to.path) || accountLocale(to.path) || supportLocale(to.path);
  const vehicleLanguage = existingLocale ? undefined : vehicleLocale(to.path);
  const cmsPath = locale ? "/" : blogLanguage ? blogSourcePath(to.path) : vehicleLanguage ? vehicleSourcePath(to.path) : supportSourcePath(accountSourcePath(catalogSourcePath(to.path)));
  const normalizedPath = normalizeSeoPath(cmsPath || "/");

  if (normalizedPath === "/catalog") {
    const legacyCategory = firstQueryValue(to.query.category);

    if (legacyCategory) {
      const categorySlug = await resolveCatalogCategorySlug(legacyCategory);

      if (categorySlug) {
        return navigateTo(
          {
            path: catalogLocalePath(buildCatalogCategoryPath(categorySlug), catalogLanguage),
            query: withoutCategoryQuery(to.query),
          },
          {
            redirectCode: 301,
            replace: true,
          },
        );
      }
    }
  }

  if (skipCmsLoader) {
    const segments = normalizedPath.split("/");
    const slug = segments[1] || "main";

    store.resetPageState();
    store.setCurrentMenu(slug);
    return;
  }

  if (
    import.meta.client &&
    from &&
    catalogLocale(from.path) === catalogLanguage &&
    isCatalogCollectionPath(from.path || "/") &&
    isCatalogCollectionPath(to.path || "/")
  ) {
    return;
  }

  if (import.meta.client && store.isComponentsLoad && cmsPath === "/" &&
      (from.path === "/" || isHeroPreview(from.path))) {
    if (locale && !homeHeroTranslations(store.components)?.[locale]) {
      return navigateTo("/", { replace: true });
    }
    return;
  }

  if (import.meta.client && from && store.isComponentsLoad) {
    const isSameAccountPage = isAuthCmsPath(to.path)
      && normalizeSeoPath(accountSourcePath(from.path)) === normalizedPath;
    const isSameSupportPage = isSupportPath(to.path)
      && normalizeSeoPath(supportSourcePath(from.path)) === normalizedPath;
    if (isSameAccountPage || isSameSupportPage) return;
  }

  if (import.meta.client && from && to.path === from.path) {
    return;
  }

  if (import.meta.client) {
    // A reused CMS page may not trigger Nuxt page:start again.
    markPagePending(to.fullPath);
  }

  store.isComponentsLoad = false;

  const loadPage = async () => {
    try {
      await store.initPage(cmsPath);
    } catch (error) {
      throwRouteLoadError(error);
    }
  };

  if (import.meta.server) {
    await loadPage();
  }

  if (import.meta.client && !store.isComponentsLoad) {
    await loadPage();
  }

  if (locale && !homeHeroTranslations(store.components)?.[locale]) {
    return navigateTo("/", { replace: true });
  }

  if (blogLanguage && !isBlogListPath(cmsPath)
      && !Object.values(store.components || {}).some((component) =>
        component.conf.componentName === "BlogInner" && hasBlogTranslation(component.data.home_translations?.[blogLanguage])
      )) {
    throw createError({ statusCode: 404 });
  }

  if (vehicleLanguage && !isVehicleDirectoryPath(cmsPath)
      && !Object.values(store.components || {}).some(({ data }) => data.vehicle_model
        && (!data.vehicle_model.part || Boolean(data.vehicle_model.localized_part_names?.[vehicleLanguage])))) {
    throw createError({ statusCode: 404 });
  }

  if (
    store.canonicalPath &&
    normalizeSeoPath(store.canonicalPath) !== normalizedPath
  ) {
    return navigateTo(
      {
        path: blogLanguage ? blogLocalePath(store.canonicalPath, blogLanguage) : vehicleLanguage ? vehicleLocalePath(store.canonicalPath, vehicleLanguage) : catalogLocalePath(store.canonicalPath, catalogLanguage),
        query: to.query,
      },
      {
        redirectCode: 301,
        replace: true,
      },
    );
  }
});
