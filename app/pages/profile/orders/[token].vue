<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale, accountLocalePath } from "~/utils/accountLocale";
import BaseButton from "~/components/common/BaseButton.vue";
import ProfileOrderDetail from "~/components/profile/ProfileOrderDetail.vue";
import ProfileOrderDetailSkeleton from "~/components/profile/ProfileOrderDetailSkeleton.vue";
import ProfileShell from "~/components/profile/ProfileShell.vue";
import { useCommerceApi } from "~/composables/commerce/useCommerceApi";
import type { CommerceOrderSummary } from "~/types/commerce";

definePageMeta({
  alias: ["/en/profile/orders/:token", "/ru/profile/orders/:token"],
  skipCmsLoader: true,
  middleware: "auth-required",
  key: (route) => route.fullPath,
});

const route = useRoute();
const locale = computed(() => accountLocale(route.path));
const localPath = (path: string) => accountLocalePath(path, locale.value);
const t = (value: string) => accountText(locale.value, value);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));
const globalStore = useGlobalStore();
const { getOwnedOrderDetail } = useCommerceApi();

const isClientReady = ref(false);
const token = computed(() => String(route.params.token || ""));
const shouldLoadOrder = computed(
  () =>
    isClientReady.value &&
    globalStore.authResolved &&
    Boolean(globalStore.currentUser) &&
    Boolean(token.value),
);

const {
  data: orderData,
  pending,
  error,
  refresh,
} = useAsyncData(
  "profile-order-detail",
  () => getOwnedOrderDetail(token.value),
  {
    server: false,
    immediate: false,
  },
);

const order = computed(() => orderData.value || null);
const resolvedOrder = computed(() => order.value as CommerceOrderSummary);
const isInitialLoading = computed(
  () => !shouldLoadOrder.value || (pending.value && !order.value),
);
const hasHardLoadError = computed(
  () => !isInitialLoading.value && !order.value && Boolean(error.value),
);

watch(
  [shouldLoadOrder, token],
  ([canLoadOrder]) => {
    if (!canLoadOrder) {
      return;
    }

    void refresh();
  },
  { immediate: true },
);

const retryLoad = async () => {
  await refresh();
};

onMounted(() => {
  isClientReady.value = true;
});

useNoindexPage({
  title: t("შეკვეთის დეტალი"),
  description:
    t("იხილე შეკვეთის დეტალები და მიმდინარე tracking სტატუსი FlexDrive-ის პროფილის გვერდიდან."),
});
</script>

<template>
  <ProfileShell :locale="locale"
    active-section="orders"
    :title="t('შეკვეთის დეტალი')"
    :eyebrow="t('სტატუსი')"
    compact-mobile
    :subtitle="t('აქ ჩანს კონკრეტული შეკვეთის დეტალები, მიწოდების ინფორმაცია და მიმდინარე ეტაპი.')"
  >
    <ProfileOrderDetailSkeleton v-if="isInitialLoading" />

    <section
      v-else-if="hasHardLoadError"
      class="rounded-[24px] border border-error/30 bg-surface p-4 text-sm text-text-secondary shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:rounded-[28px] sm:p-6"
    >
      <p class="text-base font-semibold text-text-primary">
        {{ t("შეკვეთის დეტალების ჩატვირთვა ვერ მოხერხდა.") }}
      </p>
      <p class="mt-2">
        {{ t("ეს შეკვეთა ვერ მოიძებნა ან ამ ანგარიშს არ ეკუთვნის.") }}
      </p>
      <div class="mt-4 flex flex-col gap-3 sm:flex-row">
        <BaseButton type="button" variant="primary" @click="retryLoad">
          {{ t("თავიდან ცდა") }}
        </BaseButton>
        <BaseButton as="nuxt-link" :to="localPath('/profile/orders')" variant="secondary">
          {{ t("შეკვეთების სიაში დაბრუნება") }}
        </BaseButton>
      </div>
    </section>

    <ProfileOrderDetail :locale="locale" v-else :order="resolvedOrder" />
  </ProfileShell>
</template>
