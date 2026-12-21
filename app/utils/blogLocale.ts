import type { HomeLocale } from "~/utils/homeCopy";

const copy: Record<HomeLocale, Record<string, string>> = {
  en: {
    "მთავარი": "Home",
    "ბლოგი": "Blog",
    "რედაქცია": "Editorial team",
    "გვერდი": "Page",
    "ბლოგის ჩატვირთვა დროებით ვერ მოხერხდა": "Unable to load the blog right now",
    "მონაცემების განახლება ვერ მოხერხდა. ნაჩვენებია ბოლოს მიღებული შედეგები.": "Unable to refresh. Showing the latest available results.",
    "ბლოგების ჩატვირთვა ვერ მოხერხდა.": "Unable to load the articles.",
    "სცადე თავიდან ან გადაამოწმე API კავშირი.": "Try again or check your connection.",
    "თავიდან ცდა": "Try again",
    "არჩეული პარამეტრებით სტატიები ვერ მოიძებნა.": "No articles match these filters.",
    "ძებნა ბლოგში...": "Search articles…",
    "მსგავსი სტატიები": "Related articles",
    "გააზიარე": "Share",
    "ბმული დაკოპირდა": "Link copied",
    "ბმულის კოპირება": "Copy link",
    "დაკოპირდა": "Copied",
    "დააკოპირე ბმული": "Copy link",
    "Telegram-ზე გაზიარება": "Share on Telegram",
    "Facebook-ზე გაზიარება": "Share on Facebook",
    "ყველა": "All",
    "უახლესი → უძველესი": "Newest first",
    "უძველესი → უახლესი": "Oldest first",
    "კითხვის დრო: მოკლე → გრძელი": "Reading time: shortest first",
    "კითხვის დრო: გრძელი → მოკლე": "Reading time: longest first",
    "ნაპოვნია": "Found",
    "დალაგება": "Sort",
    "ავტობაზარი": "Car market",
  },
  ru: {
    "მთავარი": "Главная",
    "ბლოგი": "Блог",
    "რედაქცია": "Редакция",
    "გვერდი": "Страница",
    "ბლოგის ჩატვირთვა დროებით ვერ მოხერხდა": "Не удалось загрузить блог",
    "მონაცემების განახლება ვერ მოხერხდა. ნაჩვენებია ბოლოს მიღებული შედეგები.": "Не удалось обновить данные. Показаны последние полученные результаты.",
    "ბლოგების ჩატვირთვა ვერ მოხერხდა.": "Не удалось загрузить статьи.",
    "სცადე თავიდან ან გადაამოწმე API კავშირი.": "Попробуйте ещё раз или проверьте подключение.",
    "თავიდან ცდა": "Попробовать снова",
    "არჩეული პარამეტრებით სტატიები ვერ მოიძებნა.": "По выбранным параметрам статьи не найдены.",
    "ძებნა ბლოგში...": "Поиск по блогу…",
    "მსგავსი სტატიები": "Похожие статьи",
    "გააზიარე": "Поделиться",
    "ბმული დაკოპირდა": "Ссылка скопирована",
    "ბმულის კოპირება": "Копировать ссылку",
    "დაკოპირდა": "Скопировано",
    "დააკოპირე ბმული": "Копировать ссылку",
    "Telegram-ზე გაზიარება": "Поделиться в Telegram",
    "Facebook-ზე გაზიარება": "Поделиться в Facebook",
    "ყველა": "Все",
    "უახლესი → უძველესი": "Сначала новые",
    "უძველესი → უახლესი": "Сначала старые",
    "კითხვის დრო: მოკლე → გრძელი": "Время чтения: сначала короткие",
    "კითხვის დრო: გრძელი → მოკლე": "Время чтения: сначала длинные",
    "ნაპოვნია": "Найдено",
    "დალაგება": "Сортировка",
    "ავტობაზარი": "Авторынок",
  },
};

const BLOG_PATH = /^(?:\/(en|ru))?\/blogs(?:\/[1-9]\d*-[a-z0-9-]+)?\/?$/;

export const isBlogPath = (path: string) => BLOG_PATH.test(path);
export const isBlogListPath = (path: string) => /^\/blogs\/?$/.test(blogSourcePath(path));

export const blogLocale = (path: string): HomeLocale | undefined => {
  const locale = BLOG_PATH.exec(path)?.[1];
  return locale === "en" || locale === "ru" ? locale : undefined;
};

export const blogSourcePath = (path: string) => blogLocale(path) ? path.slice(3) : path;
export const blogLocalePath = (path: string, locale?: HomeLocale) =>
  locale && isBlogPath(path) ? "/" + locale + blogSourcePath(path) : path;

export const blogText = (locale: HomeLocale | undefined, value: string) => {
  const messages = locale ? copy[locale] : undefined;
  return messages && Object.prototype.hasOwnProperty.call(messages, value) ? messages[value] ?? value : value;
};

export const hasBlogTranslation = (copy?: { title?: string; excerpt?: string; editor?: string }) =>
  Boolean(copy?.title?.trim() && copy.excerpt?.trim() && copy.editor?.trim());

export const blogResultLabel = (locale: HomeLocale | undefined, count: number) => {
  if (!locale) return "სტატია";
  if (locale === "en") return count === 1 ? "article" : "articles";
  const plural = new Intl.PluralRules("ru").select(count);
  return plural === "one" ? "статья" : plural === "few" ? "статьи" : "статей";
};

export const blogDate = (locale: HomeLocale, value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Tbilisi" }).format(date)
    : "";
};
