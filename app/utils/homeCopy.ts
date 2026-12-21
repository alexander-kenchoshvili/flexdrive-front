export type HomeLocale = "en" | "ru";
type HomeCardText = Partial<Record<"name" | "category" | "subtitle", string>>;

export interface HomeCopy {
  title?: string;
  subtitle?: string;
  buttonText?: string;
  description?: string;
  editor?: string;
  seo_title?: string;
  seo_description?: string;
  category?: string;
  excerpt?: string;
  author_name?: string;
  author_role?: string;
  brand_description?: string;
  working_hours?: string;
  city?: string;
  copyright_text?: string;
  links?: Record<string, { name?: string }>;
  cards?: Record<string, HomeCardText>;
}

export type HomeTranslations = Partial<Record<HomeLocale, HomeCopy>>;

export const homeCountLabel = (locale: HomeLocale | undefined, count: number, key: "benefit" | "step" | "model") => {
  if (!locale) return { benefit: "უპირატესობა", step: "ნაბიჯი", model: "მოდელი" }[key];
  if (locale === "en") return count === 1 ? key : `${key}s`;
  const forms = { benefit: ["преимущество", "преимущества", "преимуществ"], step: ["шаг", "шага", "шагов"], model: ["модель", "модели", "моделей"] };
  const plural = new Intl.PluralRules("ru").select(count);
  return forms[key][plural === "one" ? 0 : plural === "few" ? 1 : 2];
};

