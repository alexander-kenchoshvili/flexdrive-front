import type { Ref } from "vue";
import { useCommerceApi } from "~/composables/commerce/useCommerceApi";
import { clearCredoBankOpened, hasCredoBankOpened, isCredoToken, markCredoBankOpened } from "~/utils/credoCheckout";
import type { CommerceCredoApplication } from "~/types/commerce";

const settled = new Set(["ready_to_ship", "funding_completed", "rejected", "cancelled", "start_failed", "review"]);
export const useCredoApplicationStatus = (token: Ref<string>) => {
  const { getCredoApplicationStatus, refreshCredoApplication } = useCommerceApi();
  const application = ref<CommerceCredoApplication | null>(null);
  const pending = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);
  let mounted = false;
  let monitoring = false;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const scheduleRefresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) scheduleRefresh();
      else void readStatus(!application.value);
    }, 8000);
  };
  const readStatus = async (localOnly: boolean) => {
    if (!mounted || pending.value) return;
    clearTimeout(timer);
    if (!isCredoToken(token.value)) { error.value = "განაცხადის ბმული არასწორია."; return; }
    const readGeneration = generation;
    const readToken = token.value;
    let retryAllowed = true;
    pending.value = true;
    try {
      // First paint reads only our saved state: a bank request must never gate
      // the continuation link. Monitoring starts after bank navigation or an
      // explicit refresh; a submission with no link still needs recovery reads.
      const result = await (localOnly ? getCredoApplicationStatus(readToken) : refreshCredoApplication(readToken));
      if (!mounted || generation !== readGeneration) return;
      application.value = result;
      error.value = null;
      notice.value = null;
      if (settled.has(result.stage)) {
        monitoring = false;
        clearCredoBankOpened(readToken);
      } else if (!result.redirect_url) {
        monitoring = true;
      }
    } catch (failure: unknown) {
      if (!mounted || generation !== readGeneration) return;
      const response = failure as { response?: { status?: number }; statusCode?: number } | null;
      const status = response?.response?.status ?? response?.statusCode;
      const temporary = !status || status === 408 || status === 429 || status >= 500;
      if (application.value && temporary) {
        // Preserve the continuation link and last trusted state. A transport
        // failure is neither rejection nor a reason to restart the application.
        notice.value = "სტატუსის შემოწმება დროებით ფერხდება. ავტომატურად ვცდით ხელახლა.";
        error.value = null;
      } else {
        application.value = null;
        notice.value = null;
        retryAllowed = temporary;
        error.value = temporary
          ? "განაცხადის ჩატვირთვა დროებით ვერ მოხერხდა. ავტომატურად ვცდით ხელახლა."
          : "განაცხადზე წვდომა ვერ მოხერხდა. სცადეთ ხელახლა იმავე ბრაუზერით ან ანგარიშით.";
      }
    } finally {
      if (mounted && generation === readGeneration) {
        pending.value = false;
        if (retryAllowed && (!application.value || (monitoring && !settled.has(application.value.stage)))) {
          scheduleRefresh();
        }
      }
    }
  };
  const refresh = () => {
    monitoring = true;
    return readStatus(!application.value);
  };
  const startMonitoring = () => {
    if (!mounted || !application.value?.redirect_url || settled.has(application.value.stage)) return;
    monitoring = true;
    markCredoBankOpened(token.value);
    // Leave the native link synchronous; no bank call delays opening its tab.
    if (!pending.value) scheduleRefresh();
  };
  const refreshOnReturn = () => {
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
    application.value = null; error.value = null; notice.value = null; load();
  });
  onUnmounted(() => {
    mounted = false; generation++; clearTimeout(timer);
    if (typeof window !== "undefined") window.removeEventListener("focus", refreshOnReturn);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", refreshOnReturn);
  });
  return { application, pending, error, notice, refresh, startMonitoring };
};
