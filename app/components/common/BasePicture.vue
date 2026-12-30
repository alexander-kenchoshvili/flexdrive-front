<script setup lang="ts">
import type { ImageAsset } from "~/types/page";
import {
  buildOptimizedCloudinaryUrl,
  getCloudinaryPresetWidths,
} from "~/composables/media/useCloudinaryImage";
import type {
  CloudinaryImagePreset,
  CloudinaryImageWidths,
} from "~/composables/media/useCloudinaryImage";

type ObjectFitMode = "cover" | "contain";
type DecodingMode = "sync" | "async" | "auto";
type FetchPriority = "high" | "low" | "auto";

type BasePictureData = ImageAsset & {
    tablet?: string | null;
};

type BasePictureWidthOverrides = Partial<CloudinaryImageWidths>;

const props = withDefaults(
  defineProps<{
    data?: BasePictureData | null;
    alt?: string;
    lazy?: boolean;
    fit?: ObjectFitMode;
    position?: string;
    mobileBreakpoint?: number;
    tabletBreakpoint?: number;
    decoding?: DecodingMode;
    fetchpriority?: FetchPriority;
    preset?: CloudinaryImagePreset;
    optimize?: boolean;
    widths?: BasePictureWidthOverrides;
    productImage?: boolean;
    preloadMobile?: boolean;
    deferPhone?: boolean;
    width?: number;
    height?: number;
  }>(),
  {
    data: null,
    width: undefined,
    height: undefined,
    alt: "",
    lazy: false,
    fit: "cover",
    position: "center",
    mobileBreakpoint: 767,
    tabletBreakpoint: 1023,
    decoding: "async",
    fetchpriority: "auto",
    preset: "default",
    optimize: true,
    widths: () => ({}),
    productImage: false,
  },
);

const loading = computed(() => (props.lazy ? "lazy" : "eager"));
const config = useRuntimeConfig();

const handleContextMenu = (event: MouseEvent) => {
  if (
    !import.meta.dev &&
    props.productImage &&
    config.public.siteEnv === "production" &&
    String(config.public.disableProductImageContextMenu) === "true"
  ) {
    event.preventDefault();
  }
};

const rawDesktopSrc = computed(
  () => props.data?.desktop || props.data?.tablet || props.data?.mobile || "",
);
const rawTabletSrc = computed(
  () => props.data?.tablet || props.data?.desktop || props.data?.mobile || "",
);
const rawMobileSrc = computed(
  () => props.data?.mobile || props.data?.tablet || props.data?.desktop || "",
);

const presetWidths = computed(() =>
  getCloudinaryPresetWidths(props.preset, props.widths),
);

const resolveSource = (source: string, width: number) => {
  if (!source) return "";
  if (!props.optimize) return source;
  return buildOptimizedCloudinaryUrl(source, width);
};

const desktopSrc = computed(() =>
  resolveSource(rawDesktopSrc.value, presetWidths.value.desktop),
);
const tabletSrc = computed(() =>
  resolveSource(rawTabletSrc.value, presetWidths.value.tablet),
);
const mobileSrc = computed(() =>
  resolveSource(rawMobileSrc.value, presetWidths.value.mobile),
);

const hasSource = computed(() => Boolean(desktopSrc.value));
const altValue = computed(() => props.alt?.trim() || "");

const imageClass = computed(() => {
  const fitClassMap: Record<ObjectFitMode, string> = {
    cover: "object-cover",
    contain: "object-contain",
  };

  return `block h-full w-full ${fitClassMap[props.fit]}`;
});

const imageStyle = computed(() => ({
  objectPosition: props.position,
}));

const mobileMedia = computed(() => `(max-width: ${props.mobileBreakpoint}px)`);
const tabletMedia = computed(() => `(max-width: ${props.tabletBreakpoint}px)`);

// Use the very same URL and media query as the picture source.
if (props.preloadMobile) {
  useHead(() => ({
    link: props.preloadMobile && !props.lazy && mobileSrc.value ? [{
      key: "primary-mobile-image",
      rel: "preload",
      as: "image",
      href: mobileSrc.value,
      media: mobileMedia.value,
      fetchpriority: "high",
      tagPriority: "high",
    }] : [],
  }));
}
</script>

<template>
  <picture v-if="hasSource" class="block h-full w-full">
    <!-- Native lazy loading can still fetch an entire horizontal carousel.
         Keep the original img URL for crawlers and no-script browsers. -->
    <source
      v-if="deferPhone && lazy"
      media="(max-width: 639px) and (scripting: enabled)"
      srcset="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="
    />
    <source v-if="mobileSrc" :srcset="mobileSrc" :media="mobileMedia" />
    <source v-if="tabletSrc" :srcset="tabletSrc" :media="tabletMedia" />
    <img
      :src="desktopSrc"
      :alt="altValue"
      :width="width"
      :height="height"
      :loading="loading"
      :decoding="decoding"
      :fetchpriority="fetchpriority"
      :class="imageClass"
      :style="imageStyle"
      @contextmenu="handleContextMenu"
    />
  </picture>
</template>
