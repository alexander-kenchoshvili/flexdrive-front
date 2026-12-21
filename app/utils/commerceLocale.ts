import type { HomeLocale } from "~/utils/homeCopy";

const COMMERCE_PATH = /^(?:\/(en|ru))?\/(?:cart|wishlist|checkout(?:\/(?:success|credo)\/[^/]+|\/payment\/(?:success|fail))?|buy-now\/checkout)\/?$/;

export const isCommercePath = (path: string) => COMMERCE_PATH.test(path);

export const commerceLocale = (path: string): HomeLocale | undefined => {
  const locale = COMMERCE_PATH.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const commerceSourcePath = (path: string) => commerceLocale(path) ? path.slice(3) : path;

export const commerceLocalePath = (path: string, locale?: HomeLocale) => {
  if (!locale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
};
