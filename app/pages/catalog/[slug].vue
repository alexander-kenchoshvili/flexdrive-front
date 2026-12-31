<script setup lang="ts">
import { enabledStorefrontLocales, presentError, uiText } from "~/utils/uiLocale";
import { commerceLocalePath } from "~/utils/commerceLocale";
import { catalogCopy } from "~/utils/catalogCopy";
import { catalogLocale, catalogLocalePath, catalogVinContext } from "~/utils/catalogLocale";
import {
  MagnifyingGlassPlusIcon,
  MinusIcon,
  PlusIcon,
  ShoppingCartIcon,
} from "@heroicons/vue/24/outline";
import { Swiper, SwiperSlide } from "swiper/vue";
import "swiper/css";
import { storeToRefs } from "pinia";
import AppBreadcrumbs from "~/components/common/AppBreadcrumbs.vue";
import BaseButton from "~/components/common/BaseButton.vue";
import BasePicture from "~/components/common/BasePicture.vue";
import ProductCompatibilityBadge from "~/components/catalog/ProductCompatibilityBadge.vue";
import ProductDetailSkeleton from "~/components/catalog/ProductDetailSkeleton.vue";
import FinancingNotice from "~/components/common/FinancingNotice.vue";
import ProductCodeCopy from "~/components/catalog/ProductCodeCopy.vue";
import ProductFitments from "~/components/catalog/ProductFitments.vue";
import ProductImageLightbox from "~/components/catalog/ProductImageLightbox.vue";
import WishlistToggleButton from "~/components/commerce/WishlistToggleButton.vue";
import ProductCard from "~/components/SmartComponents/ProductCatalog/parts/ProductCard.vue";
import { useSocialImage } from "~/composables/useSocialImage";
import { languageAlternateLinks, localizedCanonical } from "~/utils/seoIndexing";
import { useIndexingPolicy } from "~/composables/useIndexingPolicy";
import { useCatalogApi, usePreparedCatalogProduct } from "~/composables/catalog/useCatalogApi";
import { useProductGalleryPreload } from "~/composables/catalog/useProductGalleryPreload";
import { PRODUCT_ZOOM_IMAGE_WIDTH, useProductZoomPreload } from "~/composables/catalog/useProductZoomPreload";
import { normalizeApiErrorMessage } from "~/composables/commerce/errorUtils";
import { useCatalogPlaceholderMedia } from "~/composables/catalog/useCatalogPlaceholderMedia";
import { sanitizeText } from "~/composables/helpers";
import { useBuyNowStore } from "~/stores/useBuyNowStore";
import { createProductTrace } from "~/utils/productRequestDiagnostics";
import { publicPageError } from "~/utils/publicPageError";
import { productSchemaImage } from "~/utils/productSchemaImage";
import { buildCatalogCategoryPath } from "~/utils/routePaths";
import {
  buildBreadcrumbStructuredData,
  buildProductStructuredData,
  serializeStructuredData,
} from "~/utils/structuredData";
import type { ComponentPublicInstance } from "vue";
import type {
  CatalogProductCardData,
  CatalogProductDetail,
  CatalogProductImage,
} from "~/types/catalog";

type BreadcrumbItem = {
  label: string;
  to?: string;
};

definePageMeta({
  alias: ["/en/catalog/:slug", "/ru/catalog/:slug"],
  skipCmsLoader: true,
  key: (route) => route.fullPath,
});

const route = useRoute();
const locale = computed(() => catalogLocale(route.path));
const tUi = (value: string) => uiText(locale.value, value);
const localizedPath = (path: string) => catalogLocalePath(path, locale.value);
const copy = computed(() => catalogCopy[locale.value ?? "ka"]);
const previewAvailability = useState<{ path: string; locales: string[] } | null>("catalog-preview-availability", () => null);
const config = useRuntimeConfig();
const globalStore = useGlobalStore();
const siteSettingsStore = useSiteSettings();
const { settings } = storeToRefs(siteSettingsStore);
const cartStore = useCartStore();
const buyNowStore = useBuyNowStore();
const { getCatalogProduct } = useCatalogApi();
const { trackAddToCart, trackViewItem } = useEcommerceAnalytics();
const { galleryPlaceholderImages, cardPlaceholderImage } =
  useCatalogPlaceholderMedia();

const product = ref<CatalogProductDetail | null>(null);
const pending = ref(true);
const loadError = ref<unknown>(null);
const addToCartPending = ref(false);
const buyNowPending = ref(false);
const cartFeedback = ref<string | null>(null);
const cartFeedbackTone = ref<"success" | "error" | null>(null);
const buyNowFeedback = ref<string | null>(null);
const buyNowFeedbackTone = ref<"warning" | "error" | null>(null);
const selectedQuantity = ref(1);
const activeTab = ref<"description" | "specs">("specs");
const selectedImageIndex = ref(0);
const galleryMainTriggerRef = ref<HTMLButtonElement | null>(null);
const lightboxImageIndex = ref(0);
const isLightboxOpen = ref(false);
const thumbnailStripRef = ref<HTMLDivElement | null>(null);
const thumbnailButtonRefs = ref<HTMLButtonElement[]>([]);
const isDesktopZoomAvailable = ref(false);
const isProductZoomActive = ref(false);
const productZoomLensLeft = ref(0);
const productZoomLensTop = ref(0);

const PRODUCT_ZOOM_SCALE = 2.5;
const PRODUCT_ZOOM_LENS_SIZE = 100 / PRODUCT_ZOOM_SCALE;
const PRODUCT_ZOOM_MAX_OFFSET = 100 - PRODUCT_ZOOM_LENS_SIZE;
const PRODUCT_THUMBNAIL_HOVER_DELAY = 100;

let desktopZoomMediaQuery: MediaQueryList | null = null;
let thumbnailHoverTimer: ReturnType<typeof setTimeout> | null = null;

const slug = computed(() => String(route.params.slug || ""));
watch(slug, () => { activeTab.value = "specs"; });
const vinContext = computed(() => catalogVinContext(route.query));

const normalizeUrl = (value: string) => value.replace(/\/+$/, "");
const resolveStatusCode = (error: unknown): number | null => {
  const normalized = error as
    | { statusCode?: number; status?: number; response?: { status?: number } }
    | null
    | undefined;

  return (
    normalized?.statusCode ??
    normalized?.status ??
    normalized?.response?.status ??
    null
  );
};

let productRequestId: string | undefined;
const productTrace = createProductTrace(slug.value);
const loadProduct = async (trace = createProductTrace(slug.value)) => {
  pending.value = true;
  loadError.value = null;
  product.value = null;
  cartFeedback.value = null;
  cartFeedbackTone.value = null;
  buyNowFeedback.value = null;
  buyNowFeedbackTone.value = null;
  addToCartPending.value = false;
  buyNowPending.value = false;
  selectedQuantity.value = 1;

  globalStore.setCurrentMenu("catalog");

  let request;
  try {
    productRequestId = globalThis.crypto?.randomUUID?.();
    request = await getCatalogProduct(slug.value, vinContext.value, locale.value, productRequestId, trace);
  } catch (error) {
    loadError.value = error;
    pending.value = false;
    return;
  }

  if (request.error.value) {
    loadError.value = request.error.value;
    pending.value = false;
    return;
  }

  product.value = request.data.value ?? null;
  pending.value = false;
};

