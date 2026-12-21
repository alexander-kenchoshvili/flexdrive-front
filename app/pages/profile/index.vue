<script setup lang="ts">
import { accountText } from "~/utils/accountCopy";
import { accountLocale, accountLocalePath } from "~/utils/accountLocale";
const route = useRoute();
const locale = computed(() => accountLocale(route.path));
const localPath = (path: string) => accountLocalePath(path, locale.value);
const t = (value: string) => accountText(locale.value, value);
useHead(() => ({ htmlAttrs: { lang: locale.value ?? "ka" } }));
import { translateAuthError } from "~/utils/authErrors";
import { ExclamationTriangleIcon } from "@heroicons/vue/24/outline";
import { toTypedSchema } from "@vee-validate/zod";
import { useForm } from "vee-validate";
import BaseButton from "~/components/common/BaseButton.vue";
import BaseInput from "~/components/common/BaseInput.vue";
import ProfileInfoSection from "~/components/profile/ProfileInfoSection.vue";
import ProfileInfoSkeleton from "~/components/profile/ProfileInfoSkeleton.vue";
import ProfileShell from "~/components/profile/ProfileShell.vue";
import { useAccountApi } from "~/composables/useAccountApi";
import { useAccountValidationSchemas } from "~/composables/useAccountValidationSchemas";
import type {
  AccountProfile,
  AccountProfileUpdatePayload,
} from "~/types/account";

type AccountFieldErrors = Partial<
  Record<keyof AccountProfileUpdatePayload, string>
>;

definePageMeta({
  alias: ["/en/profile", "/ru/profile"],
  skipCmsLoader: true,
  middleware: "auth-required",
});

const globalStore = useGlobalStore();
const { resetState } = useAuth();
const { getProfile, updateProfile, deleteProfile } = useAccountApi();
const { accountProfileSchema } = useAccountValidationSchemas();

const isClientReady = ref(false);
const isEditing = ref(false);
const savePending = ref(false);
const formError = ref<string | null>(null);
const autoEditInitialized = ref(false);
const isDeleteModalOpen = ref(false);
const deletePending = ref(false);
const deleteError = ref<string | null>(null);
const currentPassword = ref("");
const deletePassword = ref("");

const mapProfileToForm = (
  profile: AccountProfile,
): AccountProfileUpdatePayload => ({
  first_name: profile.first_name || "",
  last_name: profile.last_name || "",
  email: profile.email || "",
  phone: profile.phone || "",
  city: profile.city || "",
  address_line: profile.address_line || "",
});

const { defineField, errors, handleSubmit, resetForm, setErrors } =
  useForm<AccountProfileUpdatePayload>({
    validationSchema: toTypedSchema(accountProfileSchema),
    initialValues: {
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      city: "",
      address_line: "",
    },
  });

const [firstName, firstNameAttrs] = defineField("first_name");
const [lastName, lastNameAttrs] = defineField("last_name");
const [email, emailAttrs] = defineField("email");
const [phone, phoneAttrs] = defineField("phone");
const [city, cityAttrs] = defineField("city");
const [addressLine, addressLineAttrs] = defineField("address_line");

const shouldLoadProfile = computed(
  () =>
    isClientReady.value &&
    globalStore.authResolved &&
    Boolean(globalStore.currentUser),
);

const {
  data: profileData,
  pending,
  error,
  refresh,
} = useAsyncData("account-profile", () => getProfile(), {
  server: false,
  immediate: false,
});

const profile = computed(() => profileData.value || null);
const resolvedProfile = computed(() => profile.value as AccountProfile);
const isInitialLoading = computed(
  () => !shouldLoadProfile.value || (pending.value && !profile.value),
);
const hasHardLoadError = computed(
  () => !isInitialLoading.value && !profile.value && Boolean(error.value),
);

