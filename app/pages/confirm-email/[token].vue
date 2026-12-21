<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale, accountLocalePath } from "~/utils/accountLocale";
definePageMeta({
  alias: ["/en/confirm-email/:token", "/ru/confirm-email/:token"],
  skipCmsLoader: true,
});

const route = useRoute();
const locale = computed(() => accountLocale(route.path));
const localPath = (path: string) => accountLocalePath(path, locale.value);
const t = (value: string) => accountText(locale.value, value);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));
const { confirmEmailChange } = useAccountApi();
const pending = ref(true);
const succeeded = ref(false);

onMounted(async () => {
  try {
    await confirmEmailChange(String(route.params.token || ""));
    succeeded.value = true;
  } finally {
    pending.value = false;
  }
});

useNoindexPage({ title: t("ელფოსტის დადასტურება") });
</script>

<template>
  <main class="mx-auto flex min-h-[60vh] max-w-xl items-center px-4 py-12">
    <section class="w-full rounded-[24px] border border-border-default bg-surface p-6 text-center">
      <p v-if="pending">{{ t("მოწმდება...") }}</p>
      <p v-else-if="succeeded" class="text-text-primary">
        {{ t("ელფოსტა წარმატებით შეიცვალა. უსაფრთხოებისთვის თავიდან შედი ანგარიშში.") }}
      </p>
      <p v-else class="text-error">{{ t("ბმული არასწორია ან ვადა გაუვიდა.") }}</p>
      <BaseButton as="nuxt-link" :to="localPath('/login')" class="mt-5">{{ t("შესვლა") }}</BaseButton>
    </section>
  </main>
</template>
