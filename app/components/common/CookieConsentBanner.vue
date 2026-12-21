<script setup lang="ts">
import { blogLocale } from "~/utils/blogLocale";
import { vehicleLocale } from "~/utils/vehicleLocale";
import { supportLocalePath } from "~/utils/supportLocale";
import { supportLocale } from "~/utils/supportLocale";
import { accountLocale } from "~/utils/accountLocale";
import { commerceLocale } from "~/utils/commerceLocale";
import { cookieCopy } from "~/utils/cookieCopy";
import { catalogLocale } from "~/utils/catalogLocale";
import { heroPreviewLocale } from "~/utils/russianHeroPreview";
import type { CookieConsentDraft } from "~/composables/useCookieConsent";

type ConsentOption = {
  key: "preferences" | "functionality" | "analytics" | "marketing";
  label: string;
  description: string;
};

const {
  consent,
  hasConsentDecision,
  shouldShowCookieBanner,
  saveConsent,
  acceptAllCookies,
  rejectOptionalCookies,
  closeCookiePreferences,
} = useCookieConsent();
const { isDark } = useTheme();
const route = useRoute();
const locale = computed(() => heroPreviewLocale(route.path) ?? catalogLocale(route.path) ?? commerceLocale(route.path) ?? accountLocale(route.path) ?? supportLocale(route.path) ?? blogLocale(route.path) ?? vehicleLocale(route.path));
const copy = computed(() => cookieCopy[locale.value ?? "ka"]);

const draft = reactive({
  preferences: false,
  functionality: false,
  analytics: false,
  marketing: false,
});

const isHydrated = ref(false);
const settingsOpen = ref(false);
const isSettingsModalOpen = computed(
  () => isHydrated.value && shouldShowCookieBanner.value && settingsOpen.value,
);

const optionalOptions = computed<ConsentOption[]>(() => [
  {
    key: "preferences",
    label: copy.value.preferences,
    description: copy.value.preferencesDescription,
  },
  {
    key: "functionality",
    label: copy.value.features,
    description: copy.value.featuresDescription,
  },
  {
    key: "analytics",
    label: copy.value.analytics,
    description: copy.value.analyticsDescription,
  },
  {
    key: "marketing",
    label: copy.value.marketing,
    description: copy.value.marketingDescription,
  },
]);

const syncDraft = () => {
  draft.preferences = consent.value?.preferences === true;
  draft.functionality = consent.value?.functionality === true;
  draft.analytics = consent.value?.analytics === true;
  draft.marketing = consent.value?.marketing === true;
};

watch(
  shouldShowCookieBanner,
  (isVisible) => {
    if (isVisible) {
      syncDraft();
      settingsOpen.value = hasConsentDecision.value;
    } else {
      settingsOpen.value = false;
    }
  },
  { immediate: true },
);

watch(consent, syncDraft);

onMounted(() => {
  isHydrated.value = true;
});

const toggleOption = (key: ConsentOption["key"]) => {
  draft[key] = !draft[key];
};

const openSettings = () => {
  settingsOpen.value = true;
};

const closeSettings = () => {
  if (hasConsentDecision.value) {
    closeCookiePreferences();
    return;
  }

  settingsOpen.value = false;
};

const savePreferences = () => {
  const nextConsent: CookieConsentDraft = {
    preferences: draft.preferences,
    functionality: draft.functionality,
    analytics: draft.analytics,
    marketing: draft.marketing,
  };

  saveConsent(nextConsent);
};

