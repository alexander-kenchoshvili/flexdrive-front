import type { HomeLocale } from "~/utils/homeCopy";

const ACCOUNT_PATH = /^(?:\/(en|ru))?\/(?:login|register|forgot-password|resend-activation|profile(?:\/orders(?:\/[^/]+)?)?|(?:activate|reset-password|confirm-email)\/[^/]+)\/?$/;
const AUTH_CMS_PATH = /^\/(?:login|register|forgot-password)\/?$/;

export const isAccountPath = (path: string) => ACCOUNT_PATH.test(path);

export const accountLocale = (path: string): HomeLocale | undefined => {
  const locale = ACCOUNT_PATH.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const accountSourcePath = (path: string) => accountLocale(path) ? path.slice(3) : path;
export const isAuthCmsPath = (path: string) => AUTH_CMS_PATH.test(accountSourcePath(path));

export const accountLocalePath = (path: string, locale?: HomeLocale) => {
  if (!locale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
};