const preparedProduct = usePreparedCatalogProduct();
if (preparedProduct.value?.fullPath === route.fullPath) {
  product.value = preparedProduct.value.product;
  preparedProduct.value = null;
  pending.value = false;
  globalStore.setCurrentMenu("catalog");
} else {
  await loadProduct(productTrace);
}

if (!product.value && resolveStatusCode(loadError.value) === 404) {
  throw createError({
    statusCode: 404,
    statusMessage: "Not Found",
    message: "პროდუქტი ვერ მოიძებნა",
  });
}

if (!product.value && loadError.value) {
  throw createError({
    ...publicPageError(loadError.value, "პროდუქტის ჩატვირთვა დროებით ვერ მოხერხდა"),
    cause: productTrace.diagnostic(loadError.value, productRequestId),
  });
}

if (!product.value && !loadError.value) {
  throw createError({
    ...publicPageError(null, "პროდუქტის ჩატვირთვა დროებით ვერ მოხერხდა"),
    cause: productTrace.diagnostic(null, productRequestId),
  });
}

if (product.value) {
  previewAvailability.value = { path: route.path, locales: product.value.available_locales ?? [] };
}

const productTitle = computed(
  () => sanitizeText(product.value?.name) || copy.value.product,
);
const productCategory = computed(
  () => sanitizeText(product.value?.category?.name) || copy.value.catalog,
);
const productLead = computed(() =>
  sanitizeText(product.value?.short_description),
);
const productDescription = computed(() =>
  sanitizeText(product.value?.description),
);
const hasProductFitments = computed(() =>
  Boolean(product.value?.is_universal_fitment || product.value?.fitments?.length),
);
const visibleProductSpecs = computed(() => {
  const specs = product.value?.specs ?? [];
  return hasProductFitments.value
    ? specs.filter((spec) => spec.code
      ? spec.code !== "vehicle" && spec.code !== "generation"
      : !["მანქანა", "თაობა"].includes(sanitizeText(spec.key).toLowerCase()))
    : specs;
});
const productSku = computed(() =>
  sanitizeText(product.value?.sku),
);
const productManufacturerPartNumber = computed(() =>
  sanitizeText(product.value?.manufacturer_part_number),
);
const productBrand = computed(() => sanitizeText(product.value?.brand?.name));

const priceValue = computed(() => Number(product.value?.price || 0));
const priceAvailable = computed(() => product.value?.price_available !== false);
const oldPriceValue = computed(() =>
  product.value?.old_price ? Number(product.value.old_price) : null,
);
const hasDiscount = computed(
  () =>
    typeof oldPriceValue.value === "number" &&
    oldPriceValue.value > priceValue.value,
);
const maxSelectableQuantity = computed(() =>
  Math.max(1, Number(product.value?.stock_qty || 1)),
);
const quantityAlreadyInCart = computed(() => {
  if (!product.value) return 0;

  const productId = product.value.id;

  return (
    cartStore.items.find((item) => item.product_id === productId)?.quantity || 0
  );
});
const remainingAddableQuantity = computed(() =>
  Math.max(0, maxSelectableQuantity.value - quantityAlreadyInCart.value),
);
const hasRemainingStockForCart = computed(
  () =>
    Boolean(product.value?.in_stock) &&
    priceAvailable.value &&
    remainingAddableQuantity.value > 0,
);
const hasStockForBuyNow = computed(
  () => Boolean(product.value?.in_stock) && priceAvailable.value,
);
const canAddSelectedQuantityToCart = computed(
  () =>
    hasRemainingStockForCart.value &&
    selectedQuantity.value <= remainingAddableQuantity.value,
);
const canDecreaseQuantity = computed(
  () =>
    Boolean(product.value?.in_stock) &&
    priceAvailable.value &&
    selectedQuantity.value > 1,
);
const canIncreaseQuantity = computed(
  () =>
    Boolean(product.value?.in_stock) &&
    priceAvailable.value &&
    selectedQuantity.value < maxSelectableQuantity.value,
);
const isAtSelectableStockLimit = computed(
  () =>
    Boolean(product.value?.in_stock) &&
    priceAvailable.value &&
    selectedQuantity.value >= maxSelectableQuantity.value,
);
const productPurchaseLabel = computed(() => {
  if (!priceAvailable.value) return copy.value.askPrice;
  if (!product.value?.in_stock) return copy.value.unavailable;
  return "";
});
const discountPercent = computed(() => {
  if (!hasDiscount.value || !oldPriceValue.value) return null;
  return Math.round(
    ((oldPriceValue.value - priceValue.value) / oldPriceValue.value) * 100,
  );
});
const showCartNextStep = computed(
  () => cartFeedbackTone.value === "success" && cartStore.itemCount > 0,
);
const formattedCartTotal = computed(() => {
  const amount = Number(cartStore.total || 0);
  return Number.isNaN(amount) ? "0.00" : amount.toFixed(2);
});
const cartSummaryLabel = computed(() =>
  tUi("კალათაშია {count} ცალი • ჯამი {total} GEL")
    .replace("{count}", String(cartStore.itemCount))
    .replace("{total}", formattedCartTotal.value),
);
const productAnalyticsItem = computed(() => {
  if (!product.value) {
    return null;
  }

  return {
    id: product.value.id,
    slug: product.value.slug,
    name: productTitle.value,
    sku: product.value.sku,
    manufacturerPartNumber: productManufacturerPartNumber.value,
    category: productCategory.value,
    brand: productBrand.value,
    price: priceValue.value,
  };
});

const galleryImages = computed<CatalogProductImage[]>(() => {
  const realImages = (product.value?.images || []).filter((image) =>
    Boolean(image.image?.desktop || image.image?.tablet || image.image?.mobile),
  );

  if (realImages.length) {
    return realImages.map((image, index) => ({
      ...image,
      alt_text: locale.value && /[ა-ჰ]/u.test(image.alt_text ?? "")
        ? `${productTitle.value} — ${tUi("სურათი")} ${index + 1}`
        : image.alt_text,
    }));
  }

  return galleryPlaceholderImages.map((image, index) => ({
    ...image,
    alt_text: `${productTitle.value} ${index + 1}`,
  }));
});

useProductGalleryPreload(galleryImages, galleryMainTriggerRef);

const setThumbnailButtonRef = (
  element: Element | ComponentPublicInstance | null,
  index: number,
) => {
  if (!(element instanceof HTMLButtonElement)) {
    return;
  }

  thumbnailButtonRefs.value[index] = element;
};

