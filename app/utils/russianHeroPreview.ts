import type { ComponentsMap, HeroSectionData } from "~/types/page";

export type HeroPreviewLocale = "ru" | "en";

export const heroPreviewLocale = (path: string): HeroPreviewLocale | undefined => {
  if (path === "/ru" || path === "/ru/") return "ru";
  if (path === "/en" || path === "/en/") return "en";
};

export const isHeroPreview = (path: string) => Boolean(heroPreviewLocale(path));

export const homeHeroTranslations = (components: ComponentsMap) =>
  (Object.values(components).find(({ conf }) => conf.componentName === "HeroSection")
    ?.data as HeroSectionData | undefined)?.translations;

export const heroInterfaceCopy = {
  ru: {
    quality: "Автозапчасти премиум-класса",
    financing: "Рассрочка от Credo Bank и оплата частями с Dayavi",
    installment: "Рассрочка",
    splitPayment: "Оплата частями",
    carousel: "Карусель",
    offers: "Предложения FlexDrive",
    chooseBanner: "Выберите баннер",
    banner: "баннер",
    parts: "Автозапчасти",
    catalogLabel: "Каталог автозапчастей",
  },
  en: {
    quality: "Premium auto parts",
    financing: "Credo Bank installments and Dayavi split payments",
    installment: "Installments",
    splitPayment: "Split payments",
    carousel: "Carousel",
    offers: "FlexDrive offers",
    chooseBanner: "Choose a banner",
    banner: "banner",
    parts: "Auto parts",
    catalogLabel: "Auto parts catalog",
  },
};
