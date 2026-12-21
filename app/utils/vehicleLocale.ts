import type { HomeLocale } from "~/utils/homeCopy";

const MAKE_DIRECTORY = /^\/vehicles(?:\/[1-9]\d*-[a-z0-9-]+)?\/?$/;
const LOCALIZED_VEHICLE = /^\/(en|ru)(\/(?:vehicles(?:\/[1-9]\d*-[a-z0-9-]+)?|parts\/[a-z0-9_-]+\/[a-z0-9_-]+\/(?:(?:19\d{2}|20\d{2}|2100)\/)?[^/?#\\]+|[a-z0-9]+(?:-[a-z0-9]+)+)\/?)$/;

export const isVehicleDirectoryPath = (path: string) => MAKE_DIRECTORY.test(path);

export const vehicleLocale = (path: string): HomeLocale | undefined => {
  const locale = LOCALIZED_VEHICLE.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const vehicleSourcePath = (path: string) => vehicleLocale(path) ? path.slice(3) : path;

export const vehicleLocalePath = (path: string, locale?: HomeLocale) => {
  if (!locale) return path;
  return path === "/" ? "/" + locale : "/" + locale + path;
};

export const vehicleCopy = {
  ka: {
    home: "მთავარი", catalog: "კატალოგი",
    heading: "{name} — ავტონაწილები", allParts: "{name} — ყველა ნაწილი",
    byModel: "აირჩიე მოდელი და ნახე ყველა წლოვანების ნაწილები.",
    selectModel: "აირჩიე მოდელი", noModels: "ამ მარკისთვის მოდელები ჯერ არ არის ხელმისაწვდომი.",
    allYears: "ყველა წელი", viewParts: "ნაწილების ნახვა",
    modelTitle: "{name} — ავტონაწილები",
    modelSubtitle: "ყველა წლოვანების ნაწილები. ზუსტი თავსებადობისთვის აირჩიე შენი ავტომობილის გამოშვების წელი.",
  },
  en: {
    home: "Home", catalog: "Catalog",
    heading: "Auto parts for {name}", allParts: "All parts for {name}",
    byModel: "Choose a model to see parts for all model years.",
    selectModel: "Choose a model", noModels: "No models are available for this make yet.",
    allYears: "All model years", viewParts: "View parts",
    modelTitle: "Auto parts for {name}",
    modelSubtitle: "Parts for all model years. Select your vehicle's year to check fitment.",
  },
  ru: {
    home: "Главная", catalog: "Каталог",
    heading: "Автозапчасти для {name}", allParts: "Все запчасти для {name}",
    byModel: "Выберите модель, чтобы увидеть запчасти для всех годов выпуска.",
    selectModel: "Выберите модель", noModels: "Для этой марки пока нет доступных моделей.",
    allYears: "Все годы выпуска", viewParts: "Смотреть запчасти",
    modelTitle: "Автозапчасти для {name}",
    modelSubtitle: "Запчасти для всех годов выпуска. Укажите год выпуска вашего автомобиля, чтобы проверить совместимость.",
  },
} as const;