const switchThumbClass = (isEnabled: boolean) =>
  isEnabled ? "translate-x-5" : "translate-x-0";
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-4 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-4 opacity-0"
    >
      <section
        v-if="isHydrated && shouldShowCookieBanner && !settingsOpen"
        class="fixed inset-x-0 bottom-0 z-[70] border-t border-border-default bg-[color:var(--surface)] px-3 py-3 text-text-primary shadow-[0_-18px_44px_-30px_var(--shadow-color)] min-[769px]:px-4"
        :aria-label="copy.notice"
      >
        <div
          class="mx-auto flex w-full max-w-[1240px] flex-col gap-2 min-[769px]:items-center min-[769px]:gap-4 min-[769px]:text-center lg:flex-row lg:items-center lg:justify-between lg:gap-5 lg:text-left"
        >
          <div class="min-w-0 min-[769px]:max-w-[700px] lg:max-w-none">
            <h2 class="upper text-sm font-semibold leading-5 min-[769px]:text-lg min-[769px]:font-extrabold min-[769px]:leading-6">
              {{ copy.heading }}
            </h2>
            <p class="mt-1 hidden text-sm leading-6 text-text-secondary min-[769px]:block">
              {{ copy.beforePolicy }}
              <NuxtLink
                :to="supportLocalePath('/privacy-policy', locale)"
                class="font-semibold text-accent-primary transition-colors hover:text-accent-hover"
              >
                {{ copy.policy }}
              </NuxtLink><span>{{ locale ? copy.afterPolicy : " " + copy.afterPolicy }}</span>
            </p>
          </div>

          <div
            class="grid shrink-0 grid-cols-3 gap-2.5 min-[769px]:gap-2 min-[769px]:mx-auto min-[769px]:w-full min-[769px]:max-w-[520px] lg:mx-0 lg:w-[440px]"
          >
            <BaseButton
              type="button"
              size="sm"
              :full-width="true"
              class="max-[768px]:whitespace-nowrap max-[768px]:px-1 max-[768px]:text-[10px] max-[768px]:leading-4"
              @click="acceptAllCookies"
            >
              {{ copy.accept }}
            </BaseButton>

            <BaseButton
              type="button"
              variant="secondary"
              size="sm"
              :full-width="true"
              class="max-[768px]:whitespace-nowrap max-[768px]:px-1 max-[768px]:text-[10px] max-[768px]:leading-4"
              @click="rejectOptionalCookies"
            >
              {{ copy.reject }}
            </BaseButton>

            <BaseButton
              type="button"
              variant="ghost"
              size="sm"
              :full-width="true"
              class="max-[768px]:whitespace-nowrap max-[768px]:px-1 max-[768px]:text-[10px] max-[768px]:leading-4"
              @click="openSettings"
            >
              {{ copy.settings }}
            </BaseButton>
          </div>
        </div>
      </section>
    </Transition>
  </Teleport>

  <BaseModal
    :show="isSettingsModalOpen"
    :aria-label="copy.modal"
    :close-label="copy.close"
    @close="closeSettings"
  >
    <template #header>
      <div class="min-w-0">
        <h2
          class="upper text-lg font-extrabold leading-6 text-text-primary sm:text-xl sm:leading-7"
        >
          {{ copy.modalHeading }}
        </h2>
      </div>
    </template>

    <div
      class="cookie-settings-scroll max-h-[min(46dvh,300px)] space-y-1.5 overflow-y-auto pr-2.5 sm:max-h-[min(58dvh,420px)] sm:space-y-2 sm:pr-3"
      :class="{ 'cookie-settings-scroll-dark': isDark }"
    >
      <div
        class="flex items-center justify-between gap-2.5 rounded-[12px] border border-border-default bg-surface-2 p-2.5 sm:gap-3 sm:rounded-[14px] sm:p-3"
      >
        <div class="min-w-0">
          <p class="upper text-[13px] font-bold text-text-primary sm:text-sm">
            {{ copy.necessary }}
          </p>
          <p
            class="mt-0.5 text-[11px] leading-4 text-text-secondary sm:mt-1 sm:text-xs sm:leading-5"
          >
            {{ copy.necessaryDescription }}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked="true"
          disabled
          class="relative h-5 w-10 shrink-0 cursor-not-allowed rounded-full border border-accent-primary bg-accent-primary/20 opacity-80 transition-colors duration-200 sm:h-6 sm:w-11"
        >
          <span
            class="absolute left-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-accent-primary transition-transform duration-200 sm:h-4 sm:w-4"
            :class="switchThumbClass(true)"
          />
        </button>
      </div>

      <div
        v-for="option in optionalOptions"
        :key="option.key"
        class="flex items-center justify-between gap-2.5 rounded-[12px] border border-border-default bg-surface-2 p-2.5 transition-colors hover:border-accent-primary/60 sm:gap-3 sm:rounded-[14px] sm:p-3"
      >
        <div class="min-w-0">
          <p class="upper text-[13px] font-bold text-text-primary sm:text-sm">
            {{ option.label }}
          </p>
          <p
            class="mt-0.5 text-[11px] leading-4 text-text-secondary sm:mt-1 sm:text-xs sm:leading-5"
          >
            {{ option.description }}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          :aria-checked="draft[option.key]"
          class="relative h-5 w-10 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary sm:h-6 sm:w-11"
          :class="
            draft[option.key]
              ? 'border-accent-primary bg-accent-primary/20'
              : 'border-border-default bg-surface'
          "
          @click="toggleOption(option.key)"
        >
          <span
            class="absolute left-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-accent-primary transition-transform duration-200 sm:h-4 sm:w-4"
            :class="switchThumbClass(draft[option.key])"
          />
        </button>
      </div>
    </div>

    <template #footer>
      <div class="grid w-full grid-cols-3 gap-1.5 sm:gap-2">
        <BaseButton
          type="button"
          size="sm"
          :full-width="true"
          class="!px-1.5 !text-[11px] sm:!px-3 sm:!text-sm"
          @click="acceptAllCookies"
        >
          {{ copy.accept }}
        </BaseButton>

        <BaseButton
          type="button"
          variant="secondary"
          size="sm"
          :full-width="true"
          class="!px-1.5 !text-[11px] sm:!px-3 sm:!text-sm"
          @click="rejectOptionalCookies"
        >
          {{ copy.reject }}
        </BaseButton>

        <BaseButton
          type="button"
          variant="ghost"
          size="sm"
          :full-width="true"
          class="!px-1.5 !text-[11px] sm:!px-3 sm:!text-sm"
          @click="savePreferences"
        >
          {{ copy.save }}
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.cookie-settings-scroll {
  scrollbar-color: var(--border-muted) transparent;
  scrollbar-width: thin;
}

.cookie-settings-scroll::-webkit-scrollbar {
  width: 8px;
}

.cookie-settings-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.cookie-settings-scroll::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background-color: var(--border-muted);
  background-clip: content-box;
}

.cookie-settings-scroll::-webkit-scrollbar-thumb:hover {
  background-color: var(--accent-primary);
}

.cookie-settings-scroll-dark {
  scrollbar-color: var(--accent-primary) transparent;
}

.cookie-settings-scroll-dark::-webkit-scrollbar-thumb {
  background-color: color-mix(
    in srgb,
    var(--accent-primary) 70%,
    var(--surface-3)
  );
}

.cookie-settings-scroll-dark::-webkit-scrollbar-thumb:hover {
  background-color: var(--accent-hover);
}
</style>
