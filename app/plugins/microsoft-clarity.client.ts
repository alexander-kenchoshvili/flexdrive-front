import { isProductionTrackingHost } from "~/utils/trackingHost";

type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] };

// Query strings can contain arbitrary search text or legacy identifiers.
const isRecordedPage = (url: string) =>
  /^\/catalog(?:\/(?:category\/)?[a-z0-9_-]+)?\/?$/i.test(url);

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
      if (!analyticsConsentGranted.value || !isRecordedPage(browserPath())) return;
      if (retired) {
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
      if (!failure) sync();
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
