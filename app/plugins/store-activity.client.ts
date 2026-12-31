import { internalTraffic, isProductionTrackingHost } from "~/utils/trackingHost";
import { isBusinessPath } from "~/utils/businessRouting";
import { clearVisit, pathType, visitContext } from "~/utils/storeActivity";

export default defineNuxtPlugin((nuxt) => {
  if (!isProductionTrackingHost(location.hostname) || navigator.webdriver) return;
  const { analyticsConsentGranted } = useCookieConsent();
  const { user } = useBusinessAuth();
  const baseURL = useApiBaseUrl();
  const router = useRouter();
  let mounted = false;
  let seed: Promise<unknown> | undefined;
  const csrf = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1];
  const record = (stage: string) => {
    void send(stage).catch(() => { /* Tracking must never interrupt checkout. */ });
  };
  async function send(stage: string) {
    if (!analyticsConsentGranted.value || internalTraffic() || user.value ||
        isBusinessPath(location.pathname)) return;
    const visit = visitContext();
    if (!visit) return;
    const path_type = pathType(location.pathname);
    if (!csrf()) {
      seed ??= $fetch("/accounts/session/", { baseURL, credentials: "include", retry: 0, timeout: 5000 })
        .finally(() => { seed = undefined; });
      await seed;
    }
    const token = csrf();
    if (!token || !analyticsConsentGranted.value || internalTraffic() || user.value) return;
    await $fetch("/business/store-activity/", { baseURL, method: "POST", credentials: "include",
      retry: 0, timeout: 5000, keepalive: true,
      headers: { "X-CSRFToken": token },
      body: { visitor: visit.visitor, visit: visit.visit, source: visit.source,
        stage, path_type, consent: true, event_id: crypto.randomUUID() },
    });
  }
  function page() {
    if (document.visibilityState === "hidden") {
      document.addEventListener("visibilitychange", page, { once: true });
      return;
    }
    record("page");
  }
  window.addEventListener("fd:stage", (event) => record((event as CustomEvent<string>).detail));
  nuxt.hook("app:mounted", () => {
    mounted = true;
    page();
    router.afterEach((to, from, failure) => {
      if (!failure && to.fullPath.split("#")[0] !== from.fullPath.split("#")[0]) page();
    });
  });
  watch(analyticsConsentGranted, (allowed) => {
    if (!allowed) clearVisit();
    else if (mounted) page();
  }, { immediate: true });
});