const scrollThumbnailIntoView = async (
  index = selectedImageIndex.value,
  behavior: ScrollBehavior = "smooth",
) => {
  if (!import.meta.client) return;

  await nextTick();

  const strip = thumbnailStripRef.value;
  const target = thumbnailButtonRefs.value[index];

  if (!strip || !target) return;

  const targetLeft =
    target.offsetLeft - (strip.clientWidth - target.clientWidth) / 2;
  const maxLeft = Math.max(0, strip.scrollWidth - strip.clientWidth);
  const nextLeft = Math.min(Math.max(targetLeft, 0), maxLeft);

  strip.scrollTo({
    left: nextLeft,
    behavior,
  });
};

const clearThumbnailHoverTimer = () => {
  if (thumbnailHoverTimer === null) return;

  clearTimeout(thumbnailHoverTimer);
  thumbnailHoverTimer = null;
};

const selectThumbnailImage = (index: number) => {
  isProductZoomActive.value = false;
  selectedImageIndex.value = index;
};

const handleThumbnailSelect = (index: number) => {
  clearThumbnailHoverTimer();
  selectThumbnailImage(index);
};

const handleThumbnailHoverStart = (event: PointerEvent, index: number) => {
  if (
    !isDesktopZoomAvailable.value ||
    event.pointerType !== "mouse" ||
    index === selectedImageIndex.value
  ) {
    return;
  }

  clearThumbnailHoverTimer();
  thumbnailHoverTimer = setTimeout(() => {
    selectThumbnailImage(index);
    thumbnailHoverTimer = null;
  }, PRODUCT_THUMBNAIL_HOVER_DELAY);
};

const handleThumbnailHoverEnd = () => {
  clearThumbnailHoverTimer();
};

watch(
  galleryImages,
  () => {
    clearThumbnailHoverTimer();
    thumbnailButtonRefs.value = [];
    selectedImageIndex.value = 0;
    lightboxImageIndex.value = 0;
    isLightboxOpen.value = false;
    isProductZoomActive.value = false;
  },
  { immediate: true },
);

watch(
  maxSelectableQuantity,
  (nextMaxQuantity) => {
    if (nextMaxQuantity <= 0) {
      selectedQuantity.value = 1;
      return;
    }

    if (selectedQuantity.value > nextMaxQuantity) {
      selectedQuantity.value = nextMaxQuantity;
    }
  },
  { immediate: true },
);

const activeImage = computed(
  () => galleryImages.value[selectedImageIndex.value] || null,
);

const { isProductZoomReady } = useProductZoomPreload(
  activeImage, galleryMainTriggerRef, isDesktopZoomAvailable,
);

const productZoomLensStyle = computed(() => ({
  width: `${PRODUCT_ZOOM_LENS_SIZE}%`,
  height: `${PRODUCT_ZOOM_LENS_SIZE}%`,
  transform: `translate3d(${
    (productZoomLensLeft.value / PRODUCT_ZOOM_LENS_SIZE) * 100
  }%, ${
    (productZoomLensTop.value / PRODUCT_ZOOM_LENS_SIZE) * 100
  }%, 0)`,
}));

const productZoomImageStyle = computed(() => ({
  width: `${PRODUCT_ZOOM_SCALE * 100}%`,
  height: `${PRODUCT_ZOOM_SCALE * 100}%`,
  transform: `translate3d(-${productZoomLensLeft.value}%, -${productZoomLensTop.value}%, 0)`,
}));

const clampZoomOffset = (value: number) =>
  Math.min(Math.max(value, 0), PRODUCT_ZOOM_MAX_OFFSET);

const updateProductZoomPosition = (event: PointerEvent) => {
  const target = event.currentTarget;

  if (!(target instanceof HTMLElement)) return;

  const bounds = target.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  const pointerX = ((event.clientX - bounds.left) / bounds.width) * 100;
  const pointerY = ((event.clientY - bounds.top) / bounds.height) * 100;
  const lensCenterOffset = PRODUCT_ZOOM_LENS_SIZE / 2;

  productZoomLensLeft.value = clampZoomOffset(
    pointerX - lensCenterOffset,
  );
  productZoomLensTop.value = clampZoomOffset(pointerY - lensCenterOffset);
};

const handleProductZoomEnter = (event: PointerEvent) => {
  if (
    !isDesktopZoomAvailable.value ||
    event.pointerType !== "mouse" ||
    !activeImage.value
  ) {
    return;
  }

  updateProductZoomPosition(event);
  isProductZoomActive.value = true;
};

const handleProductZoomMove = (event: PointerEvent) => {
  if (!isProductZoomActive.value || event.pointerType !== "mouse") return;
  updateProductZoomPosition(event);
};

const closeProductZoom = () => {
  isProductZoomActive.value = false;
};

const syncDesktopZoomAvailability = (event?: MediaQueryListEvent) => {
  isDesktopZoomAvailable.value =
    event?.matches ?? desktopZoomMediaQuery?.matches ?? false;

  if (!isDesktopZoomAvailable.value) {
    closeProductZoom();
  }
};

const openLightbox = (index = selectedImageIndex.value) => {
  if (!galleryImages.value.length) return;

  clearThumbnailHoverTimer();
  closeProductZoom();
  lightboxImageIndex.value = index;
  isLightboxOpen.value = true;
};

const closeLightbox = () => {
  isLightboxOpen.value = false;
  selectThumbnailImage(lightboxImageIndex.value);
};

onMounted(() => {
  desktopZoomMediaQuery = window.matchMedia(
    "(min-width: 1100px) and (hover: hover) and (pointer: fine)",
  );
  syncDesktopZoomAvailability();
  desktopZoomMediaQuery.addEventListener(
    "change",
    syncDesktopZoomAvailability,
  );
});

onBeforeUnmount(() => {
  clearThumbnailHoverTimer();
  desktopZoomMediaQuery?.removeEventListener(
    "change",
    syncDesktopZoomAvailability,
  );
  desktopZoomMediaQuery = null;
});

watch(
  selectedImageIndex,
  (nextIndex, previousIndex) => {
    void scrollThumbnailIntoView(
      nextIndex,
      previousIndex == null ? "auto" : "smooth",
    );
  },
  { flush: "post" },
);

const trackedViewItemId = ref<number | string | null>(null);

if (import.meta.client) {
  watch(
    productAnalyticsItem,
    (nextAnalyticsItem) => {
      if (
        !nextAnalyticsItem?.id ||
        trackedViewItemId.value === nextAnalyticsItem.id
      ) {
        return;
      }

      trackViewItem(nextAnalyticsItem);
      trackedViewItemId.value = nextAnalyticsItem.id;
    },
    { immediate: true },
  );
}

