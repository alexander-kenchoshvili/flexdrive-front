import type { Ref } from "vue";
import { isProductionTrackingHost } from "~/utils/trackingHost";
import { checkoutFormDiagnostics, type CheckoutFormDiagnostics } from "~/utils/checkoutFormDiagnostics";
import { checkoutSnapshot, hasCheckoutSnapshotInput } from "~/utils/checkoutSnapshot";

type Stage = "opened" | "quoted" | "quote_error" | "submitted" | "form_invalid" | "form_updated"
  | "price_changed" | "stock_changed" | "submit_unconfirmed";
type Quote = { quote_token: string; service_slug?: string; customer_delivery_price: string };
type FormState = { values: () => Record<string, unknown>; owner: () => string };

export const useCheckoutProgress = (
  source: "cart" | "buy_now", ready: Readonly<Ref<boolean>>, basket: Readonly<Ref<string>>,
  quote: Readonly<Ref<Quote | null | undefined>>, quoteError: Readonly<Ref<string | null | undefined>>,
  formState?: FormState,
) => {
  const { analyticsConsentGranted } = useCookieConsent();
  const { user } = useBusinessAuth();
  const fetchApi = $fetch.create({
    baseURL: useApiBaseUrl(), credentials: "include", cache: "no-store", retry: 0,
    timeout: 3500, onResponseError() {},
  });
  const sent = new Map<string, number>();
  let pending = Promise.resolve();
  let lastFormKey: string | null = null;
  const observationId = () => globalThis.crypto?.randomUUID?.() ?? "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (value) => {
    const random = Math.floor(Math.random() * 16);
    return (value === "x" ? random : (random & 3) | 8).toString(16);
  });
  let context = observationId();
  const owner = () => formState?.owner() ?? "guest";
  watch([basket, owner], () => { context = observationId(); lastFormKey = null; }, { flush: "sync" });
  const allowed = () => {
    if (!import.meta.client || user.value || !isProductionTrackingHost(window.location.hostname)) return false;
    try { return localStorage.getItem("flexdrive-internal-traffic") !== "1"; }
    catch { return true; }
  };
  const csrfToken = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] || "";
  const snapshot = computed(() => formState ? checkoutSnapshot(formState.values()) : null);

  // Operational support history is independent of analytics/marketing consent.
  // No observation request is awaited by checkout or allowed to start/retry a payment.
  const record = (stage: Stage, currentQuote?: Quote, diagnostics?: CheckoutFormDiagnostics | null) => {
    if (!ready.value || !basket.value || !allowed()) return;
    const expectedBasket = basket.value, expectedOwner = owner(), expectedContext = context;
    const formSnapshot = ["form_updated", "form_invalid", "submitted"].includes(stage) ? snapshot.value : null;
    const formKey = JSON.stringify([expectedOwner, expectedBasket, formSnapshot]);
    if (stage === "form_updated" && formKey === lastFormKey) return;
    const eventId = formSnapshot ? observationId() : undefined;
    const key = JSON.stringify([expectedOwner, expectedBasket, stage, currentQuote?.service_slug,
      currentQuote?.customer_delivery_price, diagnostics, formSnapshot, eventId]);
    const now = Date.now();
    if (now - (sent.get(key) || 0) < 60_000) return;
    if (sent.size >= 60) sent.clear();
    sent.set(key, now);
    if (formSnapshot) lastFormKey = formKey;
    const current = () => allowed() && context === expectedContext && owner() === expectedOwner && (!basket.value || basket.value === expectedBasket);
    let contents: unknown;
    try { contents = JSON.parse(expectedBasket); } catch { /* Older callers may not supply contents. */ }
    const body = {
      source, stage, context_id: expectedContext, operational_checkout: true, analytics_consent: analyticsConsentGranted.value,
      ...(Array.isArray(contents) ? { basket_contents: contents } : {}),
      ...(currentQuote ? { quote_token: currentQuote.quote_token } : {}),
      ...(diagnostics ? { form_diagnostics: diagnostics } : {}),
      ...(formSnapshot ? { form_snapshot: formSnapshot } : {}),
      ...(eventId ? { observation_id: eventId } : {}),
    };
    pending = pending.then(async () => {
      if (!current()) return;
      if (!csrfToken()) await fetchApi("/accounts/session/");
      if (!current()) return;
      await fetchApi("/business/checkout-progress/", {
        method: "POST", keepalive: true, headers: { "X-CSRFToken": csrfToken() }, body,
      });
    }).catch(() => {
      sent.delete(key);
      if (formSnapshot && lastFormKey === formKey) lastFormKey = null;
    });
  };

  watch([ready, basket, owner], ([active]) => { if (active) record("opened"); }, { immediate: true });
  watch([ready, basket, quote, quoteError], ([active, , value, error]) => {
    if (!active) return;
    if (value?.quote_token) record("quoted", value);
    else if (error) record("quote_error");
  }, { immediate: true });

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let lastAutoSave = 0;
  let touched = false;
  const cancelSave = () => { if (saveTimer !== null) clearTimeout(saveTimer); saveTimer = null; };
  const flushForm = () => {
    cancelSave();
    if (snapshot.value && (touched || hasCheckoutSnapshotInput(snapshot.value))) {
      touched = true;
      lastAutoSave = Date.now();
      record("form_updated");
    }
  };
  watch([ready, basket, owner, snapshot], ([active], previous) => {
    if (previous && (previous[1] !== basket.value || previous[2] !== owner())) {
      cancelSave(); touched = false; lastAutoSave = 0;
    }
    if (!active || !allowed()) { cancelSave(); return; }
    if (!snapshot.value || (!touched && !hasCheckoutSnapshotInput(snapshot.value))) return;
    touched = true;
    if (saveTimer === null) saveTimer = setTimeout(flushForm, Math.max(600, lastAutoSave + 5000 - Date.now()));
  }, { immediate: true });
  const hidden = () => { if (document.visibilityState === "hidden") flushForm(); };
  onMounted(() => {
    if (!formState) return;
    document.addEventListener("focusout", flushForm);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", flushForm);
  });
  // Capture before child form fields are torn down on a route change.
  onBeforeUnmount(flushForm);
  onScopeDispose(() => {
    if (!import.meta.client || !formState) return;
    flushForm(); cancelSave();
    document.removeEventListener("focusout", flushForm);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", flushForm);
  });
  const recordFormInvalid = (
    errors: Record<string, unknown>, origin: CheckoutFormDiagnostics["origin"], paymentMethod: unknown, httpStatus?: number | null,
  ) => record("form_invalid", undefined, checkoutFormDiagnostics(errors, origin, paymentMethod, httpStatus));
  return { record, recordFormInvalid, flushForm };
};
