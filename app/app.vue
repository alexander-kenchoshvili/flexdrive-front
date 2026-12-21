<script setup lang="ts">
import { computed, provide } from "vue";
import { uiLocaleFromPath, uiLocaleKey, uiText } from "~/utils/uiLocale";
import { storeToRefs } from "pinia";
import { buildOrganizationStructuredData, serializeStructuredData } from "~/utils/structuredData";
import { isBusinessPath } from "~/utils/businessRouting";

const menuStore = useMenu();
const footerStore = useFooter();
const globalStore = useGlobalStore();
const siteSettingsStore = useSiteSettings();
const { footer } = storeToRefs(footerStore);
const { settings } = storeToRefs(siteSettingsStore);
const route = useRoute();
const locale = computed(() => uiLocaleFromPath(route.path));
provide(uiLocaleKey, locale);
const t = (value: string) => uiText(locale.value, value);
const config = useRuntimeConfig();

const isBusiness = computed(() => isBusinessPath(route.path));
if (!isBusiness.value) {
  await Promise.all([menuStore.fetchMenu(), footerStore.fetchFooter()]);
}

const dismissRateLimitError = () => {
  globalStore.setRateLimited(false);
};

const siteUrl = computed(() =>
  String(config.public.siteUrl || "https://localhost:3000").replace(/\/+$/, ""),
);
const siteName = computed(
  () =>
    settings.value?.site_name ||
    config.public.siteName ||
    footer.value?.brand?.name ||
    "FlexDrive",
);
const organizationDescription = computed(
  () =>
    settings.value?.default_seo_description ||
    footer.value?.brand?.description ||
    config.public.defaultSeoDescription ||
    null,
);
const organizationImage = computed(
  () => settings.value?.default_seo_image || config.public.defaultSeoImage || null,
);
const organizationSchema = computed(() => {
  if (!["/", "/contact"].includes(route.path || "/")) {
    return null;
  }

  return buildOrganizationStructuredData({
    siteUrl: siteUrl.value,
    name: siteName.value,
    logo: "/images/brand/flexdrive-logo-v1.svg",
    description: organizationDescription.value,
    image: organizationImage.value,
    email: footer.value?.contact?.email || null,
    phone: footer.value?.contact?.phone || null,
    city: footer.value?.contact?.city || null,
    sameAs: footer.value?.socials?.map((item) => item.url) || [],
  });
});

useHead(() => ({
  script: organizationSchema.value
    ? [
        {
          key: "organization-schema",
          type: "application/ld+json",
          textContent: serializeStructuredData(organizationSchema.value),
        },
      ]
    : [],
}));
</script>

<template>
  <NuxtLoadingIndicator
    color="var(--accent-primary)"
    :height="3"
    :throttle="120"
  />

  <BaseModal
    v-if="!isBusiness"
    :show="globalStore.isRateLimited"
    :title="t('შეცდომა: ძალიან ბევრი მოთხოვნა')"
    @close="dismissRateLimitError"
  >
    <p>
      {{ t("სერვერზე დაფიქსირდა ძალიან ბევრი მოთხოვნა თქვენი მოწყობილობიდან. გთხოვთ, სცადოთ მოგვიანებით, დაახლოებით 1 წუთში.") }}
    </p>

    <template #footer>
      <BaseButton
        type="button"
        size="lg"
        :full-width="true"
        @click="dismissRateLimitError"
      >
        {{ t("გასაგებია") }}
      </BaseButton>
    </template>
  </BaseModal>

  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>

  <CookieConsentBanner v-if="!isBusiness" />
</template>
