<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale } from "~/utils/accountLocale";
const route = useRoute();
const t = (value: string) => accountText(accountLocale(route.path), value);
const props = withDefaults(
  defineProps<{
    context?: "signin" | "signup";
    disabled?: boolean;
    loading?: boolean;
    redirectTo?: string;
    returnPath?: string;
  }>(),
  {
    context: "signin",
    disabled: false,
    loading: false,
    redirectTo: "/",
    returnPath: "",
  },
);

const emit = defineEmits<{
  error: [message: string];
}>();
</script>

<template>
  <SocialAuthButton
    icon-name="google"
    icon-container-class="bg-white"
    :label="t('Google-ით გაგრძელება')"
    :loading-label="t('Google-ით მიმდინარეობს...')"
    :opening-label="t('Google იხსნება...')"
    start-path="/auth/google/start"
    error-message="Google შესვლის დაწყება ვერ მოხერხდა. სცადეთ თავიდან."
    :requires-secure-browser="true"
    :disabled="props.disabled"
    :loading="props.loading"
    :redirect-to="props.redirectTo"
    :return-path="props.returnPath"
    @error="emit('error', $event)"
  />
</template>
