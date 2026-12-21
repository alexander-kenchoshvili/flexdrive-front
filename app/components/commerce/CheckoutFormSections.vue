<script setup lang="ts">
import { presentError, uiText } from "~/utils/uiLocale";
import { supportLocalePath } from "~/utils/supportLocale";
import type { HomeLocale } from "~/utils/homeCopy";
import { commerceText } from "~/utils/commerceCopy";
import BaseInput from "~/components/common/BaseInput.vue";
import BaseSelect, {
  type BaseSelectOption,
} from "~/components/common/BaseSelect.vue";
import BaseTextarea from "~/components/common/BaseTextarea.vue";
import CheckoutDeliveryOptions from "~/components/commerce/CheckoutDeliveryOptions.vue";
import type { CommerceDeliveryOption, DeliveryServiceSlug,
  CheckoutBuyerType,
  CheckoutPaymentMethod } from "~/types/commerce";
import CheckoutPaymentMethodCard from "~/components/commerce/CheckoutPaymentMethodCard.vue";
import CheckoutCredoPaymentMethods from "~/components/commerce/CheckoutCredoPaymentMethods.vue";
import CheckoutSectionHeader from "~/components/commerce/CheckoutSectionHeader.vue";
import {
  CHECKOUT_CASH_ON_DELIVERY_ENABLED,
  type CheckoutFieldErrors,
} from "~/composables/commerce/useCheckoutForm";


const props = defineProps<{
    locale?: HomeLocale;
  disabled?: boolean;
  cardPaymentEnabled?: boolean;
  credoPaymentEnabled?: boolean;
  credoPaymentLoading?: boolean;
  credoAmountEligible?: boolean;
  credoMinimumLabel?: string;
  credoShortfallLabel?: string | null;
  credoQuoteReady?: boolean;
  credoSelectionReset?: boolean;
  cardPaymentLoading?: boolean;
  errors: CheckoutFieldErrors;
  personalNumberAttrs?: Record<string, unknown>;
  companyNameAttrs?: Record<string, unknown>;
  companyIdentificationCodeAttrs?: Record<string, unknown>;
  firstNameAttrs?: Record<string, unknown>;
  lastNameAttrs?: Record<string, unknown>;
  emailAttrs?: Record<string, unknown>;
  phoneAttrs?: Record<string, unknown>;
  addressLineAttrs?: Record<string, unknown>;
  noteAttrs?: Record<string, unknown>;
  deliveryRegionOptions: BaseSelectOption[];
  deliveryCityOptions: BaseSelectOption[];
  deliveryRegionsPending?: boolean;
  deliveryCitiesPending?: boolean;
  deliveryLocationsError?: string | null;
  deliveryOptions?: CommerceDeliveryOption[];
  deliveryPending?: boolean;
}>();
const t = (value: string) => uiText(props.locale, commerceText(props.locale, value));
const localizePlaceOptions = (options: BaseSelectOption[]) => options.map((option) => ({
  ...option,
  label: t(option.label),
}));
const regionOptions = computed(() => localizePlaceOptions(props.deliveryRegionOptions));
const cityOptions = computed(() => localizePlaceOptions(props.deliveryCityOptions));
const showError = (value?: string) => presentError(props.locale, value, value ? t(value) : "", true) || undefined;


const buyerType = defineModel<CheckoutBuyerType>("buyerType", {
  required: true,
});
const personalNumber = defineModel<string>("personalNumber", { required: true });
const companyName = defineModel<string>("companyName", { required: true });
const companyIsVatRegistered = defineModel<boolean | null>("companyIsVatRegistered", { required: true });
const companyIdentificationCode = defineModel<string>(
  "companyIdentificationCode",
  { required: true },
);
const firstName = defineModel<string>("firstName", { required: true });
const lastName = defineModel<string>("lastName", { required: true });
const email = defineModel<string>("email", { required: true });
const phone = defineModel<string>("phone", { required: true });
const deliveryRegionId = defineModel<number | null>("deliveryRegionId", {
  required: true,
});
const deliveryCityId = defineModel<number | null>("deliveryCityId", { required: true });
const deliveryServiceSlug = defineModel<DeliveryServiceSlug>("deliveryServiceSlug", { default: "standard" });
const addressLine = defineModel<string>("addressLine", { required: true });
const note = defineModel<string>("note", { required: true });
const termsAccepted = defineModel<boolean>("termsAccepted", { required: true });
const paymentMethod = defineModel<CheckoutPaymentMethod>("paymentMethod", {
  required: true,
});

