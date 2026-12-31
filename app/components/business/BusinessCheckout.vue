<script setup lang="ts">
import ProductCodeCopy from "~/components/catalog/ProductCodeCopy.vue";
import { businessPreset, businessToday, reportDate, reportMoney, reportNumber } from "~/utils/businessReport";
import { resolveHttpStatusCode } from "~/utils/httpError";

const results = {
  open: "გადახდის დაწყება არ დაფიქსირებულა",
  before_bank: "ბანკამდე შეჩერდა",
  bank_pending: "ბანკის პასუხის მოლოდინშია",
  bank_issue: "გადახდა ვერ დასრულდა",
  paid: "წარმატებით დასრულდა",
  paid_later: "შეფერხების შემდეგ წარმატებით დასრულდა",
} as const;
type Result = keyof typeof results;
const visibleResults = Object.fromEntries(Object.entries(results).filter(([value]) => value !== "paid" && value !== "paid_later"));
type Product = { id: number; name: string; sku: string; last_activity_at?: string; started: number; unfinished: number; counts: Record<Result, number> };
type FormSnapshot = {
  at: string; fields: Array<{ field: string; label: string; value: string; truncated: boolean }>;
};
type Step = {
  at: string; label: string; kind: "step" | "issue"; device_type?: string;
  stage?: string;
  form_snapshot?: FormSnapshot | null;
  form_diagnostics?: {
    origin: "browser" | "server"; origin_label: string; payment_label: string;
    http_status: number | null; fields: Array<{ field: string; label: string; reason: string }>;
  } | null;
  delivery?: string | null; service?: string | null;
  checkout?: { subtotal: string; delivery: string; total: string; service_label: string } | null;
};
type ContactField = FormSnapshot["fields"][number] & { at: string; previous: boolean };
type Issue = Pick<Step, "at" | "stage" | "label" | "form_diagnostics">;
type CheckoutCase = {
  started_at: string; last_activity_at?: string; source: string; quantity: number; unit_price: string; basket_subtotal: string;
  payment_attempts: number; result: Result; label: string; reason: string | null; steps: Step[];
  contact?: ContactField[]; last_issue?: Issue | null; saved_updates?: number;
  steps_limited: boolean; has_checkout_steps: boolean; devices?: string[]; form_snapshot?: FormSnapshot | null;
};
type CheckoutReport = {
  period: { start: string; end: string }; products: Product[]; page: number; pages: number; limited: boolean;
  detail: { id: number; page: number; pages: number; cases: CheckoutCase[] } | null;
};

const lastActivity = (entry: CheckoutCase) => entry.last_activity_at ?? entry.steps.at(-1)?.at ?? entry.started_at;

const route = useRoute();
const { user } = useBusinessAuth();
const today = businessToday();
const period = typeof route.query.start === "string" && typeof route.query.end === "string"
  ? { start: route.query.start, end: route.query.end }
  : businessPreset("month", today);
const form = reactive({ ...period, q: "", result: "all" as Result | "all" });
const applied = ref({ ...form });
const report = shallowRef<CheckoutReport | null>(null);
const selectedProduct = ref<number>();
const loading = ref(false);
const errorMessage = ref("");
const fetchPrivate = $fetch.create({
  baseURL: useApiBaseUrl(), credentials: "include", cache: "no-store", retry: 0,
  timeout: 12000, onResponseError() {},
});
let controller: AbortController | undefined;

const load = async (page = 1, productId?: number, casePage = 1) => {
  controller?.abort();
  const request = new AbortController();
  controller = request;
  loading.value = true;
  errorMessage.value = "";
  try {
    const response = await fetchPrivate<CheckoutReport>("/business/checkout/", {
      query: { ...applied.value, page, product_id: productId, case_page: casePage },
      signal: request.signal,
    });
    if (!request.signal.aborted) report.value = response;
  } catch (error) {
    if (request.signal.aborted) return;
    const status = resolveHttpStatusCode(error);
    if (status === 401 || status === 403) {
      user.value = null;
      await navigateTo({ path: "/business/login", query: { next: route.path, ...(status === 403 ? { reason: "denied" } : {}) } }, { replace: true });
    } else {
      errorMessage.value = status === 400 ? "შეამოწმე თარიღები და არჩეული ფილტრები." : "ანგარიში ვერ ჩაიტვირთა. სცადე განახლება.";
    }
  } finally {
    if (!request.signal.aborted) loading.value = false;
  }
};

