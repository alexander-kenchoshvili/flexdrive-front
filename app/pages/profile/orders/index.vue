<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale, accountLocalePath } from "~/utils/accountLocale";
import BaseButton from "~/components/common/BaseButton.vue";
import ProfileOrdersList from "~/components/profile/ProfileOrdersList.vue";
import ProfileOrdersSkeleton from "~/components/profile/ProfileOrdersSkeleton.vue";
import ProfileShell from "~/components/profile/ProfileShell.vue";
import { useCommerceApi } from "~/composables/commerce/useCommerceApi";

definePageMeta({
  alias: ["/en/profile/orders", "/ru/profile/orders"],
  skipCmsLoader: true,
  middleware: "auth-required",
});

const route = useRoute();
const locale = computed(() => accountLocale(route.path));
const localPath = (path: string) => accountLocalePath(path, locale.value);
const t = (value: string) => accountText(locale.value, value);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));
const globalStore = useGlobalStore();
const { getOwnedOrders } = useCommerceApi();

const isClientReady = ref(false);
const pageSize = 10;

const currentPage = computed(() => {
  const raw = Number.parseInt(String(route.query.page || "1"), 10);

  if (Number.isNaN(raw) || raw < 1) {
    return 1;
  }

  return raw;
});

const shouldLoadOrders = computed(
  () =>
    isClientReady.value &&
    globalStore.authResolved &&
    Boolean(globalStore.currentUser),
);

const {
  data: ordersResponse,
  pending,
  error,
  refresh,
} = useAsyncData(
  "profile-orders",
  () => getOwnedOrders(currentPage.value),
  {
    server: false,
    immediate: false,
  },
);

const orders = computed(() => ordersResponse.value?.results || []);
const totalCount = computed(() => ordersResponse.value?.count || 0);
const summary = computed(() => ordersResponse.value?.summary || null);
const totalPages = computed(() =>
  Math.max(1, Math.ceil(totalCount.value / pageSize)),
);
const isInitialLoading = computed(
  () => !shouldLoadOrders.value || (pending.value && !ordersResponse.value),
);
const hasHardLoadError = computed(
  () => !isInitialLoading.value && !ordersResponse.value && Boolean(error.value),
);

watch(
  [shouldLoadOrders, currentPage],
  ([canLoadOrders]) => {
    if (!canLoadOrders) {
      return;
    }

    void refresh();
  },
  { immediate: true },
);

const changePage = async (page: number) => {
  const nextQuery = { ...route.query } as Record<string, string>;

  if (page <= 1) {
    delete nextQuery.page;
  } else {
    nextQuery.page = String(page);
  }

  await navigateTo({
    path: "/profile/orders",
    query: nextQuery,
  });
};

const retryLoad = async () => {
  await refresh();
};

onMounted(() => {
  isClientReady.value = true;
});

useNoindexPage({
  title: t("ჩემი შეკვეთები"),
  description:
    t("გადახედე შეკვეთების ისტორიას და მიმდინარე tracking სტატუსებს FlexDrive-ის პროფილში."),
});
</script>

<template>
  <ProfileShell :locale="locale"
    active-section="orders"
    :title="t('ჩემი შეკვეთები')"
    :eyebrow="t('შეკვეთები')"
    compact-mobile
    :subtitle="t('აქ ნახავ შეკვეთების ისტორიას და თითოეულის მიმდინარე სტატუსს.')"
  >
    <ProfileOrdersSkeleton v-if="isInitialLoading" />

    <section
      v-else-if="hasHardLoadError"
      class="rounded-[24px] border border-error/30 bg-surface p-4 text-sm text-text-secondary shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:rounded-[28px] sm:p-6"
    >
      <p class="text-base font-semibold text-text-primary">
        {{ t("შეკვეთების ისტორიის ჩატვირთვა ვერ მოხერხდა.") }}
      </p>
      <p class="mt-2">
        {{ t("გთხოვ სცადო თავიდან ან მოგვიანებით დაბრუნდე ამ გვერდზე.") }}
      </p>
      <div class="mt-4 flex flex-col gap-3 sm:flex-row">
        <BaseButton type="button" variant="primary" @click="retryLoad">
          {{ t("თავიდან ცდა") }}
        </BaseButton>
        <BaseButton as="nuxt-link" :to="localPath('/')" variant="secondary">
          {{ t("მთავარზე დაბრუნება") }}
        </BaseButton>
      </div>
    </section>

    <ProfileOrdersList :locale="locale"
      v-else
      :orders="orders"
      :summary="summary"
      :current-page="currentPage"
      :total-pages="totalPages"
      :total-count="totalCount"
      @change-page="changePage"
    />
  </ProfileShell>
</template>
