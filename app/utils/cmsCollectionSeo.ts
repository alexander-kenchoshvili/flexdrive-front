import categoryCopy from "./categorySeoCopy.json";
import type { CatalogCategoryItem } from "~/types/catalog";
import type { VehicleMakePageData, VehicleModelCatalogContext } from "~/types/page";
import type { LocationQuery, LocationQueryValue } from "vue-router";
import {
  getCatalogCategorySlugFromPath,
} from "~/utils/routePaths";
import { normalizeSeoPath, sourceSeoPath } from "~/utils/seoIndexing";

type CmsCollectionSeoPolicy = {
  canonicalPath: string;
  robots?: "index, follow" | "noindex, follow";
};

const firstQueryValue = (
  value: LocationQueryValue | LocationQueryValue[] | undefined,
) => {
  if (Array.isArray(value)) {
    return value[0] ?? undefined;
  }

  return value ?? undefined;
};

const normalizeQuery = (query: LocationQuery) => {
  const normalized: Record<string, string> = {};

  Object.entries(query).forEach(([key, value]) => {
    const parsedValue = firstQueryValue(value);
    if (parsedValue === undefined || parsedValue === "") {
      return;
    }

    normalized[key] = String(parsedValue);
  });

  return normalized;
};

const toPositivePage = (value: string | undefined) => {
  if (!value) return null;

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 1) {
    return null;
  }

  return parsed;
};

const buildCanonicalPathWithPage = (path: string, page: number | null) => {
  if (!page) {
    return path;
  }

  return `${path}?page=${page}`;
};

const resolveCollectionPolicy = (
  path: string,
  query: Record<string, string>,
): CmsCollectionSeoPolicy => {
  const { page, ...otherQuery } = query;
  const currentPage = toPositivePage(page);
  const hasOtherQuery = Object.keys(otherQuery).length > 0;

  if (hasOtherQuery) {
    return {
      canonicalPath: path,
      robots: "noindex, follow",
    };
  }

  return {
    canonicalPath: buildCanonicalPathWithPage(path, currentPage),
    robots: "index, follow",
  };
};

export const resolveCmsCollectionSeoPolicy = (
  path: string,
  query: LocationQuery,
  vehicleModelCatalog = false,
): CmsCollectionSeoPolicy | null => {
  const normalizedPath = normalizeSeoPath(path);
  const sourcePath = sourceSeoPath(normalizedPath);
  const normalizedQuery = normalizeQuery(query);

  if (
    vehicleModelCatalog || sourcePath === "/catalog" ||
    getCatalogCategorySlugFromPath(normalizedPath)
  ) {
    return resolveCollectionPolicy(normalizedPath, normalizedQuery);
  }

  if (sourcePath === "/blogs") {
    return resolveCollectionPolicy(normalizedPath, normalizedQuery);
  }

  return null;
};

// Search and social metadata only. The catalog also displays its original
// description as the visible subtitle, so never mutate the API payload here.
type Language = "en" | "ru" | undefined;
type Metadata = { title: string; description: string };
const reviewedCategories: Partial<Record<string, Record<"ka" | "en" | "ru", Metadata>>> = categoryCopy;
const categoryTerms: Record<string, [string, string, string]> = {
  "stabilizatoris-detalebi": ["სტერჟინები და სტაბილიზატორის დეტალები", "Sway Bar Links & Stabilizer Parts", "Стойки и детали стабилизатора"],
  "tulkebi-da-rezinebi": ["რაზვალნი ტულკები და რეზინები", "Suspension Bushings & Rubber Mounts", "Сайлентблоки и втулки подвески"],
  "sharavoebi-da-sachis-detalebi": ["შარავოები და ნაკანეჩნიკები", "Ball Joints & Steering Parts", "Шаровые опоры и рулевые наконечники"],
  kapotebi: ["მანქანის კაპოტები — რკინა და ალუმინი", "Steel & Aluminum Car Hoods", "Стальные и алюминиевые капоты"],
  bamperebi: ["წინა და უკანა ბამპერები", "Front & Rear Bumpers", "Передние и задние бамперы"],
  sarkeebi: ["მანქანის გვერდითი სარკეები და ხუფები", "Side Mirrors & Covers", "Боковые зеркала и крышки"],
  "bamperebi-da-tskhaurebi": ["ბამპერები და ვიზუალის ნაწილები", "Bumpers & Exterior Parts", "Бамперы и детали экстерьера"],
  eleqtrooba: ["ავტომობილის ელექტროობა", "Automotive Electrical Parts", "Автоэлектрика"],
};

const categoryDescriptions: Record<string, string> = {
  "stabilizatoris-detalebi": "შეარჩიე წინა ან უკანა სტერჟინა ავტომობილის მარკის, მოდელისა და წლის მიხედვით. შეადარე ფასები და გადაამოწმე თავსებადობა FlexDrive-ზე.",
  "sharavoebi-da-sachis-detalebi": "მოძებნე შარავოი, ნაკანეჩნიკი ან საჭის წიაგი. შეადარე ფასები და შეამოწმე მოდელი და დაყენების მხარე FlexDrive-ზე.",
  "tulkebi-da-rezinebi": "შეარჩიე რაზვალნი ტულკები, საკიდრის ტულკები და სტაბილიზატორის რეზინები შენი მანქანის მოდელისა და წლის მიხედვით.",
  kapotebi: "შეადარე რკინისა და ალუმინის კაპოტების ფასები. შეამოწმე მასალა და თავსებადობა მანქანის მოდელისა და გამოშვების წლის მიხედვით.",
};