const extractFirstErrorMessage = (payload: unknown): string | null => {
  if (!payload) return null;

  if (typeof payload === "string") {
    return payload;
  }

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const nestedMessage = extractFirstErrorMessage(item);
      if (nestedMessage) return nestedMessage;
    }
    return null;
  }

  if (typeof payload === "object") {
    for (const value of Object.values(payload as Record<string, unknown>)) {
      const nestedMessage = extractFirstErrorMessage(value);
      if (nestedMessage) return nestedMessage;
    }
  }

  return null;
};

const extractFieldErrors = (apiError: unknown): AccountFieldErrors => {
  const payload =
    (
      apiError as
        | {
            data?: unknown;
            response?: {
              _data?: unknown;
              data?: unknown;
            };
          }
        | undefined
    )?.data ??
    (
      apiError as
        | {
            response?: {
              _data?: unknown;
              data?: unknown;
            };
          }
        | undefined
    )?.response?._data ??
    (
      apiError as
        | {
            response?: {
              data?: unknown;
            };
          }
        | undefined
    )?.response?.data;

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {};
  }

  const validFields = new Set<keyof AccountProfileUpdatePayload>([
    "first_name",
    "last_name",
    "email",
    "phone",
    "city",
    "address_line",
  ]);

  const nextErrors: AccountFieldErrors = {};

  for (const [key, value] of Object.entries(
    payload as Record<string, unknown>,
  )) {
    if (!validFields.has(key as keyof AccountProfileUpdatePayload)) continue;

    const message = extractFirstErrorMessage(value);
    if (!message) continue;

    nextErrors[key as keyof AccountProfileUpdatePayload] =
      translateAuthError(message);
  }

  return nextErrors;
};

const normalizeApiErrorMessage = (apiError: unknown, fallback: string) => {
  const normalizedError = apiError as
    | {
        data?: unknown;
        response?: {
          _data?: unknown;
          data?: unknown;
        };
        message?: string;
      }
    | undefined;

  return translateAuthError(
    extractFirstErrorMessage(normalizedError?.data) ||
    extractFirstErrorMessage(normalizedError?.response?._data) ||
    extractFirstErrorMessage(normalizedError?.response?.data) ||
    normalizedError?.message,
    fallback,
  );
};

const syncFormWithProfile = (nextProfile: AccountProfile | null) => {
  if (!nextProfile) return;

  resetForm({
    values: mapProfileToForm(nextProfile),
  });
};

const shouldAutoOpenEditMode = (nextProfile: AccountProfile) =>
  !nextProfile.first_name.trim() &&
  !nextProfile.last_name.trim() &&
  !nextProfile.phone.trim() &&
  !nextProfile.city.trim() &&
  !nextProfile.address_line.trim();

watch(
  profile,
  (nextProfile) => {
    syncFormWithProfile(nextProfile);

    if (!nextProfile || autoEditInitialized.value) {
      return;
    }

    if (shouldAutoOpenEditMode(nextProfile)) {
      isEditing.value = true;
    }

    autoEditInitialized.value = true;
  },
  { immediate: true },
);

watch(
  shouldLoadProfile,
  (canLoadProfile) => {
    if (!canLoadProfile) {
      return;
    }

    void refresh();
  },
  { immediate: true },
);

const openEditMode = () => {
  if (!profile.value) return;
  formError.value = null;
  setErrors({});
  syncFormWithProfile(profile.value);
  isEditing.value = true;
};

const closeEditMode = () => {
  formError.value = null;
  setErrors({});
  syncFormWithProfile(profile.value);
  isEditing.value = false;
};

const openDeleteModal = () => {
  deleteError.value = null;
  isDeleteModalOpen.value = true;
};

const closeDeleteModal = () => {
  if (deletePending.value) return;

  deleteError.value = null;
  isDeleteModalOpen.value = false;
};

const retryLoad = async () => {
  await refresh();
};

onMounted(() => {
  isClientReady.value = true;
});