const apply = () => {
  if (!form.start || !form.end || form.start > form.end) {
    errorMessage.value = "აირჩიე სწორი საწყისი და საბოლოო თარიღები.";
    return;
  }
  applied.value = { ...form, q: form.q.trim() };
  selectedProduct.value = undefined;
  report.value = null;
  void load();
};

const toggleProduct = (id: number) => {
  if (selectedProduct.value === id) {
    selectedProduct.value = undefined;
    return;
  }
  selectedProduct.value = id;
  void load(report.value?.page || 1, id);
};

const showPage = (page: number) => {
  selectedProduct.value = undefined;
  void load(page);
};

const formatTime = new Intl.DateTimeFormat("ka-GE", {
  timeZone: "Asia/Tbilisi", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const time = (value: string) => formatTime.format(new Date(value));
const deviceLabels: Record<string, string> = {
  mobile: "ტელეფონი", tablet: "ტაბლეტი", desktop: "კომპიუტერი (ლეპტოპი / დესკტოპი)", unknown: "უცნობია",
};
const deviceLabel = (value: string) => deviceLabels[value] || deviceLabels.unknown;
const isCompleted = (entry: CheckoutCase) => entry.result === "paid" || entry.result === "paid_later";
const devices = (entry: CheckoutCase) => (entry.devices?.length ? entry.devices : ["unknown"]).map(deviceLabel).join(" · ");
const unfinishedCount = (product: Product) => product.started - product.counts.paid - product.counts.paid_later;
const visibleProducts = computed(() => report.value?.products.filter((product) => unfinishedCount(product) > 0) ?? []);
const unfinishedCases = (entries: CheckoutCase[]) => entries.filter((entry) => !isCompleted(entry));
const contactKeys = ["phone", "first_name", "last_name"];
const contactFields = (entry: CheckoutCase): ContactField[] => {
  if (isCompleted(entry)) return [];
  if (entry.contact) return entry.contact;
  return (entry.form_snapshot?.fields ?? []).filter((field) => contactKeys.includes(field.field) && field.value.trim())
    .map((field) => ({ ...field, at: entry.form_snapshot!.at, previous: false }));
};
const phoneLink = (value: string) => {
  const number = value.replace(/[\s()-]/g, "");
  return /^\+?\d{9,15}$/.test(number) ? `tel:${number}` : undefined;
};
const lastIssue = (entry: CheckoutCase): Issue | null => entry.last_issue ??
  [...entry.steps].reverse().find((step) => step.kind === "issue" || step.stage === "form_invalid") ?? null;
const history = (entry: CheckoutCase) => entry.steps.filter((step) => step.stage !== "form_updated");
const otherFields = (entry: CheckoutCase) => isCompleted(entry) ? [] : (entry.form_snapshot?.fields ?? [])
  .filter((field) => !contactKeys.includes(field.field) && field.value.trim());
const caseLabel = (entry: CheckoutCase) => entry.result === "open" ? results.open : entry.label;
const badgeClass = (result: Result) => ({
  "border-error/30 text-error": result === "before_bank" || result === "bank_issue",
  "border-accent-primary/30 text-accent-primary": result === "paid" || result === "paid_later",
  "border-border-default text-text-secondary": result === "open" || result === "bank_pending",
});

onMounted(() => load());
onBeforeUnmount(() => controller?.abort());
</script>

<template>
  <div class="min-w-0" :aria-busy="loading">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <NuxtLink :to="{ path: '/business/carts', query: route.query }" class="mb-3 inline-flex min-h-[44px] items-center text-xs font-semibold underline">კალათები და დამატებების ისტორია →</NuxtLink>
        <h1 class="text-2xl font-bold md:text-3xl">დაწყებული ყიდვები</h1>
        <p class="mt-2 max-w-2xl text-sm leading-7 text-text-secondary">იპოვე მომხმარებლის საკონტაქტო მონაცემები და ნახე, რა შეფერხება დაფიქსირდა შეძენისას.</p>
      </div>
      <button type="button" class="min-h-[44px] rounded-lg border border-border-default px-4 font-semibold disabled:opacity-50" :disabled="loading" @click="load(report?.page, selectedProduct, report?.detail?.page)">განახლება</button>
    </header>

    <form class="business-period-controls mt-6 grid gap-3 rounded-xl border border-border-default bg-surface p-4 sm:grid-cols-2 xl:grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,1.5fr)_minmax(0,1.5fr)_auto]" @submit.prevent="apply">
      <label class="grid gap-2 text-xs font-semibold">
        საწყისი თარიღი
        <input v-model="form.start" type="date" required :max="today" class="min-h-[44px] min-w-0 rounded-lg border border-border-default bg-bg-primary px-3 text-sm" />
      </label>
      <label class="grid gap-2 text-xs font-semibold">
        საბოლოო თარიღი
        <input v-model="form.end" type="date" required :max="today" class="min-h-[44px] min-w-0 rounded-lg border border-border-default bg-bg-primary px-3 text-sm" />
      </label>
      <label class="grid gap-2 text-xs font-semibold">
        პროდუქტი
        <input v-model="form.q" type="search" maxlength="100" placeholder="სახელი ან SKU" class="min-h-[44px] min-w-0 rounded-lg border border-border-default bg-bg-primary px-3 text-sm" />
      </label>
      <label class="grid gap-2 text-xs font-semibold">
        ეტაპი ან შედეგი
        <select v-model="form.result" class="min-h-[44px] min-w-0 rounded-lg border border-border-default bg-bg-primary px-3 text-sm">
          <option value="all">ყველა</option>
          <option v-for="(label, value) in visibleResults" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
      <button type="submit" class="min-h-[44px] self-end rounded-lg bg-accent-primary px-5 font-bold text-text-invert disabled:opacity-50" :disabled="loading">ჩვენება</button>
    </form>

    <p v-if="errorMessage" class="mt-4 rounded-lg border border-error/30 p-4 text-error" role="alert">{{ errorMessage }}</p>
    <p v-if="loading && !report" class="py-10 text-text-muted" role="status">ანგარიში იტვირთება…</p>
    <template v-if="report">
      <p class="mt-5 text-xs text-text-muted">{{ reportDate(report.period.start) }} — {{ reportDate(report.period.end) }} · თბილისის დრო</p>
      <p class="mt-2 text-xs text-text-muted">უახლესი აქტივობა ზემოთაა. ბოლო ჩანაწერის დრო არ ადასტურებს, რომ მომხმარებელი ისევ გვერდზეა.</p>
      <p v-if="report.limited" class="mt-3 text-error" role="status">ამ დიაპაზონში ჩანაწერების ნაწილი ჩანს. სრული სურათისთვის შეამცირე პერიოდი.</p>
      <p v-if="!visibleProducts.length" class="mt-4 rounded-xl border border-border-default bg-surface p-5 text-text-secondary">ამ ფილტრებით დაწყებული ყიდვები ვერ მოიძებნა.</p>

      <section v-for="product in visibleProducts" :key="product.id" class="mt-4 overflow-hidden rounded-xl border border-border-default bg-surface">
        <div class="relative flex w-full flex-wrap items-start justify-between gap-3 p-4 text-left hover:bg-surface-2 md:p-5">
          <div class="min-w-0 [overflow-wrap:anywhere]">
            <span class="block text-base font-bold">{{ product.name }}</span>
            <span v-if="product.sku?.trim()" class="mt-1 flex min-w-0 items-center text-xs text-text-muted">
              <span class="min-w-0">{{ product.sku }}</span>
              <ProductCodeCopy :key="product.sku" class="relative z-10" kind="SKU" :code="product.sku" />
            </span>
            <span v-if="product.last_activity_at" class="mt-1 block text-xs text-text-muted">ბოლო აქტივობა: {{ time(product.last_activity_at) }} · თბილისის დრო</span>
          </div>
          <button
            type="button"
            class="min-h-[24px] font-semibold text-accent-primary after:absolute after:inset-0"
            :aria-label="product.name + ' · ' + (selectedProduct === product.id ? 'დახურვა' : 'ნაბიჯების ნახვა')"
            :aria-expanded="selectedProduct === product.id"
            :disabled="loading"
            @click="toggleProduct(product.id)"
          >
            {{ selectedProduct === product.id ? "დახურვა" : "ნაბიჯების ნახვა" }}
          </button>
        </div>
        <p class="border-t border-border-default px-4 py-3 text-xs text-text-muted md:px-5">
          {{ reportNumber(unfinishedCount(product)) }} დაუმთავრებელი შეძენა
        </p>

        <div v-if="selectedProduct === product.id" class="space-y-4 border-t border-border-default bg-bg-primary p-4 md:p-5">
          <p v-if="loading" role="status" class="text-text-muted">ყიდვის ნაბიჯები იტვირთება…</p>
          <template v-if="report.detail?.id === product.id">
            <article v-for="(entry, index) in unfinishedCases(report.detail.cases)" :key="index" class="rounded-lg border border-border-default bg-surface p-4">
              <header class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-xs text-text-muted">ბოლო აღრიცხული აქტივობა</h3>
                  <time :datetime="lastActivity(entry)" class="mt-1 block font-bold tabular-nums">{{ time(lastActivity(entry)) }} · თბილისის დრო</time>
                  <p class="mt-1 text-xs text-text-muted">{{ entry.source }} · {{ entry.quantity }} ცალი × {{ reportMoney(entry.unit_price) }}</p>
                </div>
                <span class="rounded-md border px-2 py-1 text-xs font-semibold" :class="badgeClass(entry.result)">{{ caseLabel(entry) }}</span>
              </header>

              <div class="mt-4 grid min-w-0 gap-3 lg:grid-cols-2">
                <section v-if="!isCompleted(entry)" class="min-w-0 rounded-lg border border-border-default p-4" aria-label="საკონტაქტო მონაცემები">
                  <h4 class="text-sm font-bold">საკონტაქტო მონაცემები</h4>
                  <dl v-if="contactFields(entry).length" class="mt-3 space-y-3">
                    <div v-for="field in contactFields(entry)" :key="field.field" class="min-w-0">
                      <dt class="text-xs text-text-muted">{{ field.label }}</dt>
                      <dd class="mt-1 whitespace-pre-wrap font-semibold [overflow-wrap:anywhere]">
                        <a v-if="field.field === 'phone' && phoneLink(field.value)" :href="phoneLink(field.value)" data-checkout-support-phone class="inline-flex min-h-[44px] items-center text-lg text-text-primary underline">{{ field.value }}</a>
                        <span v-else>{{ field.value }}</span>
                      </dd>
                      <dd v-if="field.previous" class="mt-1 text-xs text-text-muted">ადრე შეყვანილი · ბოლო ჩანაწერში ველი ცარიელია · {{ time(field.at) }}</dd>
                      <dd v-if="field.truncated" class="mt-1 text-xs text-text-muted">ნაჩვენებია ტექსტის ნაწილი</dd>
                    </div>
                  </dl>
                  <p v-else class="mt-3 text-sm text-text-secondary">საკონტაქტო მონაცემები არ არის აღრიცხული.</p>
                  <p v-if="contactFields(entry).length && !contactFields(entry).some((field) => field.field === 'phone')" class="mt-3 text-xs text-text-muted">ტელეფონის ნომერი არ არის აღრიცხული.</p>
                </section>

                <section class="min-w-0 rounded-lg border border-border-default p-4" :class="{ 'lg:col-span-2': isCompleted(entry) }" aria-label="დაფიქსირებული შეფერხება">
                  <h4 class="text-sm font-bold">{{ isCompleted(entry) ? 'შეფერხება დასრულებამდე' : 'ბოლო დაფიქსირებული შეფერხება' }}</h4>
                  <template v-for="issue in lastIssue(entry) ? [lastIssue(entry)!] : []" :key="issue.at">
                    <ul v-if="issue.form_diagnostics?.fields.length" class="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
                      <li v-for="field in issue.form_diagnostics.fields" :key="field.field"><span class="font-semibold">{{ field.label }}</span> — {{ field.reason }}</li>
                    </ul>
                    <p v-else class="mt-3 text-sm text-text-secondary">{{ issue.label }}<span v-if="issue.stage === 'form_invalid'"> · ველი და მიზეზი უცნობია.</span></p>
                    <time :datetime="issue.at" class="mt-3 block text-xs text-text-muted">{{ time(issue.at) }}</time>
                    <p v-if="!isCompleted(entry)" class="mt-2 text-xs text-text-muted">ეს ბოლო აღრიცხული შეფერხებაა; შესაძლოა მომხმარებელმა შემდეგ ველები შეცვალა.</p>
                  </template>
                  <p v-if="!lastIssue(entry)" class="mt-3 text-sm text-text-secondary">{{ entry.reason || 'კონკრეტული შეცდომა არ არის აღრიცხული.' }}</p>
                </section>
              </div>

              <details class="mt-4 min-w-0 border-t border-border-default pt-2" data-checkout-history>
                <summary class="flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-text-secondary">დეტალები და მოკლე ისტორია</summary>
                <p class="mt-2 text-xs text-text-muted">დაწყება · პირველი აღრიცხული მოქმედება: <time :datetime="entry.started_at">{{ time(entry.started_at) }}</time></p>
                <p class="mt-2 break-words text-xs text-text-muted">აღრიცხული მოწყობილობა: {{ devices(entry) }}</p>
                <p class="mt-2 text-xs text-text-muted">პროდუქტების ჯამი {{ reportMoney(entry.basket_subtotal) }} · შენახული გადახდის მცდელობები {{ entry.payment_attempts }}</p>
                <p v-if="entry.saved_updates" class="mt-2 text-xs text-text-muted">ფორმის მონაცემები ავტომატურად შეინახა {{ entry.saved_updates }}-ჯერ.</p>
                <p class="mt-2 text-xs text-text-muted">ბოლო ნაბიჯი არ ადგენს გვერდიდან გასვლის დროს ან შეწყვეტის მიზეზს. მოწყობილობის ტიპი მიახლოებითია.</p>
                <details v-if="otherFields(entry).length" class="mt-3 min-w-0 rounded-lg border border-border-default p-3 text-xs">
                  <summary class="cursor-pointer font-semibold">სხვა შევსებული მონაცემები</summary>
                  <dl class="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                    <div v-for="field in otherFields(entry)" :key="field.field" class="min-w-0">
                      <dt class="text-text-muted">{{ field.label }}</dt>
                      <dd class="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{{ field.value }}<span v-if="field.truncated"> · ნაჩვენებია ტექსტის ნაწილი</span></dd>
                    </div>
                  </dl>
                </details>
              <ol class="mt-4 space-y-3 border-l border-border-default pl-4">
                <li v-for="(step, stepIndex) in history(entry)" :key="stepIndex">
                  <time :datetime="step.at" class="block text-xs text-text-muted">{{ time(step.at) }}</time>
                  <p class="font-semibold" :class="step.kind === 'issue' ? 'text-error' : ''">{{ step.label }}</p>
                  <p v-if="step.device_type && step.device_type !== 'unknown'" class="text-xs text-text-muted">{{ deviceLabel(step.device_type) }}</p>
                  <div v-if="step.form_diagnostics" class="mt-2 min-w-0 rounded-lg border border-error/25 p-3 text-xs leading-6 [overflow-wrap:anywhere]">
                    <p class="font-semibold">{{ step.form_diagnostics.origin_label }}</p>
                    <p class="text-text-secondary">{{ step.form_diagnostics.payment_label }}<span v-if="step.form_diagnostics.http_status"> · HTTP {{ step.form_diagnostics.http_status }}</span></p>
                    <ul class="mt-1 space-y-1">
                      <li v-for="issue in step.form_diagnostics.fields" :key="issue.field"><span class="font-semibold">{{ issue.label }}</span> — {{ issue.reason }}</li>
                    </ul>
                    <p v-if="step.form_diagnostics.origin === 'browser'" class="mt-1 text-text-muted">ამ დაჭერაზე ფორმის შემოწმებამ გადახდის მოთხოვნის გაგზავნა შეაჩერა.</p>
                    <p class="mt-1 text-text-muted">დეტალები ბრაუზერიდან აღირიცხა; შეყვანილი მონაცემები მომხმარებლის ვინაობას არ ადასტურებს.</p>
                  </div>
                  <p v-else-if="step.stage === 'form_invalid'" class="mt-1 text-xs text-text-muted">ამ შეცდომაზე ველისა და მიზეზის დეტალები არ აღრიცხულა.</p>
                  <details v-if="step.form_snapshot && !isCompleted(entry)" class="mt-2 min-w-0 rounded-lg border border-border-default p-3 text-xs">
                    <summary class="cursor-pointer font-semibold">მონაცემები შეცდომის დროს</summary>
                    <dl class="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                      <div v-for="field in step.form_snapshot.fields" :key="field.field" class="min-w-0">
                        <dt class="text-text-muted">{{ field.label }}</dt>
                        <dd class="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{{ field.value || 'არ არის შევსებული' }}<span v-if="field.truncated"> · ნაჩვენებია ტექსტის ნაწილი</span></dd>
                      </div>
                    </dl>
                  </details>
                  <p v-if="step.delivery != null" class="text-xs text-text-secondary">{{ step.service }} · {{ reportMoney(step.delivery) }}</p>
                  <p v-if="step.checkout" class="text-xs text-text-secondary">{{ step.checkout.service_label }} · მიტანა {{ reportMoney(step.checkout.delivery) }} · სულ {{ reportMoney(step.checkout.total) }}</p>
                </li>
              </ol>
                <p v-if="entry.steps_limited" class="mt-3 text-xs text-text-muted">ნაჩვენებია ბოლო 40 ნაბიჯი.</p>
              </details>
            </article>
            <div v-if="report.detail.pages > 1" class="flex flex-wrap items-center gap-3 text-xs">
              <button type="button" class="min-h-[44px] rounded-lg border border-border-default px-3 disabled:opacity-50" :disabled="loading || report.detail.page === 1" @click="load(report.page, product.id, report.detail.page - 1)">წინა</button>
              <span>ყიდვები · {{ report.detail.page }} / {{ report.detail.pages }}</span>
              <button type="button" class="min-h-[44px] rounded-lg border border-border-default px-3 disabled:opacity-50" :disabled="loading || report.detail.page === report.detail.pages" @click="load(report.page, product.id, report.detail.page + 1)">შემდეგი</button>
            </div>
          </template>
        </div>
      </section>
      <nav v-if="report.pages > 1" class="mt-5 flex flex-wrap items-center gap-3 text-xs" aria-label="პროდუქტების გვერდები">
        <button type="button" class="min-h-[44px] rounded-lg border border-border-default px-4 disabled:opacity-50" :disabled="loading || report.page === 1" @click="showPage(report.page - 1)">წინა</button>
        <span>პროდუქტები · {{ report.page }} / {{ report.pages }}</span>
        <button type="button" class="min-h-[44px] rounded-lg border border-border-default px-4 disabled:opacity-50" :disabled="loading || report.page === report.pages" @click="showPage(report.page + 1)">შემდეგი</button>
      </nav>
      <p class="mt-5 max-w-3xl text-xs leading-6 text-text-muted">აქ ჩანს მხოლოდ დაუმთავრებელი შეძენები. წარმატებით დასრულებული შეძენა სიიდან ქრება, მაშინაც, თუ მანამდე შეფერხება ჰქონდა. 24 საათის განმავლობაში იმავე კალათისა და პროდუქტების მცდელობები ერთად ჩანს. ერთ ყიდვაში რამდენიმე პროდუქტია შესაძლებელი, ამიტომ ის თითოეული მათგანის ქვეშ გამოჩნდება.</p>
    </template>
  </div>
</template>