const breadcrumbItems = computed<BreadcrumbItem[]>(() => {
  const items: BreadcrumbItem[] = [
    { label: copy.value.home, to: locale.value ? `/${locale.value}` : "/" },
    { label: copy.value.catalog, to: localizedPath("/catalog") },
  ];

  for (const ancestor of product.value?.category?.ancestors || []) {
    items.push({ label: ancestor.name, to: localizedPath(buildCatalogCategoryPath(ancestor.slug)) });
  }
  if (product.value?.category?.id) {
    items.push({
      label: productCategory.value,
      to: localizedPath(buildCatalogCategoryPath(product.value.category.slug)),
    });
  }

  items.push({ label: productTitle.value });
  return items;
});

const relatedProducts = computed<CatalogProductCardData[]>(() =>
  (product.value?.related_products || []).filter((item) => item.in_stock).map((item) => ({
    id: item.id,
    slug: item.slug,
    name: item.name,
    sku: item.sku,
    manufacturerPartNumber: item.manufacturer_part_number,
    subtitle: item.short_description,
    card: item.card,
    category: item.category?.name,
    brand: item.brand?.name,
    price: Number(item.price),
    priceAvailable: item.price_available,
    purchasable: item.purchasable,
    oldPrice: item.old_price ? Number(item.old_price) : null,
    image: item.primary_image,
    isNew: item.is_new,
    inStock: item.in_stock,
    onSale: item.on_sale,
    compatibility: item.compatibility,
  })),
);

const primarySeoImage = computed(() => productSchemaImage(product.value));
const localizedProductSeo = computed(() => {
  const ranges = new Set(
    (product.value?.fitments ?? []).map(({ make, model, year_from, year_to }) => {
      const years = year_from === year_to ? String(year_from) : `${year_from}–${year_to}`;
      return `${make.name} ${model.name} ${years}`;
    }),
  );
  const vehicle = product.value?.is_universal_fitment ? "" : [...ranges].join(" / ");
  const oem = productManufacturerPartNumber.value;
  const firstCode = oem.split(/[,;|\r\n]/)[0]?.trim();
  const title = [
    vehicle,
    productTitle.value,
    productBrand.value,
    firstCode ? `OEM: ${firstCode}` : "",
  ].filter(Boolean).join(" — ");
  const lead = productLead.value || productDescription.value || title;
  const description = oem && !lead.includes(oem)
    ? `${lead.replace(/\.$/, "")}. OEM: ${oem}.`
    : lead;
  return { title, description };
});
const productSeoTitle = computed(() =>
  (locale.value ? localizedProductSeo.value.title : sanitizeText(product.value?.seo?.title)) || productTitle.value,
);
const productSeoDescription = computed(() =>
  (locale.value ? localizedProductSeo.value.description : sanitizeText(product.value?.seo?.description)) ||
  productLead.value ||
  productDescription.value ||
  undefined,
);
const siteUrl = computed(() =>
  normalizeUrl(String(config.public.siteUrl || "https://localhost:3000")),
);
const productCanonicalPath = computed(
  () => product.value?.seo?.canonical || `/catalog/${slug.value}`,
);
const productCanonicalUrl = computed(() =>
  localizedCanonical(siteUrl.value, productCanonicalPath.value, locale.value),
);
const productSeoImage = useSocialImage(primarySeoImage, productSeoTitle);
const { robots: productRobots } = useIndexingPolicy({
  pageNoindex: computed(() => Boolean(product.value?.seo?.noindex)),
});
const siteName = computed(
  () => settings.value?.site_name || String(config.public.siteName || "FlexDrive"),
);
const breadcrumbSchema = computed(() =>
  buildBreadcrumbStructuredData({
    items: breadcrumbItems.value,
    siteUrl: siteUrl.value,
    currentPath: productCanonicalPath.value,
  }),
);
const productSchema = computed(() => {
  if (!product.value) {
    return null;
  }

  return buildProductStructuredData({
    siteUrl: siteUrl.value,
    url: productCanonicalPath.value,
    name: locale.value ? productTitle.value : productSeoTitle.value,
    description: productSeoDescription.value,
    image: productSchemaImage(product.value),
    sku: productSku.value || undefined,
    manufacturerPartNumber: productManufacturerPartNumber.value || undefined,
    price: priceAvailable.value ? priceValue.value : null,
    currency: "GEL",
    inStock: Boolean(product.value.in_stock),
    brandName: productBrand.value || undefined,
    sellerName: siteName.value,
  });
});

useHead(() => ({
  htmlAttrs: { lang: locale.value ?? "ka" },
  link: [
    { rel: "canonical", href: productCanonicalUrl.value },
    ...(productRobots.value === "index, follow" ? languageAlternateLinks(
      siteUrl.value, productCanonicalUrl.value, product.value?.available_locales ?? [],
      enabledStorefrontLocales(config.public.storefrontLocales, import.meta.dev),
    ) : []),
  ],
  script: [
    ...(breadcrumbSchema.value
      ? [
          {
            key: "product-breadcrumb-schema",
            type: "application/ld+json",
            textContent: serializeStructuredData(breadcrumbSchema.value),
          },
        ]
      : []),
    ...(productSchema.value
      ? [
          {
            key: "product-schema",
            type: "application/ld+json",
            textContent: serializeStructuredData(productSchema.value),
          },
        ]
      : []),
  ],
}));

useSeoMeta({
  title: () => productSeoTitle.value,
  description: () => productSeoDescription.value,
  robots: () => productRobots.value,
  ogUrl: () => productCanonicalUrl.value,
  ogTitle: () => productSeoTitle.value,
  ogDescription: () => productSeoDescription.value,
  twitterTitle: () => productSeoTitle.value,
  twitterDescription: () => productSeoDescription.value,
});

const retryLoad = async () => {
  await loadProduct();
};

const setSelectedQuantity = (nextQuantity: number) => {
  const maxQuantityForSelection =
    maxSelectableQuantity.value > 0 ? maxSelectableQuantity.value : 1;

  selectedQuantity.value = Math.min(
    maxQuantityForSelection,
    Math.max(1, Math.floor(nextQuantity) || 1),
  );
  cartFeedback.value = null;
  cartFeedbackTone.value = null;
  buyNowFeedback.value = null;
  buyNowFeedbackTone.value = null;
};

const incrementQuantity = () => {
  if (!canIncreaseQuantity.value) return;
  setSelectedQuantity(selectedQuantity.value + 1);
};

const decrementQuantity = () => {
  if (!canDecreaseQuantity.value) return;
  setSelectedQuantity(selectedQuantity.value - 1);
};

const handleAddToCart = async () => {
  if (!product.value || !product.value.in_stock || !priceAvailable.value) return;

  if (remainingAddableQuantity.value <= 0) {
    cartFeedback.value =
      copy.value.maxInCart;
    cartFeedbackTone.value = "error";
    return;
  }

  if (selectedQuantity.value > remainingAddableQuantity.value) {
    cartFeedback.value = tUi("კალათაში დამატებით შეგიძლია მაქსიმუმ {count} ცალი.").replace("{count}", String(remainingAddableQuantity.value));
    cartFeedbackTone.value = "error";
    return;
  }

  addToCartPending.value = true;
  cartFeedback.value = null;
  cartFeedbackTone.value = null;

  try {
    await cartStore.addItem(product.value.id, selectedQuantity.value);
    if (productAnalyticsItem.value) {
      trackAddToCart(productAnalyticsItem.value, selectedQuantity.value);
    }
    cartFeedback.value = tUi("{count} ცალი წარმატებით დაემატა კალათაში.").replace("{count}", String(selectedQuantity.value));
    cartFeedbackTone.value = "success";
  } catch {
    await Promise.allSettled([cartStore.refreshCart(), loadProduct()]);
    cartFeedback.value =
      cartStore.error ? presentError(locale.value, cartStore.error) : copy.value.addError;
    cartFeedbackTone.value = "error";
  } finally {
    addToCartPending.value = false;
  }
};

