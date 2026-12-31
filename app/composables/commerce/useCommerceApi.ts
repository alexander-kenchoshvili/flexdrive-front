import { checkoutHeader } from "~/utils/storeActivity";
import { internalTraffic, isProductionTrackingHost } from "~/utils/trackingHost";
import { metaBrowserIdentifierHeaders } from "~/utils/metaBrowserIdentifiers";
import { apiFetchRaw } from "~/composables/apiFetch";
import type {
  CheckoutPayload,
  CredoCheckoutPayload,
  CommerceCredoApplication,
  CommerceCredoAvailability,
  CommerceBuyNowSession,
  CommerceCardPayment,
  CommerceCardPaymentAvailability,
  CommerceCart,
  CommerceDeliveryCityList,
  CommerceDeliveryQuote,
  CommerceDeliveryRegionList,
  CommerceOrderLookupPayload,
  CommerceOrderLookupSummary,
  OwnedOrderDetail,
  OwnedOrdersResponse,
  CommerceOrderSummary,
  WishlistResponse,
} from "~/types/commerce";

type CommerceRequestOptions = {
  headers?: Record<string, string>;
};

type CartItemPayload = {
  product_id: number;
  quantity: number;
};

type CartItemUpdatePayload = {
  quantity: number;
};

export const useCommerceApi = () => {
  const { marketingConsentGranted, analyticsConsentGranted } = useCookieConsent();
  const { user: businessUser } = useBusinessAuth();

  const resolveHeaders = (options?: CommerceRequestOptions) => {
    const nextHeaders = {
      ...(import.meta.server ? useRequestHeaders(["cookie"]) : {}),
      ...(options?.headers || {}),
    } as Record<string, string | undefined>;

    return Object.fromEntries(
      Object.entries(nextHeaders).filter(([, value]) => Boolean(value)),
    ) as Record<string, string>;
  };

  const resolveMarketingConsentHeaders = () => {
    const internal = import.meta.client && (Boolean(businessUser.value) || internalTraffic());
    const analytics = import.meta.client && isProductionTrackingHost(window.location.hostname)
      ? checkoutHeader(internal, !!analyticsConsentGranted?.value, marketingConsentGranted.value) : "";
    return resolveHeaders({
      headers: {
        ...metaBrowserIdentifierHeaders(!internal && marketingConsentGranted.value),
        "X-FlexDrive-Analytics": analytics,
        "X-FlexDrive-Marketing-Consent": !internal && marketingConsentGranted.value
          ? "granted"
          : "denied",
      },
    });

  };

  const getCart = async (options?: CommerceRequestOptions) => {
    return apiFetchRaw<CommerceCart>("/commerce/cart/", {
      headers: resolveHeaders(options),
    });
  };

  const getWishlist = async (options?: CommerceRequestOptions) => {
    return apiFetchRaw<WishlistResponse>("/commerce/wishlist/", {
      headers: resolveHeaders(options),
    });
  };

  const getDeliveryRegions = async (options?: CommerceRequestOptions) => {
    return apiFetchRaw<CommerceDeliveryRegionList>(
      "/commerce/delivery/regions/",
      { headers: resolveHeaders(options) },
    );
  };

  const getDeliveryCities = async (
    regionId: number,
    options?: CommerceRequestOptions,
  ) => {
    return apiFetchRaw<CommerceDeliveryCityList>(
      `/commerce/delivery/regions/${regionId}/cities/`,
      { headers: resolveHeaders(options) },
    );
  };

  const getDeliveryQuote = async (payload: {
    source: "cart" | "buy_now";
    delivery_region_id: number;
    delivery_city_id: number;
    delivery_service_slug?: "standard" | "fast";
  }) => {
    return apiFetchRaw<CommerceDeliveryQuote>("/commerce/delivery/quote/", {
      method: "POST",
      body: payload,
    });
  };

  const addCartItem = async (payload: CartItemPayload) => {
    let observation: { analytics_consent: true; analytics_event_id: string } | undefined;
    if (import.meta.client && typeof window !== "undefined" && analyticsConsentGranted?.value && isProductionTrackingHost(window.location.hostname)) {
      let internal = !!businessUser.value;
      try { internal ||= localStorage.getItem("flexdrive-internal-traffic") === "1"; } catch { /* No storage required. */ }
      if (!internal && globalThis.crypto?.randomUUID) observation = { analytics_consent: true, analytics_event_id: globalThis.crypto.randomUUID() };
    }
    return apiFetchRaw<CommerceCart>("/commerce/cart/items/", {
      method: "POST",
      body: { ...payload, ...observation },
    });
  };

  const createBuyNowSession = async (payload: CartItemPayload) => {
    return apiFetchRaw<CommerceBuyNowSession>("/commerce/buy-now/session/", {
      method: "POST",
      body: payload,
    });
  };

  const getBuyNowSession = async (options?: CommerceRequestOptions) => {
    return apiFetchRaw<CommerceBuyNowSession>("/commerce/buy-now/session/", {
      headers: resolveHeaders(options),
    });
  };

  const deleteBuyNowSession = async () => {
    return apiFetchRaw<void>("/commerce/buy-now/session/", {
      method: "DELETE",
    });
  };

  const confirmBuyNowSession = async () => {
    return apiFetchRaw<CommerceBuyNowSession>("/commerce/buy-now/session/confirm/", {
      method: "POST",
    });
  };

  const confirmCartPrices = async () => {
    return apiFetchRaw<CommerceCart>("/commerce/cart/confirm-prices/", {
      method: "POST",
    });
  };

  const addWishlistItem = async (productId: number) => {
    return apiFetchRaw<WishlistResponse>("/commerce/wishlist/items/", {
      method: "POST",
      body: { product_id: productId },
    });
  };

  const updateCartItem = async (itemId: number, payload: CartItemUpdatePayload) => {
    return apiFetchRaw<CommerceCart>(`/commerce/cart/items/${itemId}/`, {
      method: "PATCH",
      body: payload,
    });
  };

  const deleteCartItem = async (itemId: number) => {
    return apiFetchRaw<CommerceCart>(`/commerce/cart/items/${itemId}/`, {
      method: "DELETE",
    });
  };

  const deleteWishlistItem = async (productId: number) => {
    return apiFetchRaw<WishlistResponse>(`/commerce/wishlist/items/${productId}/`, {
      method: "DELETE",
    });
  };

  const checkoutOrder = async (
    payload: CheckoutPayload,
    idempotencyKey: string,
  ) => {
    return apiFetchRaw<CommerceOrderSummary>("/commerce/orders/checkout/", {
      method: "POST",
      body: payload,
      headers: {
        ...resolveMarketingConsentHeaders(),
        "Idempotency-Key": idempotencyKey,
      },
    });
  };

  const getCardPaymentAvailability = async (
    options?: CommerceRequestOptions,
  ) => {
    return apiFetchRaw<CommerceCardPaymentAvailability>(
      "/commerce/payments/card/availability/",
      {
        headers: resolveHeaders(options),
      },
    );
  };

  const startCartCardPayment = async (
    payload: CheckoutPayload,
    idempotencyKey: string,
  ) => {
    return apiFetchRaw<CommerceCardPayment>(
      "/commerce/payments/card/cart/start/",
      {
        method: "POST",
        body: payload,
        headers: {
          ...resolveMarketingConsentHeaders(),
          "Idempotency-Key": idempotencyKey,
        },
      },
    );
  };

  const startBuyNowCardPayment = async (
    payload: CheckoutPayload,
    idempotencyKey: string,
  ) => {
    return apiFetchRaw<CommerceCardPayment>(
      "/commerce/payments/card/buy-now/start/",
      {
        method: "POST",
        body: payload,
        headers: {
          ...resolveMarketingConsentHeaders(),
          "Idempotency-Key": idempotencyKey,
        },
      },
    );
  };

  const getCredoAvailability = async () => apiFetchRaw<CommerceCredoAvailability>(
    "/commerce/payments/credo/availability/", { retry: 0 },
  );
  const startCredoApplication = async (
    source: "cart" | "buy_now", payload: CredoCheckoutPayload, idempotencyKey: string,
  ) => apiFetchRaw<CommerceCredoApplication>(
    `/commerce/payments/credo/${source === "cart" ? "cart" : "buy-now"}/start/`, {
      method: "POST", body: payload, retry: 0,
      headers: { ...resolveMarketingConsentHeaders(), "Idempotency-Key": idempotencyKey },
    },
  );
  const getCredoApplicationStatus = async (token: string) => apiFetchRaw<CommerceCredoApplication>(
    `/commerce/payments/credo/${token}/`, { retry: 0 },
  );

  const refreshCredoApplication = async (token: string, manual = false) => apiFetchRaw<CommerceCredoApplication>(
    `/commerce/payments/credo/${token}/refresh/`, { method: "POST", body: manual ? { manual: true } : {}, retry: 0 },
  );

  const getCardPaymentStatus = async (paymentToken: string) => {
    return apiFetchRaw<CommerceCardPayment>(
      `/commerce/payments/card/${paymentToken}/`,
    );
  };

  const checkoutBuyNow = async (
    payload: CheckoutPayload,
    idempotencyKey: string,
  ) => {
    return apiFetchRaw<CommerceOrderSummary>("/commerce/buy-now/checkout/", {
      method: "POST",
      body: payload,
      headers: {
        ...resolveMarketingConsentHeaders(),
        "Idempotency-Key": idempotencyKey,
      },
    });
  };

  const getOrderSummary = async (token: string, options?: CommerceRequestOptions) => {
    return apiFetchRaw<CommerceOrderSummary>(`/commerce/orders/${token}/`, {
      headers: resolveHeaders(options),
    });
  };

  const lookupOrder = async (payload: CommerceOrderLookupPayload) => {
    return apiFetchRaw<CommerceOrderLookupSummary>("/commerce/orders/lookup/", {
      method: "POST",
      body: payload,
    });
  };

  const getOwnedOrders = async (
    page = 1,
    options?: CommerceRequestOptions,
  ) => {
    const query = page > 1 ? `?page=${page}` : "";

    return apiFetchRaw<OwnedOrdersResponse>(`/commerce/orders/${query}`, {
      headers: resolveHeaders(options),
    });
  };

  const getOwnedOrderDetail = async (
    token: string,
    options?: CommerceRequestOptions,
  ) => {
    return apiFetchRaw<OwnedOrderDetail>(`/commerce/orders/${token}/detail/`, {
      headers: resolveHeaders(options),
    });
  };

  return {
    getCart,
    getWishlist,
    getDeliveryRegions,
    getDeliveryCities,
    getDeliveryQuote,
    addCartItem,
    createBuyNowSession,
    getBuyNowSession,
    deleteBuyNowSession,
    confirmBuyNowSession,
    confirmCartPrices,
    addWishlistItem,
    updateCartItem,
    deleteCartItem,
    deleteWishlistItem,
    checkoutOrder,
    checkoutBuyNow,
    getCardPaymentAvailability,
    getCredoAvailability,
    startCredoApplication,
    getCredoApplicationStatus,
    refreshCredoApplication,
    startCartCardPayment,
    startBuyNowCardPayment,
    getCardPaymentStatus,
    getOrderSummary,
    lookupOrder,
    getOwnedOrders,
    getOwnedOrderDetail,
  };
};