// The title template supplies the brand after any pagination suffix.
function preferSaved(saved: { title?: string | null; description?: string | null } | undefined, fallback: Metadata): Metadata {
  return {
    title: saved?.title?.trim().replace(/\s*\|\s*FlexDrive$/i, "").trim() || fallback.title,
    description: saved?.description?.trim() || fallback.description,
  };
}

export function categoryMetadata(category: CatalogCategoryItem, language: Language): Metadata {
  return preferSaved(category.listing_seo?.[language ?? "ka"], categoryFallback(category, language));
}

function categoryFallback(category: CatalogCategoryItem, language: Language): Metadata {
  const { name, slug, seo } = category;
  const saved = seo?.title?.trim();
  const generated = !saved || saved === `${name} კატეგორია`
    || saved === `${name} — ავტონაწილები | FlexDrive`;
  // Keep a custom Georgian CMS title and description together.
  const reviewed = reviewedCategories[slug]?.[language ?? "ka"];
  if (reviewed && (language || generated)) return { ...reviewed };

  const terms = categoryTerms[slug];
  const label = terms?.[language === "en" ? 1 : language === "ru" ? 2 : 0]
    || (language && category.localized_names?.[language]) || name;
  if (language === "en") return {
    title: /\bparts\b/i.test(label) ? label : `${label} — Auto Parts`,
    description: `${label} at FlexDrive. Compare prices and check fitment by vehicle make, model and year.`,
  };
  if (language === "ru") return {
    title: /запчасти/i.test(label) ? label : `${label} — автозапчасти`,
    description: `${label} на FlexDrive. Сравните цены и проверьте совместимость по марке, модели и году выпуска автомобиля.`,
  };
  const title = label.includes(" — ") || label.length > 39 ? label : `${label} — ავტონაწილები`;
  const fallback = `${label} — შეადარე ფასები და შეარჩიე ავტონაწილები მარკის, მოდელისა და გამოშვების წლის მიხედვით FlexDrive-ზე.`;
  const description = seo?.description?.trim();
  return {
    title: generated ? title : saved,
    description: (generated && categoryDescriptions[slug]) ||
      (description && !description.startsWith(`დაათვალიერე ${name} კატეგორიის`) ? description : fallback),
  };
}

const georgianNames: Record<string, string> = {
  subaru: "სუბარუს", volkswagen: "ფოლკსვაგენის", mazda: "მაზდას", toyota: "ტოიოტას",
  honda: "ჰონდას", ford: "ფორდის", hyundai: "ჰიუნდაის", nissan: "ნისანის",
  kia: "კიას", lexus: "ლექსუსის", audi: "აუდის", mitsubishi: "მიცუბიშის",
  forester: "ფორესტერის", outback: "აუთბექის", impreza: "იმპრეზას", crosstrek: "კროსტრეკის",
  legacy: "ლეგასის", jetta: "ჯეტას", passat: "პასატის", camry: "ქამრის", corolla: "კოროლას",
};

export function vehicleMetadata(
  vehicle: VehicleMakePageData | VehicleModelCatalogContext, language: Language,
): Metadata | undefined {
  const fallback = vehicleFallback(vehicle, language);
  return fallback && preferSaved(vehicle.listing_seo?.[language ?? "ka"], fallback);
}

function vehicleFallback(
  vehicle: VehicleMakePageData | VehicleModelCatalogContext, language: Language,
): Metadata | undefined {
  const model = "model" in vehicle ? vehicle : undefined;
  const name = [vehicle.make.name, model?.model.name, model?.year].filter(Boolean).join(" ");
  if (model?.part) {
    const part = language ? model.localized_part_names?.[language] : model.part_name;
    if (!part) return undefined;
    if (language === "en") return { title: `${name} ${part} — Prices & Fitment`,
      description: `Compare prices for ${name} ${part} and check vehicle compatibility and part numbers on FlexDrive.` };
    if (language === "ru") return { title: `${part} для ${name} — цены и подбор`,
      description: `${part} для ${name} на FlexDrive. Сравните цены, проверьте номера деталей и совместимость с автомобилем.` };
    return { title: `${name} — ${part} — ფასი და შერჩევა`,
      description: `${name} — ${part}. შეადარე ფასები, გადაამოწმე ნაწილის კოდი და თავსებადობა FlexDrive-ზე.` };
  }
  const models = "models" in vehicle ? vehicle.models.filter(m => m.product_count > 0).slice(0, 5).map(m => m.name).join(", ") : "";
  const intro = models ? `${name} — ${models}. ` : "";
  if (language === "en") return { title: `${name} Auto Parts — Prices & Fitment`,
    description: `${intro}Find ${name} parts by ${model ? "year" : "model and year"}. Compare prices and check OEM numbers on FlexDrive.` };
  if (language === "ru") return { title: `Запчасти для ${name} — цены и подбор`,
    description: `${intro}Подберите запчасти для ${name} по ${model ? "году выпуска" : "модели и году выпуска"}. Сравните цены и проверьте OEM-коды на FlexDrive.` };
  const alias = georgianNames[(model?.model.name || vehicle.make.name).toLowerCase()];
  return {
    title: alias ? `${name} ნაწილები — ${alias} ავტონაწილები` : `${name} ავტონაწილები — ფასი და შერჩევა`,
    description: `${intro}${name} ნაწილები — შეარჩიე ${model ? "გამოშვების წლის" : "მოდელისა და წლის"} მიხედვით, შეადარე ფასები და გადაამოწმე OEM კოდი FlexDrive-ზე.`,
  };
}