const submitProfileForm = handleSubmit(async (submittedValues) => {
  if (savePending.value) return;

  formError.value = null;
  setErrors({});
  savePending.value = true;

  try {
    const updatedProfile = await updateProfile({
      first_name: submittedValues.first_name.trim(),
      last_name: submittedValues.last_name.trim(),
      email: submittedValues.email.trim(),
      phone: submittedValues.phone.trim(),
      city: submittedValues.city.trim(),
      address_line: submittedValues.address_line.trim(),
      ...(submittedValues.email.trim() !== profile.value?.email
        ? { current_password: currentPassword.value }
        : {}),
    }, { locale: locale.value });

    profileData.value = updatedProfile;

    if (globalStore.currentUser) {
      globalStore.currentUser = {
        ...globalStore.currentUser,
        email: updatedProfile.email,
      };
    }

    syncFormWithProfile(updatedProfile);
    currentPassword.value = "";
    isEditing.value = false;
  } catch (submitError) {
    const nextFieldErrors = extractFieldErrors(submitError);
    setErrors(nextFieldErrors);

    if (!Object.keys(nextFieldErrors).length) {
      formError.value = normalizeApiErrorMessage(
        submitError,
        t("პროფილის განახლება ვერ მოხერხდა. გთხოვ სცადო ხელახლა."),
      );
    }
  } finally {
    savePending.value = false;
  }
});

const deleteAccount = async () => {
  if (deletePending.value) return;

  deleteError.value = null;
  deletePending.value = true;

  try {
    await deleteProfile(deletePassword.value);
    resetState();
    isDeleteModalOpen.value = false;
    deletePassword.value = "";
    await navigateTo("/");
  } catch (deleteAccountError) {
    deleteError.value = normalizeApiErrorMessage(
      deleteAccountError,
      t("ანგარიშის გაუქმება ვერ მოხერხდა. გთხოვ სცადო ხელახლა."),
    );
  } finally {
    deletePending.value = false;
  }
};

useNoindexPage({
  title: t("პროფილი"),
  description:
    t("მართე პირადი ინფორმაცია და ძირითადი მიწოდების მისამართი FlexDrive-ის პროფილის გვერდიდან."),
});
</script>

