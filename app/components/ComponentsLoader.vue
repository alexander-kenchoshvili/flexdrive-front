<script setup lang="ts">
import { blogLocale } from "~/utils/blogLocale";
import { vehicleLocale } from "~/utils/vehicleLocale";
import { supportLocale, localizeSupportLinks } from "~/utils/supportLocale";
import { accountLocale } from "~/utils/accountLocale";
import { storeToRefs } from "pinia";
import { heroPreviewLocale } from "~/utils/russianHeroPreview";
import { markPageReady } from "~/utils/pageScrollCoordinator";
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from "vue";
import type { Component } from "vue";
import type { ComponentsMap, SmartComponentRenderData } from "~/types/page";

type RenderedComponent = {
  key: string;
  version: number;
  component: Component;
  props: SmartComponentRenderData;
};

const CONTENT_READY_FALLBACK_MS = 10_000;

const nuxtApp = useNuxtApp();
const globalStore = useGlobalStore();
const router = useRouter();
const { components, isComponentsLoad } = storeToRefs(globalStore);
const pageLoadingIndicator = useLoadingIndicator();

const renderedComponents = shallowRef<RenderedComponent[]>([]);
const renderVersion = ref(0);
const route = useRoute();
const displayComponents = computed(() => {
  const locale = heroPreviewLocale(route.path) ?? accountLocale(route.path) ?? supportLocale(route.path) ?? blogLocale(route.path) ?? vehicleLocale(route.path);
  if (!locale) return renderedComponents.value;
  return renderedComponents.value.map((item) => {
    const { props } = item;
    const copy = props.home_translations?.[locale];
    const contentData = props.contentData;
    return {
      ...item,
      props: {
        ...props,
        displayLocale: locale,
        title: copy?.title ?? props.title,
        subtitle: copy?.subtitle ?? props.subtitle,
        buttonText: copy?.buttonText ?? props.buttonText,
        contentData: contentData && {
          ...contentData,
          list: contentData.list.map((entry) => ({
            ...entry,
            title: entry.home_translations?.[locale]?.title ?? entry.title,
            description: entry.home_translations?.[locale]?.description ?? entry.description,
            editor: entry.home_translations?.[locale]?.editor
              ? localizeSupportLinks(entry.home_translations[locale].editor, locale)
              : entry.editor,
          })),
        },
      },
    };
  });
});
// Keep SSR/initial hydration visible. Replacement pages need layout before
// the router can restore their saved scroll position without flashing the top.
const contentVisible = ref(!import.meta.client || nuxtApp.isHydrating);
const mountedComponentKeys = new Set<string>();
const loaderRef = ref<HTMLElement | null>(null);
const contentRef = ref<HTMLElement | null>(null);
const lockedMinHeight = ref<string | null>(null);
let disposed = false;
let revealFrame: number | null = null;
const cancelContentReveal = () => {
  if (revealFrame !== null) cancelAnimationFrame(revealFrame);
  revealFrame = null;
};
let contentReadyObserver: ResizeObserver | null = null;
let contentReadyFallbackTimer: ReturnType<typeof setTimeout> | null = null;

const getAsyncComponent = (name: string) => {
  return defineAsyncComponent(() =>
    import(`./SmartComponents/${name}/${name}.vue`).catch((error) => {
      console.error(
        `[ComponentsLoader] Failed to load component: ${name}`,
        error,
      );
      return {
        render() {
          return null;
        },
      };
    }),
  );
};

const initComponents = () => {
  cancelContentReveal();
  if (import.meta.client && !nuxtApp.isHydrating) contentVisible.value = false;
  renderVersion.value += 1;
  mountedComponentKeys.clear();
  const nextRenderedComponents: RenderedComponent[] = [];
  const componentsMap = (components.value || {}) as ComponentsMap;

  Object.values(componentsMap).forEach((value, index) => {
    const name = value?.conf?.componentName;
    if (!name) {
      return;
    }

    nextRenderedComponents.push({
      key: value?.conf?.unicId || `${name}-${index}`,
      version: renderVersion.value,
      component: getAsyncComponent(name),
      props: {
        ...value?.data,
        conf: value?.conf,
      } as SmartComponentRenderData,
    });
  });

  renderedComponents.value = nextRenderedComponents;
};

const setLockedHeight = (element?: HTMLElement | null) => {
  const measuredHeight = Math.ceil(
    element?.offsetHeight || loaderRef.value?.offsetHeight || 0,
  );
  if (measuredHeight > 0) {
    lockedMinHeight.value = `${measuredHeight}px`;
  }
};

