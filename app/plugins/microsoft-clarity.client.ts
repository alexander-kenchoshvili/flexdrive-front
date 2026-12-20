import { isProductionTrackingHost } from "~/utils/trackingHost";

type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] };

// Clarity can capture page, referrer and clicked URLs independently of DOM masking.
const privatePath = /^\/(?:admin|api|business|profile|activate|confirm-email|reset-password|checkout\/(?:credo|success|payment))(?:\/|$)/i;
const storefrontPath = /^\/(?:[\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*\/?)?$/u;
const catalogProductPath = /^\/catalog\/[a-z0-9_-]+\/?$/i;
const slugValue = /^[a-z0-9_-]{1,80}$/i;
const catalogFilters: Readonly<Record<string, RegExp>> = {
  make: slugValue,
  model: slugValue,
  engine: slugValue,
  variant: slugValue,
  category: slugValue,
  categories: /^[a-z0-9_-]+(?:,[a-z0-9_-]+)*$/i,
  part: slugValue,
  brand: slugValue,
  placement: slugValue,
  side: slugValue,
  year: /^(?:19|20)\d{2}$/,
  page: /^\d{1,6}$/,
  ordering: slugValue,
  min_price: /^\d{1,8}(?:\.\d{1,2})?$/,
  max_price: /^\d{1,8}(?:\.\d{1,2})?$/,
  in_stock: /^(?:true|false|[01])$/,
  on_sale: /^(?:true|false|[01])$/,
};
const vinLike = /(?:^|[^a-z0-9])(?=[a-z0-9]{17}(?:$|[^a-z0-9]))(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d)[a-z0-9]{17}/i;

const isRecordedPage = (url: string, isCheckoutReturn = false): boolean => {
  if (!url.startsWith("/") || url.includes("#")) return false;
  const [rawPath = "", search] = url.split(/\?(.*)/s, 2);
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return false;
  }

  if (!storefrontPath.test(path) || privatePath.test(path) || vinLike.test(path)) return false;
  if (isCheckoutReturn && !catalogProductPath.test(path)) return false;
  return Array.from(new URLSearchParams(search)).every(([key, value]) => {
    if (key === "return_to" && /^\/buy-now\/checkout\/?$/.test(path) && !isCheckoutReturn) {
      return isRecordedPage(value, true);
    }
    const filter = Object.hasOwn(catalogFilters, key) ? catalogFilters[key] : undefined;
    return filter !== undefined && filter.test(value) && !vinLike.test(value);
  });
};

export default defineNuxtPlugin({
  name: "microsoft-clarity",
  setup() {
    if (!isProductionTrackingHost(window.location.hostname)) return;

    const browser = window as Window & { clarity?: Clarity };
    const { analyticsConsentGranted } = useCookieConsent();
    const router = useRouter();
    let script: HTMLScriptElement | undefined;
    let retired = false;
    let consentRevoked = false;

    const browserPath = () =>
      window.location.pathname + window.location.search + window.location.hash;

    let needsFreshDocument = !isRecordedPage(browserPath());
    const referrer = document.referrer ? new URL(document.referrer) : null;
    const unsafeReferrer = referrer && !isRecordedPage(
      referrer.pathname + referrer.search + referrer.hash,
    );

    const sendConsent = (granted: boolean) => {
      browser.clarity?.("consentv2", {
        analytics_Storage: granted ? "granted" : "denied",
        ad_Storage: "denied",
      });
    };

    const clearClarityCookies = () => {
      for (const name of ["_clck", "_clsk"]) {
        const expired = `${name}=; Max-Age=0; Path=/; Secure`;
        document.cookie = expired;
        document.cookie = `${expired}; Domain=${window.location.hostname}`;
      }
    };

    const stop = () => {
      if (consentRevoked) sendConsent(false);
      browser.clarity?.("stop");
      if (consentRevoked) clearClarityCookies();
    };

    const retire = () => {
      if (!script || retired) return;
      retired = true;
      if (browser.clarity?.q) browser.clarity.q.length = 0;
      stop();
      script.remove();
    };

    const sync = () => {
      if (!analyticsConsentGranted.value || unsafeReferrer || !isRecordedPage(browserPath())) return;
      if (retired || needsFreshDocument) {
        // Clarity's hosted tag is initialized once per document.
        window.location.reload();
        return;
      }
      if (script || browser.clarity) return;

      const queue: unknown[][] = [];
      browser.clarity = Object.assign((...args: unknown[]) => queue.push(args), { q: queue });
      sendConsent(true);

      script = document.createElement("script");
      script.async = true;
      script.src = "https://www.clarity.ms/tag/zw21kzmgye";
      script.onload = () => {
        if (retired) stop();
      };
      script.onerror = () => {
        if (retired) return;
        script?.remove();
        script = undefined;
        if (browser.clarity?.q === queue) delete browser.clarity;
      };
      document.head.append(script);
    };

    router.beforeEach((to) => {
      if (!isRecordedPage(to.fullPath)) retire();
    });

    // Back/forward updates the address before the router runs its async guards.
    window.addEventListener("popstate", () => {
      if (!isRecordedPage(browserPath())) retire();
    }, { capture: true });

    router.afterEach((_to, _from, failure) => {
      if (failure) return;
      if (!isRecordedPage(browserPath())) {
        needsFreshDocument = true;
        return;
      }
      sync();
    });

    watch(analyticsConsentGranted, (granted) => {
      if (granted) {
        sync();
      } else {
        consentRevoked = true;
        if (retired || !script) {
          stop();
        } else {
          retire();
        }
      }
    });
    sync();
  },
});