const emit = defineEmits<{
  selectPaymentMethod: [method: CheckoutPaymentMethod];
  retryDeliveryLocations: [];
}>();

const buyerTypeOptions = computed<Array<{
  value: CheckoutBuyerType;
  title: string;
  description: string;
}>>(() => [
  {
    value: "individual",
    title: t("ფიზიკური პირი"),
    description: t("შეკვეთა გაფორმდება პირად საკონტაქტო მონაცემებზე."),
  },
  {
    value: "legal_entity",
    title: t("იურიდიული პირი"),
    description: t("შეკვეთას დაემატება კომპანიის რეკვიზიტები."),
  },
]);

const isLegalBuyer = computed(() => buyerType.value === "legal_entity");
const firstNameLabel = computed(() =>
  isLegalBuyer.value ? t("საკონტაქტო პირის სახელი *") : t("სახელი *"),
);
const lastNameLabel = computed(() =>
  isLegalBuyer.value ? t("საკონტაქტო პირის გვარი *") : t("გვარი *"),
);

</script>

<template>
  <section
    class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
  >
    <CheckoutSectionHeader :step="1" :title="t('მყიდველის ინფორმაცია')" />

    <div
      data-checkout-field="buyer_type"
      class="mt-4 grid gap-3 sm:mt-6 sm:gap-4 md:grid-cols-2"
    >
      <label
        v-for="option in buyerTypeOptions"
        :key="option.value"
        class="flex min-w-0 cursor-pointer items-start gap-3 rounded-[18px] border p-3 text-left transition-colors duration-200 sm:gap-4 sm:rounded-[20px] sm:p-5"
        :class="[
          buyerType === option.value
            ? 'border-accent-primary bg-accent-primary/8 shadow-[0_18px_44px_-34px_rgba(255,107,53,0.4)]'
            : 'border-border-default bg-surface-2 hover:border-accent-primary/60 hover:bg-surface',
          disabled ? 'cursor-not-allowed opacity-70' : '',
          errors.buyer_type ? 'border-error/40' : '',
        ]"
      >
        <input
          v-model="buyerType"
          type="radio"
          name="buyer_type"
          class="mt-1 h-4 w-4 shrink-0 border-border-default bg-surface text-accent-primary accent-accent-primary focus:ring-0 focus:ring-offset-0 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
          :value="option.value"
          :disabled="disabled"
        />

        <span class="min-w-0">
          <span class="block text-sm font-semibold text-text-primary">
            {{ option.title }}
          </span>
          <span class="checkout-buyer-description mt-1 block text-xs leading-5 text-text-secondary sm:text-sm sm:leading-6">
            {{ option.description }}
          </span>
        </span>
      </label>
    </div>

    <p v-if="errors.buyer_type" class="mt-3 text-sm text-error">
      {{ showError(errors.buyer_type) }}
    </p>

    <div
      v-if="isLegalBuyer"
      class="mt-4 grid gap-3 rounded-[20px] border border-border-default bg-surface-2 p-3 sm:mt-6 sm:gap-4 sm:p-4 md:grid-cols-2"
    >
      <BaseInput
        v-model="companyName"
        v-bind="companyNameAttrs"
        name="company_name"
        data-checkout-field="company_name"
        :label="t('კომპანიის დასახელება *')"
        autocomplete="organization"
        :placeholder="t('მაგალითად: შპს ფლექსდრაივი')"
        :error="showError(errors.company_name)"
        :disabled="disabled"
        required
      />

      <BaseInput
        v-model="companyIdentificationCode"
        v-bind="companyIdentificationCodeAttrs"
        name="company_identification_code"
        data-checkout-field="company_identification_code"
        :label="t('საიდენტიფიკაციო კოდი *')"
        inputmode="numeric"
        maxlength="9"
        :placeholder="t('9-ნიშნა კოდი')"
        :error="showError(errors.company_identification_code)"
        :disabled="disabled"
        required
      />
      <fieldset
        data-checkout-field="company_is_vat_registered"
        class="min-w-0 md:col-span-2"
        :disabled="disabled"
        :aria-describedby="errors.company_is_vat_registered ? 'company-vat-error' : undefined"
      >
        <legend class="text-sm font-medium leading-6 text-text-primary">
          {{ t("კომპანია დღგ-ის გადამხდელია?") }} <span aria-hidden="true">*</span>
        </legend>
        <div class="mt-2 flex flex-wrap gap-3">
          <label
            v-for="option in [{ value: true, label: t('დიახ') }, { value: false, label: t('არა') }]"
            :key="option.label"
            class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-2 text-sm text-text-primary transition-colors"
            :class="[
              companyIsVatRegistered === option.value ? 'border-accent-primary bg-surface' : 'border-border-default bg-surface hover:border-accent-primary/60',
              errors.company_is_vat_registered ? 'border-error' : '',
              disabled ? 'cursor-not-allowed opacity-70' : '',
            ]"
          >
            <input
              v-model="companyIsVatRegistered"
              type="radio"
              name="company_is_vat_registered"
              :value="option.value"
              :aria-invalid="Boolean(errors.company_is_vat_registered)"
              :aria-describedby="errors.company_is_vat_registered ? 'company-vat-error' : undefined"
              class="h-4 w-4 shrink-0 border-border-default bg-surface text-accent-primary accent-accent-primary focus:ring-0 focus:ring-offset-0 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
              required
            />
            {{ option.label }}
          </label>
        </div>
        <p v-if="errors.company_is_vat_registered" id="company-vat-error" class="mt-2 text-sm text-error">
          {{ showError(errors.company_is_vat_registered) }}
        </p>
      </fieldset>
    </div>

    <div class="mt-4 grid gap-3 sm:mt-6 sm:gap-4 md:grid-cols-2">
      <BaseInput
        v-model="firstName"
        v-bind="firstNameAttrs"
        name="first_name"
        data-checkout-field="first_name"
        :label="firstNameLabel"
        autocomplete="given-name"
        :placeholder="t('შეიყვანე სახელი')"
        :error="showError(errors.first_name)"
        :disabled="disabled"
        required
      />

      <BaseInput
        v-model="lastName"
        v-bind="lastNameAttrs"
        name="last_name"
        data-checkout-field="last_name"
        :label="lastNameLabel"
        autocomplete="family-name"
        :placeholder="t('შეიყვანე გვარი')"
        :error="showError(errors.last_name)"
        :disabled="disabled"
        required
      />

      <BaseInput
        v-if="!isLegalBuyer"
        v-model="personalNumber"
        v-bind="personalNumberAttrs"
        name="personal_number"
        data-checkout-field="personal_number"
        :label="t('პირადი ნომერი *')"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        maxlength="11"
        :placeholder="t('11-ნიშნა პირადი ნომერი')"
        :hint="t('პირადი ნომერი გვჭირდება ტრანსპორტირების ზედნადების მოსამზადებლად.')"
        :error="showError(errors.personal_number)"
        :disabled="disabled"
        required
      />

      <BaseInput
        v-model="email"
        v-bind="emailAttrs"
        name="email"
        data-checkout-field="email"
        :label="t('ელფოსტა (არასავალდებულო)')"
        type="email"
        autocomplete="email"
        placeholder="name@example.com"
        :error="showError(errors.email)"
        :disabled="disabled"
      />

      <BaseInput
        v-model="phone"
        v-bind="phoneAttrs"
        name="phone"
        data-checkout-field="phone"
        :label="t('ტელეფონის ნომერი *')"
        type="tel"
        autocomplete="tel"
        inputmode="tel"
        placeholder="555 12 34 56"
        :hint="t('ფორმატი: 555 12 34 56 ან +995 555 12 34 56')"
        :error="showError(errors.phone)"
        :disabled="disabled"
        required
      />
    </div>
  </section>

  <section
    class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
  >
    <CheckoutSectionHeader :step="2" :title="t('მიწოდების მისამართი')" />
    <p class="checkout-copy mt-4 text-sm leading-6 text-text-secondary sm:mt-6">
      {{ t("აირჩიე რეგიონი და ქალაქი ან სოფელი, შემდეგ მიუთითე სრული მისამართი.") }}
    </p>

    <div class="mt-4 grid gap-3 sm:mt-6 sm:gap-4 md:grid-cols-2">
      <div data-checkout-field="delivery_region_id">
        <BaseSelect
          v-model="deliveryRegionId"
          name="delivery_region_id"
          :label="t('რეგიონი *')"
          :options="regionOptions"
          :placeholder="deliveryRegionsPending ? t('იტვირთება...') : t('აირჩიე რეგიონი')"
          :empty-text="deliveryRegionsPending ? t('იტვირთება...') : t('რეგიონები ვერ მოიძებნა')"
          :error="showError(errors.delivery_region_id)"
          :disabled="disabled || deliveryRegionsPending"
          searchable
          :search-placeholder="t('მოძებნე რეგიონი')"
        />
      </div>

      <div data-checkout-field="delivery_city_id" class="min-w-0">
        <BaseSelect
          v-model="deliveryCityId"
          name="delivery_city_id"
          :label="t('ქალაქი / სოფელი *')"
          :options="cityOptions"
          :placeholder="!deliveryRegionId ? t('ჯერ აირჩიე რეგიონი') : deliveryCitiesPending ? t('იტვირთება...') : t('აირჩიე ქალაქი ან სოფელი')"
          :empty-text="deliveryCitiesPending ? t('იტვირთება...') : t('დასახლებები ვერ მოიძებნა')"
          :error="showError(errors.delivery_city_id || errors.city)"
          :disabled="disabled || !deliveryRegionId || deliveryCitiesPending"
          searchable
          :search-placeholder="t('მოძებნე ქალაქი ან სოფელი')"
        />
      </div>

      <BaseInput
        v-model="addressLine"
        v-bind="addressLineAttrs"
        name="address_line"
        data-checkout-field="address_line"
        :label="t('მისამართი *')"
        autocomplete="street-address"
        :placeholder="t('ქუჩა, ნომერი, ბინა')"
        :error="showError(errors.address_line)"
        :disabled="disabled"
        class="md:col-span-2"
        required
      />
    </div>

    <CheckoutDeliveryOptions :locale="locale"
