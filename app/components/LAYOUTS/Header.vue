<script setup lang="ts">
import { blogLocale, blogLocalePath, blogText, isBlogListPath } from "~/utils/blogLocale";
import { isVehicleDirectoryPath, vehicleLocale, vehicleLocalePath } from "~/utils/vehicleLocale";
import { supportLocale, supportLocalePath } from "~/utils/supportLocale";
import { accountLocale } from "~/utils/accountLocale";
import { MoonIcon, SunIcon, UserCircleIcon } from "@heroicons/vue/24/outline";
import { defineComponent, Teleport } from "vue";
import { ClientOnly } from "#components";
import { useMediaQuery } from "@vueuse/core";
import { canonicalPublicPageLink } from "~/utils/canonicalPages";
import { headerCopy, type HeaderLocale } from "~/utils/headerCopy";
import { catalogLocale, catalogLocalePath, catalogSourcePath } from "~/utils/catalogLocale";
import { commerceLocale, commerceLocalePath } from "~/utils/commerceLocale";
import HomeLanguageSwitcher from "./HomeLanguageSwitcher.vue";
import { heroPreviewLocale, isHeroPreview } from "~/utils/russianHeroPreview";

const route = useRoute();
const locale = computed(() => heroPreviewLocale(route.path) ?? catalogLocale(route.path) ?? commerceLocale(route.path) ?? accountLocale(route.path) ?? supportLocale(route.path) ?? blogLocale(route.path) ?? vehicleLocale(route.path));
const copy = computed(() => headerCopy[locale.value ?? "ka"]);
const homePath = computed(() => locale.value ? `/${locale.value}` : "/");
const isHome = computed(() => route.path === "/" || isHeroPreview(route.path));
const isCatalogListing = computed(() => /^\/catalog(?:\/category\/[^/]+)?\/?$/.test(catalogSourcePath(route.path)));
// Use the same wrapper for this header instance on SSR, hydration, and client
// navigation so the search form, refs, and Teleports are never remounted.
const renderSearchOnServer = isHome.value || isCatalogListing.value;
const SearchWithServerMarkup = defineComponent({
  setup: (_, { slots }) => () => slots.default?.(),
});
const searchContent = renderSearchOnServer ? SearchWithServerMarkup : ClientOnly;

const isVehicleMakePage = computed(() => /^\/vehicles\/[1-9]\d*-[a-z0-9-]+\/?$/.test(route.path));
const isSearchOnlyHeader = computed(() => isCatalogListing.value || isVehicleMakePage.value);
const collapseMobileSearch = computed(() => !isSearchOnlyHeader.value && !isHome.value);
const menuStore = useMenu();
const globalStore = useGlobalStore();
const cartStore = useCartStore();
const wishlistStore = useWishlistStore();
const { logout } = useAuth();
const { isDark, toggleTheme } = useTheme();

// Move only presentation after hydration; the same search/filter instance stays alive.
const isPhoneViewport = useMediaQuery("(max-width: 768px)");
const headerMounted = ref(false);
const filtersInMobileFlow = ref(false);
// Finish the search's inner relocation first, then move its outer container.
// This avoids moving nested Teleport anchors in the same render flush on resize.
const updateFilterPlacement = () => {
  void nextTick(() => {
    if (headerMounted.value) filtersInMobileFlow.value = isPhoneViewport.value;
  });
};
watch(isPhoneViewport, updateFilterPlacement, { flush: "post" });
const DESKTOP_MENU_QUERY = "(min-width: 1089px)";
let desktopMenuMediaQuery: MediaQueryList | null = null;

const isMobileMenuOpen = ref(false);
const isAccountDialogOpen = ref(false);
const accountDialogRequested = ref(false);

const menuItems = computed(() =>
  menuStore.menu
    .filter((item) => item.show_in_menu !== false)
    .map((item) => {
      const language = locale.value;
      const finalUrl = canonicalPublicPageLink(item.final_url);
      return {
        ...item,
        name: (language && item.localized_names?.[language]) || (isBlogListPath(finalUrl) ? blogText(language, item.name) : item.name),
        final_url: finalUrl === "/" ? homePath.value : (/^\/catalog\/?$/.test(finalUrl) && language) ? catalogLocalePath("/catalog", language) : isVehicleDirectoryPath(finalUrl)
          ? vehicleLocalePath(finalUrl, language)
          : blogLocalePath(supportLocalePath(finalUrl, language), language),
      };
    }),
);

