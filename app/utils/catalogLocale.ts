import type { HomeLocale } from "~/utils/homeCopy";

export const catalogLocale = (path: string): HomeLocale | undefined => {
  const locale = /^\/(en|ru)\/catalog(?:\/|$)/.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const catalogSourcePath = (path: string) => catalogLocale(path) ? path.slice(3) : path;

export const catalogLocalePath = (path: string, locale?: HomeLocale) => locale ? `/${locale}${path}` : path;