v-if="deliveryOptions?.length" v-model="deliveryServiceSlug"
      :options="deliveryOptions" :pending="deliveryPending" :disabled="disabled" />
    <p v-if="errors.delivery_service_slug" class="mt-3 text-sm text-error">{{ showError(errors.delivery_service_slug) }}</p>

    <div
      v-if="deliveryLocationsError"
      class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-error/25 bg-error/8 px-3 py-2.5 text-sm text-error"
      role="alert"
    >
      <span>{{ deliveryLocationsError }}</span>
      <button
        type="button"
        class="font-semibold underline decoration-current/40 underline-offset-4 transition-opacity hover:opacity-75"
        :disabled="disabled"
        @click="emit('retryDeliveryLocations')"
      >
        {{ t("ხელახლა ცდა") }}
      </button>
    </div>

  </section>

  <section
    data-checkout-field="terms_accepted"
    class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
  >
    <CheckoutSectionHeader :step="3" :title="t('წესები და პირობები')" />
    <p class="checkout-copy mt-4 text-sm leading-6 text-text-secondary sm:mt-6">
      {{ t("შეკვეთის დადასტურებამდე აუცილებელია დაეთანხმო წესებსა და პირობებს.") }}
    </p>

    <label
      class="checkout-copy mt-4 flex items-start gap-3 rounded-[18px] border border-border-default/80 bg-surface-2 px-3 py-2.5 text-sm font-medium text-text-secondary transition-colors duration-200 sm:mt-6 sm:px-4 sm:py-3"
      :class="errors.terms_accepted ? 'border-error/40 text-error' : ''"
    >
      <input
        v-model="termsAccepted"
        type="checkbox"
        class="mt-0.5 h-4 w-4 rounded border border-border-default bg-surface accent-accent-primary"
        :disabled="disabled"
      />
      <span>
        {{ t("ვეთანხმები") }}
        <NuxtLink
          :to="supportLocalePath('/terms', locale)"
          target="_blank"
          rel="noopener noreferrer"
          class="font-semibold text-accent-primary no-underline transition-colors duration-200 hover:text-accent-hover dark:text-[#ff8b63] dark:hover:text-[#ffb090]"
          @click.stop
        >
          {{ t("წესებსა და პირობებს") }}
        </NuxtLink>
        {{ t("და") }}
        <NuxtLink
          :to="supportLocalePath('/privacy-policy', locale)"
          target="_blank"
          rel="noopener noreferrer"
          class="font-semibold text-accent-primary no-underline transition-colors duration-200 hover:text-accent-hover dark:text-[#ff8b63] dark:hover:text-[#ffb090]"
          @click.stop
        >
          {{ t("კონფიდენციალურობის პოლიტიკას") }}
        </NuxtLink>
      </span>
    </label>

    <p v-if="errors.terms_accepted" class="mt-3 text-sm text-error">
      {{ showError(errors.terms_accepted) }}
    </p>
  </section>

  <section
    data-checkout-field="payment_method"
    class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
  >
    <CheckoutSectionHeader :step="4" :title="t('გადახდა')" />
    <p class="checkout-copy mt-4 text-sm leading-6 text-text-secondary sm:mt-6">
      {{ t("აირჩიე შენთვის მოსახერხებელი გადახდის მეთოდი.") }}
    </p>

    <div class="checkout-payment-options mt-4 grid gap-3 sm:mt-6 sm:gap-4">
      <CheckoutPaymentMethodCard
        v-if="CHECKOUT_CASH_ON_DELIVERY_ENABLED"
        class="checkout-payment-option"
        method="cash_on_delivery"
        :title="t('ნაღდი ანგარიშსწორება')"
        :description="t('დროებითი სატესტო რეჟიმი — თანხა გადაიხდება შეკვეთის მიღებისას.')"
        :selected="paymentMethod === 'cash_on_delivery'"
        :disabled="disabled"
        @select="emit('selectPaymentMethod', $event)"
      />

      <CheckoutPaymentMethodCard
        class="checkout-payment-option checkout-payment-option--card"
        method="card"
        :title="t('ბარათით გადახდა')"
        :description="
          cardPaymentLoading
            ? t('ხელმისაწვდომობა მოწმდება.')
            : cardPaymentEnabled
              ? ''
              : t('ბარათით გადახდა ამ მომენტში მიუწვდომელია.')
        "
        :selected="paymentMethod === 'card'"
        :badge="
          cardPaymentLoading
            ? t('მოწმდება')
            : cardPaymentEnabled
              ? ''
              : t('მიუწვდომელია')
        "
        :brands="cardPaymentEnabled ? ['Visa', 'Mastercard', 'American Express'] : []"
        :disabled="disabled || cardPaymentLoading || !cardPaymentEnabled"
        @select="emit('selectPaymentMethod', $event)"
      />
      <CheckoutCredoPaymentMethods :locale="locale"
        :model-value="paymentMethod" :enabled="credoPaymentEnabled"
        :loading="credoPaymentLoading" :disabled="disabled"
        :amount-eligible="credoAmountEligible" :minimum-label="credoMinimumLabel"
        :quote-ready="credoQuoteReady"
        @select="emit('selectPaymentMethod', $event)"
      />
    </div>

    <p
      v-if="credoPaymentEnabled && !credoPaymentLoading && credoQuoteReady && !credoAmountEligible && credoShortfallLabel"
      class="checkout-copy mt-3 break-words text-xs leading-[18px] text-text-secondary"
      role="status"
    >
      <template v-if="credoSelectionReset">{{ t("თანხა მინიმუმზე ნაკლებია. განვადების არჩევანი გაუქმდა.") }} </template>
      {{ t("განვადებით ან დაყავით სარგებლობისთვის დაამატე კიდევ {amount} ₾.").replace("{amount}", credoShortfallLabel ?? "") }}
    </p>

    <p
      v-if="credoPaymentEnabled && !credoPaymentLoading && credoQuoteReady && credoAmountEligible"
      class="checkout-credo-desktop-note"
      aria-hidden="true"
    >
      {{ t("საბოლოო პირობებს ირჩევთ კრედოს გვერდზე. დამტკიცებას წყვეტს კრედო.") }}
    </p>

    <p v-if="errors.payment_method" class="mt-3 text-sm text-error">
      {{ showError(errors.payment_method) }}
    </p>
  </section>

  <section
    class="rounded-[24px] border border-border-default bg-surface p-4 shadow-[0_24px_60px_-38px_var(--shadow-color)] sm:p-6 md:p-7"
  >
    <CheckoutSectionHeader :step="5" :title="t('დამატებითი ინფორმაცია')" />

    <BaseTextarea
      v-model="note"
      v-bind="noteAttrs"
      name="note"
      data-checkout-field="note"
      class="mt-4 sm:mt-6"
      :label="t('კომენტარი შეკვეთაზე')"
      :placeholder="t('თუ გინდა, მიუთითე დამატებითი დეტალი შეკვეთასთან დაკავშირებით.')"
      :error="showError(errors.note)"
      :disabled="disabled"
      :rows="5"
    />
  </section>
</template>
