import type { LocationQuery } from "vue-router";
import type { CatalogVinContext } from "~/types/catalog";
import type { HomeLocale } from "~/utils/homeCopy";

export const catalogLocale = (path: string): HomeLocale | undefined => {
  const locale = /^\/(en|ru)\/catalog(?:\/|$)/.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const catalogSourcePath = (path: string) => catalogLocale(path) ? path.slice(3) : path;

export const catalogLocalePath = (path: string, locale?: HomeLocale) => locale ? `/${locale}${path}` : path;

export const catalogVinContext = ({ make, model, year, variant }: LocationQuery): CatalogVinContext | undefined => {
  if (typeof make === "string" && make && typeof model === "string" && model
    && typeof year === "string" && /^\d{4}$/.test(year)
    && typeof variant === "string" && /^[a-z_]+(?:,[a-z_]+){0,3}$/.test(variant)) {
    return { make, model, year, variant };
  }
  return undefined;
};
