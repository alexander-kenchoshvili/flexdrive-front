import type { HomeLocale } from "~/utils/homeCopy";

const SUPPORT_PATH = /^(?:\/(en|ru))?\/(?:about-us|contact|delivery|privacy-policy|terms|payment-methods|returns|installments|order-status)\/?$/;

export const isSupportPath = (path: string) => SUPPORT_PATH.test(path);

export const supportLocale = (path: string): HomeLocale | undefined => {
  const locale = SUPPORT_PATH.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const supportSourcePath = (path: string) => supportLocale(path) ? path.slice(3) : path;

export const supportLocalePath = (path: string, locale?: HomeLocale) =>
  locale && isSupportPath(path) ? `/${locale}${supportSourcePath(path)}` : path;

export const localizeSupportLinks = (html: string, locale: HomeLocale) =>
  html.replace(/(\shref=(["']))(\/[^"'#?]+)([?#][^"']*)?\2/gi,
    (match, start: string, quote: string, path: string, suffix?: string) =>
      isSupportPath(path) ? `${start}${supportLocalePath(path, locale)}${suffix ?? ""}${quote}`
        : path === "/profile" ? `${start}/${locale}${path}${suffix ?? ""}${quote}` : match,
  );