<template>
  <ProfileShell :locale="locale"
    active-section="info"
    :title="t('ანგარიშის ინფორმაცია')"
    :eyebrow="t('ანგარიში')"
    compact-mobile
    :subtitle="t('აქ შეგიძლია შეცვალო პირადი და ძირითადი მიწოდების ინფორმაცია.')"
  >
    <ProfileInfoSkeleton v-if="isInitialLoading" />

    <section
      v-else-if="hasHardLoadError"
      class="rounded-[24px] border border-error/30 bg-surface p-4 text-sm text-text-secondary shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:rounded-[28px] sm:p-6"
    >
      <p class="text-base font-semibold text-text-primary">
        {{ t("პროფილის მონაცემების ჩატვირთვა ვერ მოხერხდა.") }}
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

    <template v-else>
      <p
        v-if="profile?.pending_email"
        class="mb-4 rounded-[18px] border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-text-secondary"
      >
        {{ t("ელფოსტის ცვლილება ელოდება დადასტურებას:") }} {{ profile.pending_email }}
      </p>

      <ProfileInfoSection :locale="locale" v-if="!isEditing" :profile="resolvedProfile">
        <template #action>
          <BaseButton
            type="button"
            variant="accent-outline"
            class="px-4 py-2.5 sm:px-5 sm:py-3"
            @click="openEditMode"
          >
            {{ t("რედაქტირება") }}
          </BaseButton>
        </template>
      </ProfileInfoSection>

      <section
        v-else
        class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:rounded-[28px] sm:p-6 md:p-7"
      >
        <div
          class="border-b border-border-default pb-4 sm:pb-6"
        >
          <div class="max-w-2xl">
            <p
              class="text-xs font-semibold uppercase tracking-[0.14em] text-accent-primary"
            >
              {{ t("ანგარიშის ინფორმაცია") }}
            </p>
            <h2
              class="title-under-xs mt-2 text-[24px] font-extrabold leading-tight text-text-primary sm:text-[28px]"
            >
              {{ t("მონაცემების რედაქტირება") }}
            </h2>
            <p
              class="subtitle-under-xs mt-2 text-sm leading-6 text-text-secondary sm:mt-3 sm:leading-7"
            >
              {{ t("შეცვალე ის მონაცემები, რომლებიც პროფილში და მიწოდების დეტალებში უნდა გამოჩნდეს.") }}
            </p>
          </div>

        </div>

        <div
          v-if="formError"
          class="mt-4 rounded-[18px] border border-error/30 bg-error/10 px-3 py-2.5 text-sm text-error sm:mt-6 sm:rounded-[20px] sm:px-4 sm:py-3"
        >
          {{ t(formError ?? "") }}
        </div>

        <form
          class="mt-4 space-y-4 sm:mt-6 sm:space-y-6"
          novalidate
          @submit.prevent="submitProfileForm"
        >
          <div class="grid gap-3 sm:gap-4 md:grid-cols-2">
            <BaseInput
              v-model="firstName"
              v-bind="firstNameAttrs"
              :label="t('სახელი *')"
              autocomplete="given-name"
              :placeholder="t('შეიყვანე სახელი')"
              :error="errors.first_name ? t(errors.first_name) : undefined"
              :disabled="savePending"
            />

            <BaseInput
              v-if="email.trim() !== profile?.email"
              v-model="currentPassword"
              :label="t('მიმდინარე პაროლი')"
              type="password"
              autocomplete="current-password"
              :placeholder="t('დაადასტურე ელფოსტის ცვლილება')"
              :error="errors.current_password ? t(errors.current_password) : undefined"
              :disabled="savePending"
            />

            <BaseInput
              v-model="lastName"
              v-bind="lastNameAttrs"
              :label="t('გვარი *')"
              autocomplete="family-name"
              :placeholder="t('შეიყვანე გვარი')"
              :error="errors.last_name ? t(errors.last_name) : undefined"
              :disabled="savePending"
            />

            <BaseInput
              v-model="email"
              v-bind="emailAttrs"
              :label="t('ელფოსტა *')"
              type="email"
              autocomplete="email"
              placeholder="name@example.com"
              :error="errors.email ? t(errors.email) : undefined"
              :disabled="savePending"
            />

            <BaseInput
              v-model="phone"
              v-bind="phoneAttrs"
              :label="t('ტელეფონი *')"
              type="tel"
              autocomplete="tel"
              :placeholder="t('შეიყვანე ნომერი')"
              :error="errors.phone ? t(errors.phone) : undefined"
              :disabled="savePending"
            />

            <BaseInput
              v-model="city"
              v-bind="cityAttrs"
              :label="t('ქალაქი *')"
              autocomplete="address-level2"
              :placeholder="t('მაგალითად: თბილისი')"
              :error="errors.city ? t(errors.city) : undefined"
              :disabled="savePending"
            />

            <BaseInput
              v-model="addressLine"
              v-bind="addressLineAttrs"
              class="md:col-span-2"
              :label="t('მისამართი *')"
              autocomplete="street-address"
              :placeholder="t('ქუჩა, ნომერი, ბინა')"
              :error="errors.address_line ? t(errors.address_line) : undefined"
              :disabled="savePending"
            />
          </div>

          <div class="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <BaseButton
              type="button"
              variant="secondary"
              class="px-4 py-2.5 sm:px-6 sm:py-3"
              :disabled="savePending"
              @click="closeEditMode"
            >
              {{ t("ცვლილებების გაუქმება") }}
            </BaseButton>
            <BaseButton
              type="submit"
              variant="primary"
              class="px-4 py-2.5 sm:px-6 sm:py-3"
              :loading="savePending"
              :disabled="savePending"
            >
              {{ t("შენახვა") }}
            </BaseButton>
          </div>
        </form>
      </section>

      <section
        class="mt-4 rounded-[24px] border border-error/25 bg-[linear-gradient(180deg,rgba(239,68,68,0.06)_0%,rgba(239,68,68,0.02)_100%)] p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:mt-6 sm:rounded-[28px] sm:p-6 md:p-7"
      >
        <div
          class="flex flex-col gap-3 border-b border-border-default pb-4 sm:flex-row sm:items-start sm:justify-between sm:gap-5 sm:pb-6"
        >
          <div class="max-w-2xl">
            <p
              class="text-xs font-semibold uppercase tracking-[0.14em] text-error"
            >
              {{ t("საფრთხის ზონა") }}
            </p>
            <h2
              class="title-under-xs mt-2 text-[24px] font-extrabold leading-tight text-text-primary sm:text-[28px]"
            >
              {{ t("ანგარიშის გაუქმება") }}
            </h2>
            <p
              class="subtitle-under-xs mt-2 text-sm leading-6 text-text-secondary sm:mt-3 sm:leading-7"
            >
              {{ t("თუ პროფილი აღარ გჭირდება, შეგიძლია სრულად გააუქმო ანგარიში. ეს მოქმედება შეუქცევადია.") }}
            </p>
          </div>

          <BaseButton
            type="button"
            variant="danger"
            class="px-4 py-2.5 sm:px-5 sm:py-3"
            @click="openDeleteModal"
          >
            {{ t("ანგარიშის გაუქმება") }}
          </BaseButton>
        </div>

        <div
          class="mt-4 flex items-center gap-3 text-sm leading-6 text-text-secondary sm:mt-5 sm:leading-7"
        >
          <span
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-error/20 bg-error/10 text-error sm:h-11 sm:w-11"
          >
            <ExclamationTriangleIcon class="h-5 w-5" aria-hidden="true" />
          </span>

          <p>
            {{ t("ანგარიშის გაუქმების შემდეგ პროფილი, შენახული მონაცემები და პირადი სივრცე აღარ იქნება ხელმისაწვდომი.") }}
          </p>
        </div>
      </section>
    </template>
  </ProfileShell>

  <BaseModal
    :show="isDeleteModalOpen"
    :title="t('ანგარიშის გაუქმება')"
    @close="closeDeleteModal"
  >
    <div class="flex flex-col gap-4">
      <div
        class="flex items-start gap-3 rounded-[20px] border border-error/20 bg-error/5 px-4 py-4"
      >
        <span
          class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-error/20 bg-error/10 text-error"
        >
          <ExclamationTriangleIcon class="h-5 w-5" aria-hidden="true" />
        </span>

        <div>
          <p class="text-sm font-semibold text-text-primary">
            {{ t("დარწმუნებული ხარ, რომ ანგარიშის გაუქმება გინდა?") }}
          </p>
          <p class="mt-2 text-sm leading-7 text-text-secondary">
            {{ t("ეს მოქმედება შეუქცევადია და პროფილის მონაცემებს ვეღარ აღადგენ.") }}
          </p>
        </div>
      </div>

      <p
        v-if="deleteError"
        class="rounded-[18px] border border-error/20 bg-error/5 px-4 py-3 text-sm text-error"
      >
        {{ t(deleteError ?? "") }}
      </p>

      <BaseInput
        v-model="deletePassword"
        :label="t('მიმდინარე პაროლი')"
        type="password"
        autocomplete="current-password"
        :placeholder="t('შეიყვანე პაროლი')"
        :disabled="deletePending"
      />
    </div>

    <template #footer>
      <BaseButton
        type="button"
        variant="secondary"
        size="lg"
        :disabled="deletePending"
        @click="closeDeleteModal"
      >
        {{ t("დაბრუნება") }}
      </BaseButton>
      <BaseButton
        type="button"
        variant="danger"
        size="lg"
        :loading="deletePending"
        :disabled="deletePending"
        @click="deleteAccount"
      >
        {{ t("ანგარიშის გაუქმება") }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
