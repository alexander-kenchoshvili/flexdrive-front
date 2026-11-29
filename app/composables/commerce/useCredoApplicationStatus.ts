import type { Ref } from "vue";
import { useCommerceApi } from "~/composables/commerce/useCommerceApi";
import { clearCredoBankOpened, hasCredoBankOpened, isCredoToken, markCredoBankOpened } from "~/utils/credoCheckout";
import type { CommerceCredoApplication } from "~/types/commerce";

const settled = new Set(["ready_to_ship", "funding_completed", "rejected", "cancelled", "start_failed", "review"]);
const normalInterval = 30000;
const prolongedDelay = 120000;
export const useCredoApplicationStatus = (token: Ref<string>) => {
  const { getCredoApplicationStatus, refreshCredoApplication } = useCommerceApi();
  const application = ref<CommerceCredoApplication | null>(null);
  const pending = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  let mounted = false;
  let monitoring = false;
  let generation = 0;
  let failures = 0;
  let firstFailureAt: number | null = null;
  let retryAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const resetFailures = () => {
    failures = 0; firstFailureAt = null; retryAt = 0; notice.value = null;
  };
  const recordFailure = () => {
    const now = Date.now();
    firstFailureAt ??= now;
    failures++;
    retryAt = now + (failures > 2 ? 120000 : failures > 1 ? 60000 : normalInterval);
    // Short automatic failures are silent. Once shown, this notice survives
    // cached replies until a genuinely newer bank confirmation arrives.
    if (failures >= 3 && now - firstFailureAt >= prolongedDelay) {
      notice.value = "დადასტურების მიღება გვიანდება. ახალი განაცხადის დაწყება საჭირო არ არის.";
    }
  };
  const scheduleRefresh = (delay = application.value ? Math.max(normalInterval, retryAt - Date.now()) : 8000) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) scheduleRefresh();
      else void readStatus(!application.value);
    }, delay);
  };
  const readStatus = async (localOnly: boolean, manual = false) => {
    if (!mounted || pending.value || (!localOnly && !manual && application.value?.automatic_check_paused)) return;
    if (!localOnly && !manual && failures && Date.now() < retryAt) {
      scheduleRefresh(retryAt - Date.now());
      return;
    }
    clearTimeout(timer);
    if (!isCredoToken(token.value)) { error.value = "განაცხადის ბმული არასწორია."; return; }
    const readGeneration = generation;
    const readToken = token.value;
    const current = () => mounted && generation === readGeneration && token.value === readToken;
    let retryAllowed = true;
    pending.value = true;
    try {
      // First paint reads our saved state, never the bank. Only continuation,
      // return/manual refresh or uncertain no-link submissions arm monitoring.
      const result = await (localOnly ? getCredoApplicationStatus(readToken) : refreshCredoApplication(readToken, manual));
      if (!current()) return;
      const previousCheck = Date.parse(application.value?.checked_at || "") || 0;
      const confirmedCheck = Date.parse(result.checked_at || "") || 0;
      application.value = result;
      error.value = null;
      if (result.stage === "not_found") resetFailures();
      if (settled.has(result.stage)) {
        monitoring = false;
        resetFailures();
        clearCredoBankOpened(readToken);
      } else {
        // A 200 during the shared cooldown may contain unchanged saved data.
        // It does not prove recovery from a failed bank request.
        if (confirmedCheck > previousCheck) resetFailures();
        if (!result.redirect_url) monitoring = true;
      }
    } catch (failure: unknown) {
      if (!current()) return;
      const response = failure as { response?: { status?: number }; statusCode?: number } | null;
      const status = response?.response?.status ?? response?.statusCode;
      const temporary = !status || status === 408 || status === 429 || status >= 500;
      if (application.value && temporary) {
        // Retain the last trusted state and link, without suggesting rejection
        // or asking the customer to recreate the application.
        recordFailure();
        error.value = null;
      } else {
        application.value = null;
        resetFailures();
        retryAllowed = temporary;
        error.value = temporary
          ? "განაცხადის ჩატვირთვა დროებით ვერ მოხერხდა. ავტომატურად ვცდით ხელახლა."
          : "განაცხადზე წვდომა ვერ მოხერხდა. სცადეთ ხელახლა იმავე ბრაუზერით ან ანგარიშით.";
      }
    } finally {
      if (current()) {
        pending.value = false;
        if (retryAllowed && (!application.value || (monitoring && !application.value.automatic_check_paused && !settled.has(application.value.stage)))) {
          scheduleRefresh();
        }
      }
    }
  };
  const refresh = () => {
    monitoring = true;
    return readStatus(!application.value, true);
  };
  const startMonitoring = () => {
    if (!mounted || !application.value?.redirect_url || settled.has(application.value.stage)) return;
    monitoring = true;
    markCredoBankOpened(token.value);
    // Leave the native link synchronous; no bank call delays opening its tab.
    if (!pending.value && !application.value.automatic_check_paused) scheduleRefresh();
  };
  const refreshOnReturn = () => {
    if (application.value && (application.value.automatic_check_paused || settled.has(application.value.stage))) return;
    if ((typeof document === "undefined" || !document.hidden) && (monitoring || !application.value)) {
      void readStatus(!application.value);
    }
  };
  const load = () => {
    monitoring = hasCredoBankOpened(token.value);
    void readStatus(true);
  };
  onMounted(() => {
    mounted = true;
    if (typeof window !== "undefined") window.addEventListener("focus", refreshOnReturn);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", refreshOnReturn);
    load();
  });
  watch(token, () => {
    generation++; clearTimeout(timer); pending.value = false;
    application.value = null; error.value = null; resetFailures(); load();
  });
  onUnmounted(() => {
    mounted = false; generation++; clearTimeout(timer);
    if (typeof window !== "undefined") window.removeEventListener("focus", refreshOnReturn);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", refreshOnReturn);
  });
  return { application, pending, error, notice, refresh, startMonitoring };
};
