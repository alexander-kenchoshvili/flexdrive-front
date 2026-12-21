<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale, accountLocalePath } from "~/utils/accountLocale";
import { getAuthErrorMessage } from "~/utils/authErrors";
const route = useRoute();
const locale = computed(() => accountLocale(route.path));
const localPath = (path: string) => accountLocalePath(path, locale.value);
const t = (value: string) => accountText(locale.value, value);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));
const router = useRouter();

definePageMeta({
  alias: ["/en/activate/:token", "/ru/activate/:token"],
  skipCmsLoader: true,
});

const loading = ref(true);
const success = ref(false);
const error = ref<string | null>(null);

useNoindexPage({
  title: t("ანგარიშის აქტივაცია"),
  description: t("ანგარიშის აქტივაციის ტექნიკური გვერდი."),
});

onMounted(async () => {
  const token = route.params.token;

  try {
    await secureFetchRaw("/accounts/activate/", {
      method: "POST",
      body: { token },
      headers: {
        "Content-Type": "application/json",
      },
    });
    success.value = true;

    setTimeout(() => {
      router.push(localPath("/login"));
    }, 2000);
  } catch (e: any) {
    error.value = getAuthErrorMessage(e?.data || e, t("აქტივაცია ვერ შესრულდა. სცადეთ თავიდან."));
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <section
    class="bg-[linear-gradient(135deg,var(--bg-primary)_0%,var(--surface)_46%,var(--section-soft)_100%)] text-text-primary"
  >
    <div
      class="container-fluid flex min-h-[420px] items-start justify-center py-6 sm:py-10 lg:min-h-[560px] lg:py-14 xl:py-16"
    >
      <div
        class="w-full max-w-[460px] rounded-[24px] border border-border-default bg-surface p-4 text-center shadow-[0_26px_70px_-44px_var(--shadow-color)] sm:p-6 lg:p-7"
      >
        <p
          class="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-primary"
        >
          {{ t("ანგარიშის აქტივაცია") }}
        </p>
        <h1
          class="title-under-xs upper mt-2 text-[26px] font-extrabold leading-tight text-text-primary sm:text-[30px]"
        >
          {{ t("ელ.ფოსტის დადასტურება") }}
        </h1>

        <div class="mt-5">
          <p
            v-if="loading"
            class="rounded-[16px] border border-border-default bg-surface-2 px-4 py-3 text-sm font-medium text-text-secondary"
          >
            {{ t("თქვენი ანგარიშის აქტივაცია მიმდინარეობს...") }}
          </p>
          <p
            v-else-if="success"
            class="rounded-[16px] border border-success/20 bg-success/5 px-4 py-3 text-sm font-medium text-success"
          >
            {{ t("ანგარიში წარმატებით გააქტიურდა. მალე გადახვალთ ავტორიზაციაზე...") }}
          </p>
          <div v-else-if="error" class="space-y-4">
            <p
              class="rounded-[16px] border border-error/20 bg-error/5 px-4 py-3 text-sm font-medium text-error"
            >
              {{ t(error ?? "") }}
            </p>
            <NuxtLink
              :to="localPath('/resend-activation')"
              class="inline-flex min-h-11 items-center justify-center rounded-[16px] border border-border-default px-4 py-2 text-sm font-semibold text-accent-primary transition-colors duration-200 hover:border-accent-primary hover:bg-accent-soft hover:text-accent-hover"
            >
              {{ t("ახალი აქტივაციის ბმულის გაგზავნა") }}
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