const handleBuyNow = async () => {
  if (!product.value || !hasStockForBuyNow.value) return;

  buyNowPending.value = true;
  buyNowFeedback.value = null;
  buyNowFeedbackTone.value = null;

  try {
    await buyNowStore.start(product.value.id, selectedQuantity.value, {
      returnToProduct: route.fullPath,
    });
    await navigateTo(
      { path: commerceLocalePath("/buy-now/checkout", locale.value), query: { return_to: route.fullPath } },
    );
  } catch (error) {
    const message = normalizeApiErrorMessage(error, "");
    buyNowFeedback.value = message ? presentError(locale.value, message) : copy.value.quickBuyError;
    buyNowFeedbackTone.value = "error";
  } finally {
    buyNowPending.value = false;
  }
};
</script>

<template>
  <section class="pt-0 pb-12 min-[769px]:pt-4">
    <div class="container-fluid">
      <ProductDetailSkeleton v-if="pending" />

      <div
        v-else-if="loadError || !product"
        class="rounded-[24px] border border-error/30 bg-surface p-6 text-sm text-text-secondary shadow-[0_24px_60px_-38px_var(--shadow-color)]"
      >
        <p class="text-base font-semibold text-text-primary">
          {{ copy.productError }}
        </p>
        <p class="mt-2">{{ copy.productErrorHint }}</p>
        <div class="mt-4 flex flex-col gap-3 sm:flex-row">
          <BaseButton type="button" variant="primary" @click="retryLoad">
            {{ copy.retryLoading }}
          </BaseButton>
          <BaseButton as="nuxt-link" :to="localizedPath('/catalog')" variant="secondary">
            {{ copy.backCatalog }}
          </BaseButton>
        </div>
      </div>

      <div v-else class="space-y-10">
        <AppBreadcrumbs :items="breadcrumbItems" />

        <div
          class="grid !mt-2 gap-4 sm:!mt-4 sm:gap-8 min-[1100px]:grid-cols-2 min-[1100px]:gap-10"
        >
          <div
            class="relative min-w-0 min-[1100px]:z-20 min-[1100px]:sticky min-[1100px]:top-36 min-[1100px]:self-start"
          >
            <div
              class="min-w-0 overflow-hidden rounded-[24px] border border-border-default bg-surface shadow-[0_24px_60px_-38px_var(--shadow-color)]"
            >
              <div
                class="relative h-[260px] w-full overflow-hidden bg-white sm:h-[300px] md:h-[340px] min-[1024px]:h-[420px] min-[1100px]:aspect-square min-[1100px]:h-auto"
              >
                <button
                  v-if="activeImage"
                  ref="galleryMainTriggerRef"
                  type="button"
                  class="product-gallery-main-trigger group relative block h-full w-full cursor-zoom-in overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-inset"
                  :aria-label="copy.zoomImage"
                  @click="openLightbox()"
                  @pointerenter="handleProductZoomEnter"
                  @pointermove="handleProductZoomMove"
                  @pointerleave="closeProductZoom"
                  @pointercancel="closeProductZoom"
                >
                  <BasePicture
                    product-image
                    :data="activeImage.image"
                    :alt="activeImage.alt_text || productTitle"
                    preset="detail"
                    fit="contain"
                    :fetchpriority="selectedImageIndex === 0 ? 'high' : 'auto'"
                    :preload-mobile="selectedImageIndex === 0"
                    class="h-full w-full"
                  />

                  <span
                    v-if="isProductZoomActive"
                    class="product-gallery-zoom-lens pointer-events-none absolute left-0 top-0 z-10 hidden min-[1100px]:block"
                    :style="productZoomLensStyle"
                    aria-hidden="true"
                  />

                  <span
                    :class="[
                      'absolute bottom-4 right-4 inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/20 bg-slate-950/85 px-3 text-xs font-bold text-white shadow-[0_14px_32px_-24px_rgba(2,6,23,0.8)] backdrop-blur-sm transition-opacity duration-150 group-hover:border-accent-primary group-hover:bg-slate-950',
                      isProductZoomActive
                        ? 'opacity-0'
                        : 'opacity-100',
                    ]"
                  >
                    <MagnifyingGlassPlusIcon
                      class="h-4 w-4"
                      aria-hidden="true"
                    />
                    <span class="hidden sm:inline">{{ copy.zoom }}</span>
                  </span>
                </button>

                <div
                  v-else
                  class="flex h-full w-full items-center justify-center px-8 text-center text-2xl font-bold text-text-invert"
                >
                  {{ productTitle }}
                </div>

                <span
                  v-if="product.is_new"
                  class="absolute left-4 top-4 rounded-md bg-accent-primary px-3 py-1 text-xs font-bold text-text-invert"
                >
                  New
                </span>

                <span
                  v-else-if="hasDiscount"
                  class="absolute left-4 top-4 rounded-md bg-error px-3 py-1 text-xs font-bold text-text-invert"
                >
                  Sale
                </span>
              </div>

              <div
                v-if="galleryImages.length > 1"
                ref="thumbnailStripRef"
                class="product-gallery-thumbnail-strip flex w-full min-w-0 gap-1 overflow-x-auto overflow-y-hidden border-t border-border-default p-2 scroll-smooth snap-x snap-mandatory min-[769px]:gap-3 min-[769px]:p-4"
              >
                <button
                  v-for="(image, index) in galleryImages"
                  :key="image.id || `${image.alt_text}-${index}`"
                  type="button"
                  :ref="(element) => setThumbnailButtonRef(element, index)"
                  :class="[
                    'w-[72px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-[16px] border bg-white transition-colors duration-200 sm:w-20',
                    index === selectedImageIndex
                      ? 'border-accent-primary'
                      : 'border-border-default hover:border-accent-primary/50',
                  ]"
                  :aria-pressed="index === selectedImageIndex"
                  @click="handleThumbnailSelect(index)"
                  @pointerenter="handleThumbnailHoverStart($event, index)"
                  @pointerleave="handleThumbnailHoverEnd"
                  @pointercancel="handleThumbnailHoverEnd"
                >
                  <div class="aspect-square">
                    <BasePicture
                      product-image
                      :data="image.image"
                      :alt="image.alt_text || `${productTitle} ${index + 1}`"
                      preset="thumb"
                      class="h-full w-full"
                      fit="contain"
                      lazy
                    />
                  </div>
                </button>
              </div>
            </div>

            <div
              v-if="
                isDesktopZoomAvailable &&
                isProductZoomActive &&
                activeImage
              "
              class="product-gallery-zoom-pane pointer-events-none absolute left-[calc(100%+2.5rem)] top-0 hidden aspect-square w-full overflow-hidden bg-white min-[1100px]:block"
              aria-hidden="true"
            >
              <div
                class="product-gallery-zoom-image absolute left-0 top-0"
                :style="productZoomImageStyle"
              >
                <BasePicture
                  product-image
                  :data="activeImage.image"
                  alt=""
                  preset="detail"
                  :widths="isProductZoomReady ? { desktop: PRODUCT_ZOOM_IMAGE_WIDTH } : {}"
                  fit="contain"
                  class="h-full w-full"
                />
              </div>
            </div>
          </div>

          <div class="space-y-6">
            <div
              class="rounded-[24px] border border-border-default bg-surface p-2 shadow-[0_24px_60px_-38px_var(--shadow-color)] min-[769px]:p-7"
            >
              <h1
                class="upper mt-1 text-lg font-extrabold leading-6 text-text-primary min-[769px]:mt-3 min-[769px]:text-[38px] min-[769px]:leading-tight"
              >
                {{ productTitle }}
              </h1>

              <p
                v-if="productLead"
                class="mt-1 text-xs leading-4 text-text-secondary min-[769px]:mt-4 min-[769px]:text-base min-[769px]:leading-7"
              >
                {{ productLead }}
              </p>

              <ProductCompatibilityBadge
                v-if="vinContext && product.compatibility?.variant"
                class="mt-3"
                :compatibility="product.compatibility"
              />

              <div class="mt-3 flex flex-wrap items-center gap-[0.25rem] min-[769px]:mt-5">
                <span
                  :class="[
                    'inline-flex rounded-full border px-3 py-1 text-xs font-semibold',
                    !priceAvailable
                      ? 'border-warning/30 bg-warning/10 text-warning'
                      : product.in_stock
                      ? 'border-success/30 bg-success/10 text-success'
                      : 'border-warning/30 bg-warning/10 text-warning',
                  ]"
                >
                  {{
                    !priceAvailable
                      ? copy.askPrice
                      : product.in_stock
                        ? copy.inStock
                        : copy.unavailable
                  }}
                </span>

                <span
                  v-if="productSku"
                  class="inline-flex min-w-0 max-w-full items-center rounded-full border border-border-default bg-surface-2 px-3 py-1 text-xs font-medium text-text-secondary"
                >
                  <span class="min-w-0 [overflow-wrap:anywhere]">SKU: {{ productSku }}</span>
                  <ProductCodeCopy :key="productSku" kind="SKU" :code="productSku" :locale="locale" />
                </span>

                <WishlistToggleButton
                  :product-id="product.id"
                  :analytics-item="productAnalyticsItem"
                  :label="copy.save"
                />
              </div>

              <div
                class="mt-3 rounded-[8px] border border-border-default bg-surface-2 p-2 md:rounded-[20px] md:p-5 min-[769px]:mt-6"
              >
                <div class="flex flex-wrap items-center gap-2 md:gap-3">
                  <span
                    class="text-[24px] font-extrabold leading-none text-accent-primary md:text-[34px]"
                  >
                    {{ priceValue.toFixed(2) }} GEL
                  </span>

                  <span
                    v-if="hasDiscount && typeof oldPriceValue === 'number'"
                    class="text-base text-text-muted line-through"
                  >
                    {{ oldPriceValue.toFixed(2) }} GEL
                  </span>

                  <span
                    v-if="discountPercent"
                    class="inline-flex rounded-md bg-success/10 text-xs font-bold text-success"
                  >
                    -{{ discountPercent }}%
                  </span>
                </div>

                <FinancingNotice :locale="locale" v-if="priceAvailable" />

                <p v-if="priceAvailable" class="mt-3 text-sm text-text-secondary">
                  {{ copy.contactUs }}
                </p>
                <p v-else class="mt-3 text-sm text-warning">
                  {{ tUi("ფასი მომწოდებელთან დასაზუსტებელია. პროდუქტი ჩანს კატალოგში, მაგრამ შეძენა დროებით გამორთულია.") }}
                </p>
              </div>

              <div
                v-if="showCartNextStep"
                class="mt-6 rounded-[18px] border border-accent-primary/20 bg-accent-primary/5 p-4"
              >
                <div class="flex items-start gap-3">
                  <span
                    class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-accent-primary/25 bg-accent-primary/10 text-accent-primary"
                  >
                    <ShoppingCartIcon class="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-bold text-text-primary">
                      {{ copy.nextStep }}
                    </p>
                    <p class="mt-1 text-sm leading-6 text-text-secondary">
                      {{ cartSummaryLabel }}
                    </p>

                    <div class="mt-3">
                      <BaseButton
                        as="nuxt-link"
                        :to="commerceLocalePath('/cart', locale)"
                        variant="primary"
                        class="px-5 py-3 text-sm upper"
                        full-width
                      >
                        {{ copy.continueCheckout }}
                      </BaseButton>
                    </div>
                  </div>
                </div>
              </div>

              <div class="mt-6 flex flex-col gap-2">
                <p
                  class="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted"
                >
                  {{ copy.quantity }}
                </p>

                <div
                  class="inline-flex w-fit items-center rounded-full border border-border-default bg-surface-2 p-1"
                >
                  <button
                    type="button"
                    :aria-label="copy.decrease"
                    :disabled="!canDecreaseQuantity"
                    class="inline-flex h-11 w-11 items-center justify-center rounded-full text-text-primary transition-colors duration-200 hover:bg-surface hover:text-accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                    @click="decrementQuantity"
                  >
                    <MinusIcon class="h-5 w-5" aria-hidden="true" />
                  </button>

                  <span
                    class="inline-flex min-w-[52px] items-center justify-center px-3 text-lg font-bold text-text-primary"
                  >
                    {{ selectedQuantity }}
                  </span>

                  <button
                    type="button"
                    :aria-label="copy.increase"
                    :disabled="!canIncreaseQuantity"
                    class="inline-flex h-11 w-11 items-center justify-center rounded-full text-text-primary transition-colors duration-200 hover:bg-surface hover:text-accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                    @click="incrementQuantity"
                  >
                    <PlusIcon class="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                <p
                  v-if="isAtSelectableStockLimit && remainingAddableQuantity > 0"
                  class="w-fit rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs font-semibold text-warning"
                  role="status"
                >
                  {{ tUi("ხელმისაწვდომია მაქსიმუმ {count} ერთეული").replace("{count}", String(maxSelectableQuantity)) }}
                </p>

                <p
                  v-else-if="priceAvailable && remainingAddableQuantity < 1"
                  class="text-sm text-warning"
                >
                  {{ copy.allInCart }}
                </p>

                <p
                  v-else-if="priceAvailable && quantityAlreadyInCart > 0"
                  class="text-sm text-text-secondary"
                >
                  {{ tUi("კალათაში უკვე გაქვს {count} ცალი. დამატებით შეგიძლია მაქსიმუმ {remaining} ცალი.").replace("{count}", String(quantityAlreadyInCart)).replace("{remaining}", String(remainingAddableQuantity)) }}
                </p>

                <p v-if="!priceAvailable" class="text-sm text-warning">
                  {{ copy.priceUnconfirmed }}
                </p>
                <p v-else-if="!product.in_stock" class="text-sm text-warning">
                  {{ copy.outOfStockNow }}
                </p>
              </div>

              <div class="mt-3 space-y-3 min-[769px]:mt-6">
                <BaseButton
                  type="button"
                  variant="primary"
                  class="px-6 py-3.5 text-sm upper max-[768px]:py-2"
                  :loading="buyNowPending"
                  :disabled="!hasStockForBuyNow"
                  full-width
                  @click="handleBuyNow"
                >
                  {{ productPurchaseLabel || copy.buyNow }}
                </BaseButton>

                <BaseButton
                  v-if="product.in_stock && priceAvailable"
                  type="button"
                  variant="secondary"
                  class="px-6 py-3.5 text-sm upper max-[768px]:py-2"
                  :loading="addToCartPending"
                  :disabled="!canAddSelectedQuantityToCart"
                  full-width
                  @click="handleAddToCart"
                >
                  {{ copy.addToCart }}
                </BaseButton>
              </div>

              <p
                v-if="buyNowFeedback"
                :class="[
                  'mt-4 rounded-[16px] border px-4 py-3 text-sm',
                  buyNowFeedbackTone === 'warning'
                    ? 'border-warning/25 bg-warning/10 text-text-secondary'
                    : 'border-error/25 bg-error/10 text-error',
                ]"
              >
                {{ buyNowFeedback }}
              </p>

              <p
                v-if="cartFeedback"
                :class="[
                  'mt-3 rounded-[16px] border px-4 py-3 text-sm',
                  cartFeedbackTone === 'success'
                    ? 'border-success/25 bg-success/10 text-success'
                    : 'border-error/25 bg-error/10 text-error',
                ]"
              >
                {{ cartFeedback }}
              </p>

              <div
                v-if="false && showCartNextStep"
                class="mt-4 rounded-[18px] border border-accent-primary/20 bg-accent-primary/5 p-4"
              >
                <div class="flex items-start gap-3">
                  <span
                    class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-accent-primary/25 bg-accent-primary/10 text-accent-primary"
                  >
                    <ShoppingCartIcon class="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-bold text-text-primary">
                      {{ copy.nextStep }}
                    </p>
                    <p class="mt-1 text-sm leading-6 text-text-secondary">
                      {{ cartSummaryLabel }}
                    </p>

                    <div class="mt-3">
                      <BaseButton
                        as="nuxt-link"
                        :to="commerceLocalePath('/cart', locale)"
                        variant="primary"
                        class="px-5 py-3 text-sm upper"
                        full-width
                      >
                        {{ copy.continueCheckout }}
                      </BaseButton>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div
              class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
            >
              <div
                class="flex flex-wrap gap-2 border-b border-border-default pb-4"
              >
                <button
                  type="button"
                  :class="[
                    'rounded-full border px-2.5 py-2 text-sm font-semibold transition-colors duration-200 sm:px-4',
                    activeTab === 'specs'
                      ? 'border-accent-primary bg-accent-primary text-text-invert'
                      : 'border-border-default bg-surface text-text-secondary hover:border-accent-primary hover:text-accent-primary',
                  ]"
                  @click="activeTab = 'specs'"
                >
                  {{ copy.specifications }}
                </button>

                <button
                  type="button"
                  :class="[
                    'rounded-full border px-2.5 py-2 text-sm font-semibold transition-colors duration-200 sm:px-4',
                    activeTab === 'description'
                      ? 'border-accent-primary bg-accent-primary text-text-invert'
                      : 'border-border-default bg-surface text-text-secondary hover:border-accent-primary hover:text-accent-primary',
                  ]"
                  @click="activeTab = 'description'"
                >
                  {{ copy.description }}
                </button>
              </div>

              <div v-if="activeTab === 'description'" class="pt-5">
                <p
                  v-if="productDescription"
                  class="whitespace-pre-line text-sm leading-7 text-text-secondary md:text-base"
                >
                  {{ productDescription }}
                </p>

                <p v-else class="text-sm leading-7 text-text-secondary">
                  {{ copy.noDescription }}
                </p>
              </div>

              <div v-else class="space-y-4 pt-5">
                <div
                  v-if="visibleProductSpecs.length"
                  class="overflow-hidden rounded-[18px] border border-border-default"
                >
                  <div
                    v-for="spec in visibleProductSpecs"
                    :key="`${spec.key}-${spec.sort_order}`"
                    class="grid min-w-0 grid-cols-[minmax(0,112px)_minmax(0,1fr)] gap-3 border-b border-border-default px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,140px)_minmax(0,1fr)] sm:gap-4"
                  >
                    <span class="text-sm font-medium text-text-muted [overflow-wrap:anywhere]">
                      {{ spec.key }}
                    </span>
                    <span class="flex min-w-0 items-center text-sm font-semibold text-text-primary">
                      <span class="min-w-0 [overflow-wrap:anywhere]">{{ spec.value }}</span>
                      <ProductCodeCopy
                        v-if="spec.key.trim().toUpperCase() === 'OEM' && spec.value.trim()"
                        :key="spec.value"
                        kind="OEM"
                        :code="spec.value"
                        :locale="locale"
                      />
                    </span>
                  </div>
                </div>

                <ProductFitments
              :locale="locale"
                  :fitments="product.fitments"
                  :universal="product.is_universal_fitment"
                />

                <p v-if="!visibleProductSpecs.length && !hasProductFitments" class="text-sm leading-7 text-text-secondary">
                  {{ copy.noSpecifications }}
                </p>
              </div>
            </div>

            <div
              class="grid gap-3 rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:grid-cols-2"
            >
              <NuxtLink
                to="/delivery"
                class="rounded-[18px] border border-border-default bg-surface-2 px-4 py-4 transition-colors duration-200 hover:border-accent-primary hover:bg-surface"
              >
                <p class="text-sm font-bold text-text-primary">{{ copy.delivery }}</p>
                <p class="mt-1 text-xs leading-6 text-text-secondary">
                  {{ copy.deliveryTerms }}
                </p>
              </NuxtLink>

              <NuxtLink
                to="/returns"
                class="rounded-[18px] border border-border-default bg-surface-2 px-4 py-4 transition-colors duration-200 hover:border-accent-primary hover:bg-surface"
              >
                <p class="text-sm font-bold text-text-primary">{{ copy.returns }}</p>
                <p class="mt-1 text-xs leading-6 text-text-secondary">
                  {{ copy.returnTerms }}
                </p>
              </NuxtLink>
            </div>
          </div>
        </div>

        <section
          v-if="relatedProducts.length"
          class="border-t border-border-default pt-10"
        >
          <div class="mb-6 flex flex-col gap-2">
            <h2
              class="title-under-xs upper text-[28px] font-extrabold text-text-primary md:text-[32px]"
            >
              {{ copy.related }}
            </h2>
            <p class="subtitle-under-xs text-sm text-text-secondary">
              {{ copy.relatedHint }}
            </p>
          </div>

          <Swiper
            class="related-products-swiper"
            :slides-per-view="1.08"
            :space-between="12"
            :watch-overflow="true"
            :breakpoints="{
              480: { slidesPerView: 1.25, spaceBetween: 12 },
              640: { slidesPerView: 2.05, spaceBetween: 14 },
              900: { slidesPerView: 3.05, spaceBetween: 16 },
              1200: { slidesPerView: 4, spaceBetween: 16 },
            }"
          >
            <SwiperSlide
              v-for="relatedProduct in relatedProducts"
              :key="relatedProduct.id"
              class="h-auto"
            >
              <ProductCard :locale="locale" :localized-link="Boolean(locale)" :product="relatedProduct" :vin-context="vinContext" />
            </SwiperSlide>
          </Swiper>
        </section>

        <ProductImageLightbox
          v-model:active-index="lightboxImageIndex"
          :show="isLightboxOpen"
          :images="galleryImages"
          :title="productTitle"
          @close="closeLightbox"
        />
      </div>
    </div>

    <div
      v-if="product && !pending"
      class="product-mobile-purchase-shell fixed inset-x-0 bottom-0 z-30 border-t border-[#17345f] bg-[#020c1d] px-3 py-2 shadow-[0_-10px_34px_rgba(2,6,23,0.28)] md:px-6 lg:hidden"
    >
      <div
        class="product-mobile-purchase-dock mx-auto grid max-w-[1440px] gap-2 rounded-[18px] border border-[#17345f] bg-[#081a38] px-3 py-2"
      >
        <div class="product-mobile-purchase-summary min-w-0">
          <div class="product-mobile-price-row flex items-end gap-2">
            <span
              class="product-mobile-purchase-price text-[22px] font-extrabold leading-none text-[#b7dd66]"
            >
              {{ priceValue.toFixed(2) }} GEL
            </span>
            <span
              v-if="hasDiscount && typeof oldPriceValue === 'number'"
              class="text-xs text-[#aebda1] line-through"
            >
              {{ oldPriceValue.toFixed(2) }} GEL
            </span>
          </div>
          <p class="product-mobile-purchase-quantity mt-0.5 text-xs font-medium text-[#d7e2cc]">
            {{ tUi("რაოდენობა: {count} ც.").replace("{count}", String(selectedQuantity)) }}
          </p>
          <p
            v-if="isAtSelectableStockLimit && remainingAddableQuantity > 0"
            class="product-mobile-stock-limit mt-1 w-fit rounded-md border border-warning/25 bg-warning/10 px-2 py-1 text-[11px] font-semibold leading-tight text-warning"
            role="status"
          >
            {{ tUi("მაქსიმუმ {count} ერთეულია ხელმისაწვდომი").replace("{count}", String(maxSelectableQuantity)) }}
          </p>
        </div>

        <div class="product-mobile-purchase-actions grid grid-cols-2 gap-2">
          <BaseButton
            type="button"
            variant="primary"
            :class="[
              'product-mobile-buy-button w-full !p-0 text-[12px] upper sm:text-sm',
              product.in_stock && priceAvailable ? '' : 'col-span-2',
            ]"
            :loading="buyNowPending"
            :disabled="!hasStockForBuyNow"
            @click="handleBuyNow"
          >
            {{ productPurchaseLabel || copy.buyNow }}
          </BaseButton>

          <BaseButton
            v-if="product.in_stock && priceAvailable"
            type="button"
            variant="secondary"
            class="product-mobile-cart-button w-full !p-0 text-[12px] upper sm:text-sm"
            :loading="addToCartPending"
            :disabled="!canAddSelectedQuantityToCart"
            @click="handleAddToCart"
          >
            <ShoppingCartIcon
              class="product-mobile-cart-icon hidden h-5 w-5"
              aria-hidden="true"
            />
            <span class="product-mobile-cart-label">{{ copy.addToCart }}</span>
          </BaseButton>
        </div>

        <p
          v-if="buyNowFeedback"
          :class="[
            'rounded-[16px] border px-4 py-3 text-sm',
            buyNowFeedbackTone === 'warning'
              ? 'border-warning/25 bg-warning/10 text-text-secondary'
              : 'border-error/25 bg-error/10 text-error',
          ]"
        >
          {{ buyNowFeedback }}
        </p>

      </div>
    </div>
  </section>