export const homeInterface = {
  ka: {
    featured: "გამორჩეული ავტონაწილები",
    allProducts: "ყველა პროდუქტის ნახვა",
    productsLoading: "პროდუქტები იტვირთება...",
    productsError: "გამორჩეული პროდუქტების ჩატვირთვა ვერ მოხერხდა.",
    productSlide: "გამორჩეული პროდუქტების სლაიდი",
    categories: "კატეგორიები",
    allCategories: "ყველა კატეგორია",
    categoriesLoading: "კატეგორიები იტვირთება...",
    categoriesError: "კატეგორიების ჩატვირთვა ვერ მოხერხდა.",
    noCategories: "კატეგორიები ჯერ არ არის დამატებული.",
    categorySlide: "კატეგორიების სლაიდი",
    category: "კატეგორია",
    byMake: "ნაწილები მარკის მიხედვით",
    byMakeSubtitle: "აირჩიე ავტომობილის მარკა და პირდაპირ გადადი შესაბამისი ნაწილების კატალოგში.",
    allMakes: "ყველა მარკის ნახვა",
    makeSlide: "მარკების სლაიდი",
    viewModels: "მოდელების ნახვა",
    viewParts: "ნაწილების ნახვა",
    faq: "ხშირად დასმული კითხვები",
    howTitle: "აირჩიე გზა შეკვეთამდე Flex[[Drive]]-ზე",
    guest: "სტუმარი",
    registered: "რეგისტრირებული",
    orderFlow: "შეკვეთის გზა",
    noSteps: "ნაბიჯები დროებით არ არის დამატებული.",
    register: "დარეგისტრირდი",
    step: "ნაბიჯი",
    articles: "სასარგებლო სტატიები",
    articlesSubtitle: "იხილეთ ექსპერტული რჩევები და გზამკვლევები ავტონაწილებზე, ავტომობილის მოვლასა და სწორ არჩევანზე.",
    allArticles: "ყველა სტატია",
    articlesError: "ბლოგების ჩატვირთვა ვერ მოხერხდა.",
    articlesErrorHint: "სცადე თავიდან ან გადაამოწმე API კავშირი.",
    retry: "თავიდან ცდა",
    noArticles: "სტატიები ჯერ არ დამატებულა.",
    blogSlides: "ბლოგის სლაიდები",
    blogSlide: "ბლოგის სლაიდი",
    minutes: "წთ",
    editorialTeam: "რედაქცია",
    new: "ახალი",
    sale: "ფასდაკლება",
    askPrice: "ფასი დასაზუსტებელია",
    outOfStock: "არ არის მარაგში",
    inStock: "მარაგშია",
    brand: "ბრენდი",
    save: "სასურველებში შენახვა",
    autoPart: "ავტონაწილი",
    details: "დეტალების ნახვა",
    footerNavigation: "ნავიგაცია",
    footerHelp: "მომსახურება",
    footerContact: "კონტაქტი",
    footerLegal: "Footer legal links",
    cookies: "ქუქიების პარამეტრები",
  },
  en: {
    featured: "Featured Auto Parts",
    allProducts: "Shop All Parts",
    productsLoading: "Loading products…",
    productsError: "Could not load featured products.",
    productSlide: "Featured products slide",
    categories: "Categories",
    allCategories: "All Categories",
    categoriesLoading: "Loading categories…",
    categoriesError: "Could not load categories.",
    noCategories: "No categories yet.",
    categorySlide: "Categories slide",
    category: "category",
    byMake: "Parts by Make",
    byMakeSubtitle: "Select your vehicle make to browse compatible parts.",
    allMakes: "All Makes",
    makeSlide: "Vehicle makes slide",
    viewModels: "View models",
    viewParts: "View parts",
    faq: "Frequently Asked Questions",
    howTitle: "How to order on Flex[[Drive]]",
    guest: "Guest",
    registered: "With an account",
    orderFlow: "How to order",
    noSteps: "No steps available yet.",
    register: "Create an account",
    step: "Step",
    articles: "Helpful Articles",
    articlesSubtitle: "Expert advice and guides on car parts, vehicle care, and choosing the right parts.",
    allArticles: "All Articles",
    articlesError: "Could not load articles.",
    articlesErrorHint: "Try again in a moment.",
    retry: "Try again",
    noArticles: "No articles yet.",
    blogSlides: "Article slides",
    blogSlide: "Article slide",
    minutes: "min",
    editorialTeam: "Editorial Team",
    new: "New",
    sale: "Sale",
    askPrice: "Price on request",
    outOfStock: "Out of stock",
    inStock: "In stock",
    brand: "Brand",
    save: "Save to wishlist",
    autoPart: "Auto part",
    details: "View details",
    footerNavigation: "Navigation",
    footerHelp: "Customer Service",
    footerContact: "Contact",
    footerLegal: "Footer legal links",
    cookies: "Cookie settings",
  },
  ru: {
    featured: "Популярные автозапчасти",
    allProducts: "Все автозапчасти",
    productsLoading: "Загрузка товаров…",
    productsError: "Не удалось загрузить популярные товары.",
    productSlide: "Слайд популярных товаров",
    categories: "Категории",
    allCategories: "Все категории",
    categoriesLoading: "Загрузка категорий…",
    categoriesError: "Не удалось загрузить категории.",
    noCategories: "Категории пока не добавлены.",
    categorySlide: "Слайд категорий",
    category: "категория",
    byMake: "Запчасти по маркам",
    byMakeSubtitle: "Выберите марку автомобиля, чтобы перейти к подходящим запчастям.",
    allMakes: "Все марки",
    makeSlide: "Слайд марок",
    viewModels: "Посмотреть модели",
    viewParts: "Посмотреть детали",
    faq: "Часто задаваемые вопросы",
    howTitle: "Как заказать на Flex[[Drive]]",
    guest: "Гость",
    registered: "С аккаунтом",
    orderFlow: "Оформление заказа",
    noSteps: "Шаги пока не добавлены.",
    register: "Зарегистрируйтесь",
    step: "Шаг",
    articles: "Полезные статьи",
    articlesSubtitle: "Советы экспертов об автозапчастях, уходе за автомобилем и выборе деталей.",
    allArticles: "Все статьи",
    articlesError: "Не удалось загрузить статьи.",
    articlesErrorHint: "Попробуйте ещё раз немного позже.",
    retry: "Повторить",
    noArticles: "Статей пока нет.",
    blogSlides: "Слайды статей",
    blogSlide: "Слайд статьи",
    minutes: "мин",
    editorialTeam: "Редакция",
    new: "Новинка",
    sale: "Скидка",
    askPrice: "Цена по запросу",
    outOfStock: "Нет в наличии",
    inStock: "В наличии",
    brand: "Бренд",
    save: "Добавить в избранное",
    autoPart: "Автозапчасть",
    details: "Подробнее",
    footerNavigation: "Навигация",
    footerHelp: "Покупателям",
    footerContact: "Контакты",
    footerLegal: "Правовая информация",
    cookies: "Настройки файлов cookie",
  },
};