const clearContentReadyWait = () => {
  contentReadyObserver?.disconnect();
  contentReadyObserver = null;

  if (contentReadyFallbackTimer) {
    clearTimeout(contentReadyFallbackTimer);
    contentReadyFallbackTimer = null;
  }
};

const releaseLockedHeight = () => {
  if (disposed) return;
  clearContentReadyWait();
  lockedMinHeight.value = null;
  // Reused CMS pages do not emit a new Nuxt page:finish event.
  // Signal readiness when replacement content has layout height.
  const path = router.currentRoute.value.fullPath;
  const version = renderVersion.value;
  markPageReady(path);
  // Router scrollBehavior is waiting on the readiness promise above. Its
  // promise callbacks apply the saved position before the next paint.
  cancelContentReveal();
  if (import.meta.client) {
    revealFrame = requestAnimationFrame(() => {
      revealFrame = null;
      if (disposed || version !== renderVersion.value || !isComponentsLoad.value) return;
      // CMS data can finish inside middleware before the route is committed.
      // In that case announce readiness for the committed route before revealing.
      if (router.currentRoute.value.fullPath !== path) {
        void releaseHeightWhenContentIsReady();
        return;
      }
      contentVisible.value = true;
    });
  }
  pageLoadingIndicator.finish();
};

const releaseHeightWhenContentIsReady = async () => {
  const version = renderVersion.value;
  pageLoadingIndicator.start();
  await nextTick();
  if (disposed || version !== renderVersion.value || !isComponentsLoad.value) return;
  clearContentReadyWait();

  const element = contentRef.value;
  if (!element) {
    releaseLockedHeight();
    return;
  }

  const releaseIfReady = () => {
    if (
      mountedComponentKeys.size < renderedComponents.value.length ||
      element.offsetHeight <= 0
    ) {
      return false;
    }

    releaseLockedHeight();
    return true;
  };

  if (releaseIfReady()) {
    return;
  }

  if (!import.meta.client || typeof ResizeObserver === "undefined") {
    releaseLockedHeight();
    return;
  }

  contentReadyObserver = new ResizeObserver(() => {
    releaseIfReady();
  });
  contentReadyObserver.observe(element);

  contentReadyFallbackTimer = setTimeout(
    releaseLockedHeight,
    CONTENT_READY_FALLBACK_MS,
  );
};

const handleComponentMounted = (key: string, version: number) => {
  if (version !== renderVersion.value || !isComponentsLoad.value) return;
  mountedComponentKeys.add(key);
  if (mountedComponentKeys.size === renderedComponents.value.length) {
    void releaseHeightWhenContentIsReady();
  }
};

watch(
  isComponentsLoad,
  (isLoaded) => {
    if (isLoaded) {
      initComponents();
    }
  },
  { immediate: true },
);

const hasRenderedComponents = computed(
  () => renderedComponents.value.length > 0,
);

watch(
  isComponentsLoad,
  async (isLoaded, wasLoaded) => {
    if (!hasRenderedComponents.value) {
      return;
    }

    if (!isLoaded) {
      cancelContentReveal();
      clearContentReadyWait();
      await nextTick();
      setLockedHeight(loaderRef.value);
      return;
    }

    if (wasLoaded === undefined) {
      return;
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  disposed = true;
  cancelContentReveal();
  clearContentReadyWait();
  pageLoadingIndicator.finish();
});
</script>

<template>
  <div
    v-if="hasRenderedComponents"
    ref="loaderRef"
    class="components-loader"
    :class="{ 'components-loader--pending': !isComponentsLoad }"
    :aria-busy="!isComponentsLoad"
    :style="{ minHeight: lockedMinHeight || undefined }"
  >
    <Transition
      name="components-fade"
      mode="out-in"
      @enter="releaseHeightWhenContentIsReady"
    >
      <div
        :key="renderVersion"
        ref="contentRef"
        class="components-loader__content"
        :class="{ 'components-loader__content--preparing': !contentVisible }"
      >
        <component
          v-for="item in displayComponents"
          :is="item.component"
          :key="item.key"
          :data="item.props"
          @vue:mounted="handleComponentMounted(item.key, item.version)"
        />
      </div>
    </Transition>
  </div>
</template>

<style>
.components-loader {
  position: relative;
  transition: min-height 180ms ease-out;
}

.components-loader--pending {
  pointer-events: none;
}

.components-loader__content {
  position: relative;
}

.components-loader__content--preparing {
  visibility: hidden;
}

.components-fade-leave-active {
  transition: opacity 120ms ease-out;
}

.components-fade-enter-active {
  transition: opacity 180ms ease-out;
}

.components-fade-enter-from,
.components-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .components-loader,
  .components-fade-enter-active,
  .components-fade-leave-active {
    transition: none;
  }
}
</style>