</template>

<style scoped>
.product-gallery-thumbnail-strip {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.product-gallery-thumbnail-strip::-webkit-scrollbar {
  display: none;
}

.product-gallery-zoom-lens {
  border: 1px solid rgba(15, 23, 42, 0.32);
  background: rgba(147, 197, 253, 0.28);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.42);
  will-change: transform;
}

.product-gallery-zoom-pane {
  z-index: 40;
  border: 1px solid #94a3b8;
  border-radius: 4px;
  box-shadow: 0 8px 30px rgba(15, 23, 42, 0.2);
}

.product-gallery-zoom-image {
  will-change: transform;
}

.related-products-swiper :deep(.swiper-slide) {
  height: auto;
}

.related-products-swiper :deep(.swiper-slide > *) {
  height: 100%;
}

@media (max-width: 639px) {
  .product-mobile-buy-button,
  .product-mobile-cart-button {
    font-size: 12px;
    line-height: 1.25rem;
  }
}

@media (max-width: 1023px) and (max-height: 700px) {
  .product-mobile-purchase-shell {
    padding: 0.5rem 0.75rem;
  }

  .product-mobile-purchase-dock {
    grid-template-columns: minmax(104px, auto) minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.5rem;
    border-radius: 16px;
    padding: 0.5rem;
  }

  .product-mobile-purchase-summary {
    min-width: 0;
  }

  .product-mobile-price-row {
    display: flex;
    flex-direction: column-reverse;
    align-items: flex-start;
    gap: 0.15rem;
  }

  .product-mobile-purchase-price {
    font-size: 18px;
    line-height: 1.05;
  }

  .product-mobile-purchase-quantity,
  .product-mobile-stock-limit {
    display: none;
  }

  .product-mobile-purchase-actions {
    display: contents;
  }

  .product-mobile-buy-button {
    min-height: 44px;
  }

  .product-mobile-cart-button {
    min-width: 44px;
    width: 44px;
    min-height: 44px;
  }

  .product-mobile-cart-icon {
    display: block;
  }

  .product-mobile-cart-label {
    display: none;
  }
}
</style>

