<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale, accountLocalePath } from "~/utils/accountLocale";
const route = useRoute();
const locale = computed(() => accountLocale(route.path));
const localPath = (path: string) => accountLocalePath(path, locale.value);
const t = (value: string) => accountText(locale.value, value);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));
import { getAuthErrorMessage } from "~/utils/authErrors";
import { toTypedSchema } from "@vee-validate/zod";
import { useForm } from "vee-validate";

definePageMeta({
  alias: ["/en/resend-activation", "/ru/resend-activation"],
  skipCmsLoader: true,
});

const { executeRecaptcha } = useRecaptcha();
const { resendActivationSchema } = useAuthValidationSchemas();

const loading = ref(false);
const message = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

useNoindexPage({
  title: t("აქტივაციის ბმულის თავიდან გაგზავნა"),
  description: t("აქტივაციის ბმულის თავიდან გაგზავნის ტექნიკური გვერდი."),
});

const { defineField, errors, handleSubmit, setFieldError } = useForm({
  validationSchema: toTypedSchema(resendActivationSchema),
  initialValues: {
    email: "",
  },
});

const [email, emailAttrs] = defineField("email");

const resendActivation = handleSubmit(async (values) => {
  loading.value = true;
  message.value = null;
  errorMessage.value = null;

  try {
    const recaptchaToken = await executeRecaptcha("resend_activation");
    const response = await secureFetchRaw<{ message?: string }>(
      "/accounts/activate/resend/",
      {
        method: "POST",
        body: {
          email: values.email,
          recaptcha_token: recaptchaToken,
          ...(locale.value ? { locale: locale.value } : {}),
        },
      },
    );

    message.value =
      response?.message ||
      t("თუ ეს ელფოსტა სისტემაში არსებობს და ანგარიში ჯერ არ არის გააქტიურებული, ახალი აქტივაციის ბმული გაიგზავნა.");
  } catch (error: any) {
    const emailFieldError = error?.data?.email ? getAuthErrorMessage(error.data.email) : null;
    if (emailFieldError) {
      setFieldError("email", emailFieldError);
    }

    errorMessage.value = getAuthErrorMessage(error?.data || error);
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
      <form
        class="w-full max-w-[460px] rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_26px_70px_-44px_var(--shadow-color)] sm:p-6 lg:p-7"
        novalidate
        @submit.prevent="resendActivation"
      >
        <div class="mb-5 text-center sm:mb-6">
          <p
            class="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-primary"
          >
            {{ t("აქტივაციის ბმული") }}
          </p>
          <h1
            class="title-under-xs upper mt-2 text-[26px] font-extrabold leading-tight text-text-primary sm:text-[30px]"
          >
            {{ t("ბმულის თავიდან გაგზავნა") }}
          </h1>
          <p
            class="subtitle-under-xs mt-2 text-sm leading-6 text-text-secondary"
          >
            {{ t("მიუთითე ელ.ფოსტა და ახალ აქტივაციის ბმულს გამოგიგზავნით.") }}
          </p>
        </div>

        <BaseInput
          v-model="email"
          class="mb-3 sm:mb-4"
          v-bind="emailAttrs"
          :label="t('ელ.ფოსტა')"
          type="email"
          autocomplete="email"
          placeholder="you@example.com"
          :error="errors.email ? t(errors.email) : undefined"
          :disabled="loading"
        />

        <BaseButton
          type="submit"
          :full-width="true"
          class="mt-2 rounded-[16px]"
          :disabled="loading"
        >
          {{ loading ? t("იგზავნება...") : t("ბმულის გაგზავნა") }}
        </BaseButton>

        <p
          v-if="message"
          class="mt-4 rounded-[16px] border border-success/20 bg-success/5 px-4 py-3 text-sm font-medium text-success"
        >
          {{ t(message ?? "") }}
        </p>
        <p
          v-if="errorMessage"
          class="mt-4 rounded-[16px] border border-error/20 bg-error/5 px-4 py-3 text-sm font-medium text-error"
        >
          {{ t(errorMessage ?? "") }}
        </p>

        <div
          class="mt-5 flex items-center justify-center border-t border-border-default pt-4 text-sm"
        >
          <NuxtLink
            :to="localPath('/login')"
            class="font-semibold text-accent-primary transition-colors duration-200 hover:text-accent-hover"
          >
            {{ t("დაბრუნება ავტორიზაციაზე") }}
          </NuxtLink>
        </div>
      </form>
    </div>
  </section>
</template>