const navigationMenuItems = computed(() =>
  menuItems.value.filter(
    (item) => !["/login", "/register"].includes(item.final_url),
  ),
);

const normalizeNavigationPath = (value: string | null | undefined) => {
  const rawValue = String(value || "").trim();
  if (!rawValue) return "/";

  if (/^[a-z][a-z\d+\-.]*:/i.test(rawValue)) {
    return rawValue;
  }

  const [pathWithoutQuery] = rawValue.split(/[?#]/);
  const path = pathWithoutQuery || "/";
  const pathWithLeadingSlash = path.startsWith("/") ? path : `/${path}`;
  const normalizedPath = pathWithLeadingSlash.replace(/\/+$/, "");

  return normalizedPath || "/";
};

const currentNavigationPath = computed(() =>
  normalizeNavigationPath(route.path),
);

const isNavigationItemActive = (item: { final_url?: string | null }) => {
  const targetPath = normalizeNavigationPath(item.final_url);

  if (!targetPath.startsWith("/")) return false;
  if (targetPath === "/") return currentNavigationPath.value === "/";

  return (
    currentNavigationPath.value === targetPath ||
    currentNavigationPath.value.startsWith(`${targetPath}/`)
  );
};

const isAuthResolved = computed(() => globalStore.authResolved);
const isAuthenticated = computed(() => Boolean(globalStore.currentUser));
const showAuthenticatedAuthUi = computed(
  () => isAuthResolved.value && isAuthenticated.value,
);

const themeToggleLabel = computed(() =>
  isDark.value ? copy.value.switchLight : copy.value.switchDark,
);

const cartItemCount = computed(() => cartStore.itemCount);
const wishlistItemCount = computed(() => wishlistStore.count);
const wishlistTarget = computed(() => commerceLocalePath("/wishlist", locale.value));

const accountDisplayName = computed(() => {
  if (!globalStore.authResolved) return "";

  const email = String(globalStore.currentUser?.email || "").trim();
  const username = String(globalStore.currentUser?.username || "").trim();
  const firstName = String(globalStore.currentUser?.first_name || "").trim();
  const lastName = String(globalStore.currentUser?.last_name || "").trim();
  const fullName = [firstName, lastName].filter(Boolean).join(" ");

  if (fullName) return fullName;
  if (email) return email;
  if (username) return username;
  return "FlexDrive";
});

const accountInitial = computed(
  () => accountDisplayName.value.charAt(0).toUpperCase() || "F",
);

const accountButtonLabel = computed(() => {
  if (!isAuthResolved.value) return copy.value.loadingAccount;
  return isAuthenticated.value
    ? copy.value.openAccount
    : copy.value.signInOrRegister;
});

const runStoreLoad = async (loader: () => Promise<unknown>) => {
  try {
    await loader();
  } catch {
    // Store-level error state is enough for the UI.
  }
};

const ensureCommerceStateLoaded = async () => {
  await runStoreLoad(() => cartStore.ensureCartLoaded());
  await runStoreLoad(() => wishlistStore.ensureWishlistLoaded());
};

const refreshCommerceState = async () => {
  await runStoreLoad(() => cartStore.refreshCart());
  await runStoreLoad(() => wishlistStore.refreshWishlist());
};

const closeMobileMenu = () => {
  isMobileMenuOpen.value = false;
};

const toggleMobileMenu = () => {
  isMobileMenuOpen.value = !isMobileMenuOpen.value;
};

const handleDesktopMenuChange = (event: MediaQueryListEvent | MediaQueryList) => {
  if (event.matches) {
    closeMobileMenu();
  }
};

const closeAccountDialog = () => {
  isAccountDialogOpen.value = false;
};

const openAccountDialog = () => {
  if (!isAuthResolved.value) return;
  closeMobileMenu();
  accountDialogRequested.value = true;
  isAccountDialogOpen.value = true;
};

const handleLogout = async () => {
  closeMobileMenu();
  closeAccountDialog();
  await logout();
};

watch(
  () => route.fullPath,
  () => {
    closeMobileMenu();
    closeAccountDialog();
  },
);

watch(
  () => globalStore.currentUser?.id || null,
  async (nextUserId, previousUserId) => {
    if (nextUserId && nextUserId !== previousUserId) {
      await refreshCommerceState();
      return;
    }

    if (!nextUserId && previousUserId) {
      cartStore.reset();
      wishlistStore.reset();
      await refreshCommerceState();
    }
  },
);

watch(
  () => globalStore.authResolved,
  async (isResolved) => {
    if (!isResolved) return;
    await ensureCommerceStateLoaded();
  },
);

watch(isMobileMenuOpen, (isOpen) => {
  if (!import.meta.client) return;
  document.body.style.overflow = isOpen ? "hidden" : "";
});

onMounted(() => {
  headerMounted.value = true;
  updateFilterPlacement();
  if (!menuStore.menu.length) {
    void menuStore.fetchMenu();
  }

  if (globalStore.authResolved) {
    void ensureCommerceStateLoaded();
  }

  desktopMenuMediaQuery = window.matchMedia(DESKTOP_MENU_QUERY);
  handleDesktopMenuChange(desktopMenuMediaQuery);
  desktopMenuMediaQuery.addEventListener("change", handleDesktopMenuChange);
});

onBeforeUnmount(() => {
  headerMounted.value = false;
  if (!import.meta.client) return;
  desktopMenuMediaQuery?.removeEventListener("change", handleDesktopMenuChange);
  desktopMenuMediaQuery = null;
  document.body.style.overflow = "";
});
</script>

<template>
  <header
    data-site-header
    :class="{ 'home-header': isHome }"
    :lang="locale"
    class="sticky top-0 z-40 border-b border-header-border bg-header-bg shadow-[0_14px_34px_-24px_var(--shadow-color)]"
  >
    <div class="header-bar">
    <div class="container-fluid px-3 py-1.5 sm:px-4 md:py-2.5">
      <div class="flex min-h-[48px] flex-wrap items-center gap-2 sm:gap-3 md:min-h-[58px] md:flex-nowrap max-[768px]:!flex-wrap lg:gap-4">
        <NuxtLink
          :to="homePath"
          class="site-logo-link order-1 inline-flex shrink-0 items-center no-underline"
          aria-label="FlexDrive"
        >
          <span class="inline-flex items-center md:hidden" aria-hidden="true">
            <NewFlexdriveLogo
              variant="auto"
              decorative
              class="site-logo-horizontal"
            />
          </span>
          <span class="hidden items-center md:inline-flex" aria-hidden="true">
            <NewFlexdriveLogo
              variant="auto"
              decorative
              class="site-logo-image"
            />
          </span>
        </NuxtLink>

        <nav
          v-if="navigationMenuItems.length"
          class="order-2 hidden min-w-0 flex-1 min-[1089px]:mx-4 min-[1089px]:block xl:mx-6"
          :aria-label="copy.navigation"
        >
          <ul class="flex min-h-10 items-center justify-center gap-1 overflow-x-auto xl:gap-2">
            <li v-for="item in navigationMenuItems" :key="item.id" class="shrink-0">
              <NuxtLink
                :to="item.final_url"
                class="inline-flex min-h-10 items-center rounded-[8px] border px-2 text-[16px] xl:px-3 font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary upper"
                :class="
                  isNavigationItemActive(item)
                    ? 'border-accent-primary bg-accent-primary text-text-invert shadow-[0_12px_24px_-16px_var(--accent-primary)]'
                    : 'border-transparent text-text-secondary hover:border-accent-primary/40 hover:bg-header-hover hover:text-accent-primary'
                "
                :aria-current="isNavigationItemActive(item) ? 'page' : undefined"
              >
                {{ item.name }}
              </NuxtLink>
            </li>
          </ul>
        </nav>

        <div
          id="header-compact-search"
          class="order-3 grid w-full min-w-0 grid-cols-1 items-start md:order-2 md:w-auto md:flex-1 max-[768px]:!order-3 max-[768px]:!w-full max-[768px]:!flex-none min-[1089px]:hidden"
          :class="isSearchOnlyHeader || collapseMobileSearch ? '' : 'max-[768px]:!hidden'"
        />

        <div
          class="header-action-cluster order-2 max-[768px]:!order-2 ml-auto flex shrink-0 items-center gap-2.5 sm:gap-3 md:order-3 md:gap-2 lg:gap-2"
        >
          <button
            type="button"
            :aria-label="accountButtonLabel"
            :aria-expanded="isAccountDialogOpen"
            aria-controls="header-account-dialog"
            data-clarity-mask="true"
            :disabled="!isAuthResolved"
            class="header-icon-button relative disabled:cursor-wait disabled:opacity-60"
            @click="openAccountDialog"
          >
            <span
              v-if="showAuthenticatedAuthUi"
              class="inline-flex h-6 w-6 items-center justify-center rounded-[8px] bg-accent-primary text-[12px] font-extrabold text-text-invert"
            >
              {{ accountInitial }}
            </span>
            <UserCircleIcon v-else class="h-5 w-5" aria-hidden="true" />
            <span
              v-if="showAuthenticatedAuthUi"
              class="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-header-bg bg-success"
              aria-hidden="true"
            />
          </button>

          <NuxtLink
            v-if="wishlistTarget"
            :to="wishlistTarget"
            :aria-label="copy.wishlist"
            class="header-icon-button relative"
          >
            <BaseIcon name="wishlist" :size="20" />
            <span
              v-if="wishlistStore.initialized && wishlistItemCount > 0"
              class="header-count-badge"
            >
              {{ wishlistItemCount }}
            </span>
          </NuxtLink>
          <span
            v-else
            aria-hidden="true"
            class="header-icon-button relative opacity-60"
          >
            <BaseIcon name="wishlist" :size="20" />
          </span>

          <NuxtLink :to="commerceLocalePath('/cart', locale)" :aria-label="copy.cart" class="header-icon-button relative">
            <BaseIcon name="cart" :size="20" />
            <span
              v-if="cartStore.initialized && cartItemCount > 0"
              class="header-count-badge"
            >
              {{ cartItemCount }}
            </span>
          </NuxtLink>

          <HomeLanguageSwitcher :locale="locale" />

          <button
            type="button"
            :aria-label="themeToggleLabel"
            :title="themeToggleLabel"
            :aria-pressed="isDark"
            class="header-icon-button header-theme-button"
            @click="toggleTheme"
          >
            <Transition name="theme-icon" mode="out-in">
              <component
                :is="isDark ? MoonIcon : SunIcon"
                :key="isDark ? 'moon' : 'sun'"
                class="h-5 w-5"
                aria-hidden="true"
              />
            </Transition>
          </button>

          <button
            type="button"
            :aria-label="copy.menu"
            :aria-expanded="isMobileMenuOpen"
            aria-controls="mobile-nav-drawer"
            class="header-icon-button header-menu-button"
            @click="toggleMobileMenu"
          >
            <BaseIcon name="burger" :size="20" />
          </button>
        </div>
      </div>



    </div>
    <div id="header-mobile-suggestions" class="relative min-[1089px]:hidden" />
    </div>
    <component :is="searchContent">
      <Teleport to="#header-mobile-filters" :disabled="isHome || !headerMounted || !filtersInMobileFlow">
        <div
          class="relative z-30 border-t border-header-border bg-header-bg"
          :class="isCatalogListing && !filtersInMobileFlow
            ? 'max-[768px]:border-t-0 min-[769px]:max-[1088px]:hidden'
            : isSearchOnlyHeader ? 'max-[1088px]:hidden' : ''"
        >
          <div class="container-fluid px-3 py-2 sm:px-4 sm:py-3 md:py-4" :class="{ 'max-[768px]:!pt-0 max-[768px]:!pb-1.5': isCatalogListing }">
            <HeaderSearch
              :locale="locale"
              inline
              :collapse-mobile-filters="collapseMobileSearch"
              :hide-vehicle-filters="isSearchOnlyHeader"
              :compact-catalog-layout="isCatalogListing"
              :hide-mobile-trigger="true"
              @open-mobile-search="closeMobileMenu"
            />
          </div>
        </div>
      </Teleport>
      <template #fallback>
        <div class="border-t border-header-border bg-header-bg" :class="isSearchOnlyHeader ? 'max-[1088px]:hidden' : ''" aria-hidden="true">
          <div class="container-fluid px-3 py-2 sm:px-4 md:py-4">
            <div :class="isSearchOnlyHeader ? 'h-12 md:h-20' : collapseMobileSearch ? 'h-11 min-[769px]:h-[108px] min-[1089px]:h-[200px] min-[1248px]:h-[108px]' : 'h-[264px] min-[440px]:h-[180px] sm:h-[220px] md:h-[108px] min-[1089px]:h-[200px] min-[1248px]:h-[108px]'" />
          </div>
        </div>
      </template>
    </component>
  </header>

  <div id="header-mobile-filters" class="relative z-30 min-[769px]:hidden" />

  <LazyHeaderAccountDialog
    v-if="accountDialogRequested"
    :locale="locale"
    :show="isAccountDialogOpen"
    :is-resolved="isAuthResolved"
    :is-authenticated="isAuthenticated"
    :display-name="accountDisplayName"
    :display-initial="accountInitial"
    @close="closeAccountDialog"
    @logout="handleLogout"
  />

  <transition name="mobile-menu-fade">
    <div
      v-if="isMobileMenuOpen"
      class="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]"
      @click="closeMobileMenu"
    >
      <aside
        id="mobile-nav-drawer"
        :lang="locale"
        class="absolute left-0 top-0 flex h-full w-[86%] max-w-[360px] flex-col border-r border-header-border bg-header-bg shadow-[0_24px_70px_-36px_rgba(2,6,23,0.45)]"
        @click.stop
      >
        <div
          class="flex items-center justify-between border-b border-header-border px-4 py-4"
        >
          <NuxtLink
            :to="homePath"
            class="inline-flex shrink-0 items-center no-underline"
            aria-label="FlexDrive"
            @click="closeMobileMenu"
          >
            <NewFlexdriveLogo variant="auto" class="mobile-drawer-logo" />
          </NuxtLink>

          <button
            type="button"
            :aria-label="copy.closeMenu"
            class="header-icon-button"
            @click="closeMobileMenu"
          >
            <span class="text-xl leading-none">×</span>
          </button>
        </div>

        <div class="border-b border-header-border px-4 py-4 min-[1089px]:hidden">
          <button
            type="button"
            class="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[14px] border border-header-border bg-header-surface px-3 text-left text-text-secondary transition-colors duration-200 hover:border-accent-primary hover:bg-header-hover hover:text-accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary"
            :aria-label="themeToggleLabel"
            :aria-pressed="isDark"
            @click="toggleTheme"
          >
            <span class="flex min-w-0 items-center gap-3">
              <span
                class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-current"
              >
                <Transition name="theme-icon" mode="out-in">
                  <component
                    :is="isDark ? MoonIcon : SunIcon"
                    :key="isDark ? 'drawer-moon' : 'drawer-sun'"
                    class="h-5 w-5"
                    aria-hidden="true"
                  />
                </Transition>
              </span>
              <span class="min-w-0">
                <span class="upper block text-sm font-semibold text-text-primary">
                  {{ isDark ? copy.darkMode : copy.lightMode }}
                </span>
                <span class="mt-0.5 block truncate text-xs text-text-muted">
                  {{ themeToggleLabel }}
                </span>
              </span>
            </span>
            <span
              class="relative h-6 w-11 shrink-0 rounded-full border border-border-default bg-surface-2 transition-colors duration-200"
              :class="isDark ? 'border-accent-primary bg-accent-primary/20' : ''"
              aria-hidden="true"
            >
              <span
                class="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-accent-primary transition-transform duration-200"
                :class="isDark ? 'translate-x-[22px]' : 'translate-x-1'"
              />
            </span>
          </button>
        </div>

        <nav class="flex-1 overflow-y-auto px-4 py-4" aria-label="Mobile menu">
          <ul class="flex flex-col gap-2">
            <li v-for="item in navigationMenuItems" :key="item.id">
              <NuxtLink
                :to="item.final_url"
                class="block rounded-[12px] border px-3 py-3 text-[15px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary upper"
                :class="
                  isNavigationItemActive(item)
                    ? 'border-accent-primary bg-accent-primary text-text-invert shadow-[0_12px_24px_-16px_var(--accent-primary)]'
                    : 'border-header-border text-text-primary hover:border-accent-primary hover:bg-header-hover hover:text-accent-primary'
                "
                :aria-current="isNavigationItemActive(item) ? 'page' : undefined"
                @click="closeMobileMenu"
              >
                {{ item.name }}
              </NuxtLink>
            </li>
            <li
              v-if="navigationMenuItems.length === 0"
              class="px-1 py-2 text-sm text-text-muted"
            >
              {{ copy.emptyMenu }}
            </li>
          </ul>
        </nav>
      </aside>
    </div>
  </transition>
</template>

<style scoped>
.header-bar { display: contents; }

/* Keep the home filters in normal flow from SSR through hydration.
   Only the toolbar sticks, without moving the form between DOM parents. */
@media (max-width: 768px) {
  .home-header { display: contents; }
  .home-header > .header-bar {
    display: block;
    position: sticky;
    top: 0;
    z-index: 40;
    background-color: inherit;
    border-bottom: inherit;
    box-shadow: inherit;
  }
}

.site-logo-link {
  min-width: 85px;
}

.site-logo-image {
  height: 62px;
  width: 110px;
}

.site-logo-horizontal {
  height: 48px;
  width: 85px;
}

.mobile-drawer-logo {
  height: 60px;
  width: 106px;
}

@media (min-width: 640px) and (max-width: 767px) {
  .site-logo-link {
    min-width: 88px;
  }

  .site-logo-horizontal {
    height: 50px;
    width: 88px;
  }
}

@media (min-width: 768px) {
  .site-logo-link {
    min-width: 110px;
  }

  .site-logo-image {
    height: 62px;
    width: 110px;
  }
}

.header-icon-button {
  display: inline-flex;
  height: 40px;
  width: 40px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  border: 1px solid var(--header-border);
  background: transparent;
  color: var(--text-secondary);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.header-icon-button:hover {
  border-color: var(--accent-primary);
  background: var(--header-hover);
  color: var(--accent-primary);
}

.header-icon-button:focus-visible {
  outline: none;
  box-shadow:
    0 0 0 2px var(--bg-primary),
    0 0 0 4px var(--focus-ring);
}

.header-count-badge {
  position: absolute;
  right: -6px;
  top: -6px;
  display: inline-flex;
  min-width: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--accent-primary);
  padding: 2px 5px;
  color: var(--text-invert);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}

@media (min-width: 1089px) {
  .header-menu-button {
    display: none;
  }
}

@media (max-width: 1088px) {
  .header-theme-button {
    display: none;
  }
}

@media (max-width: 479px) {
  .site-logo-link {
    min-width: 78px;
  }

  .site-logo-horizontal {
    height: 44px;
    width: 78px;
  }

  .header-action-cluster {
    gap: 0.375rem;
  }
}

@media (max-width: 399px) {
  .site-logo-image {
    height: 48px;
    width: 86px;
  }

  .site-logo-link {
    min-width: 70px;
  }

  .site-logo-horizontal {
    height: 40px;
    width: 70px;
  }

  .header-icon-button {
    height: 34px;
    width: 34px;
    border-radius: 9px;
  }

  .header-action-cluster {
    gap: 0.1875rem;
  }
}

@media (max-width: 359px) {
  .site-logo-link {
    min-width: 64px;
  }

  .site-logo-image {
    height: 44px;
    width: 78px;
  }

  .site-logo-horizontal {
    height: 36px;
    width: 64px;
  }

  .header-icon-button {
    height: 32px;
    width: 32px;
  }
}

.mobile-menu-fade-enter-active,
.mobile-menu-fade-leave-active {
  transition: opacity 0.2s ease;
}

.mobile-menu-fade-enter-active aside,
.mobile-menu-fade-leave-active aside {
  transition: transform 0.22s ease;
}

.mobile-menu-fade-enter-from,
.mobile-menu-fade-leave-to {
  opacity: 0;
}

.mobile-menu-fade-enter-from aside,
.mobile-menu-fade-leave-to aside {
  transform: translateX(-100%);
}

.mobile-menu-fade-enter-to aside,
.mobile-menu-fade-leave-from aside {
  transform: translateX(0);
}

.theme-icon-enter-active,
.theme-icon-leave-active {
  transition:
    transform 0.22s ease,
    opacity 0.18s ease;
}

.theme-icon-enter-from {
  opacity: 0;
  transform: rotate(-80deg) scale(0.72);
}

.theme-icon-leave-to {
  opacity: 0;
  transform: rotate(80deg) scale(0.72);
}

@media (prefers-reduced-motion: reduce) {
  .mobile-menu-fade-enter-active,
  .mobile-menu-fade-leave-active,
  .mobile-menu-fade-enter-active aside,
  .mobile-menu-fade-leave-active aside,
  .theme-icon-enter-active,
  .theme-icon-leave-active {
    transition: none;
  }
}
</style>
