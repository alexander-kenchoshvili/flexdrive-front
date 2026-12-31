<script setup lang="ts">
import { reportDate, reportMoney, reportNumber, type BusinessPeriod } from "~/utils/businessReport";
import { audienceDays } from "~/utils/audienceDays";
import type { AnalyticsReport } from "~/utils/businessAnalytics";
import { internalTraffic } from "~/utils/trackingHost";

type Counts = { visitors: number; members: number; sessions: number; views: number };
type Report = {
  totals: Counts & { guests: number; buyers: number };
  daily: (Counts & { day: string })[];
  paths: { path_type: string; people: number }[];
  stages: Record<string, number>;
  attempts: Record<string, number>;
  sources: { source: string; visits: number | null; orders: number; amount: string; profit: string | null }[];
  excluded_payments: number;
  first_event: string | null;
  ga_ready: boolean;
};
const props = defineProps<{ period: BusinessPeriod; section: string; google: AnalyticsReport | null; googleLoading: boolean }>();
const baseURL = useApiBaseUrl();
const report = shallowRef<Report>();
const failed = ref(false);
const internal = ref(false);
const sources: Record<string, string> = {
  direct: "პირდაპირი / წყაროს გარეშე", google: "Google", google_ads: "Google რეკლამა",
  facebook: "Facebook", facebook_ads: "Facebook რეკლამა", instagram: "Instagram",
  instagram_ads: "Instagram რეკლამა", other: "სხვა", unknown: "დაუდგენელი",
};
const steps: Record<string, string> = { product: "ნახა პროდუქტი", cart: "დაამატა კალათაში",
  checkout: "გახსნა გაფორმება", method: "აირჩია გადახდის მეთოდი", submit: "დაადასტურა ფორმა" };
const results: Record<string, string> = { total: "სულ მცდელობა", bank: "ბანკში შეიქმნა", success: "წარმატებული",
  failed: "უარი / გაუქმება / შეცდომა", waiting: "მოლოდინში ან გადასამოწმებელი" };
let generation = 0;
async function load() {
  const id = ++generation;
  failed.value = false;
  report.value = undefined;
  try {
    const data = await $fetch<Report>("/business/store-report/", {
      baseURL, query: { ...props.period }, credentials: "include", cache: "no-store", retry: 0, timeout: 20000,
    });
    if (generation === id) report.value = data;
  } catch { if (generation === id) failed.value = true; }
}
onMounted(() => { internal.value = internalTraffic(); void load(); });
watch(() => props.period, load);
const counts = computed(() => {
  const t = report.value?.totals;
  return t ? { "უნიკალური ბრაუზერები": t.visitors, "ვიზიტები": t.sessions, "გვერდების ნახვები": t.views,
    "მხოლოდ სტუმარი": t.guests, "ანგარიშით შესული": t.members, "მყიდველი ბრაუზერები": t.buyers } : {};
});
const scrollClass = "[scrollbar-width:thin] [scrollbar-color:var(--accent-primary)_transparent] [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-surface [&::-webkit-scrollbar-thumb]:bg-accent-primary [&::-webkit-scrollbar-thumb:hover]:bg-accent-hover [&::-webkit-scrollbar-button]:hidden";
const chartDays = computed(() => {
  if (!report.value && !failed.value) return [];
  const g = props.google;
  const history = !props.googleLoading && g?.period?.start === props.period.start && g.period.end === props.period.end
    ? g.daily : undefined;
  return audienceDays(report.value?.daily || [], history);
});
const chartNote = computed(() => {
  const first = report.value?.daily[0]?.day;
  if (!first) return failed.value ? "FlexDrive-ის ანგარიში მიუწვდომელია. ნაჩვენებია GA4." : "წყარო · GA4. ამ პერიოდში FlexDrive-ის ჩანაწერები ჯერ არ გვაქვს.";
  const source = chartDays.value[0]?.date === first ? "" : "წინა დღეები · GA4. ";
  return source + "FlexDrive · " + reportDate(first) + "-დან თბილისის დროით.";
});
</script>

<template>
  <section class="my-5 rounded-xl border border-border-default bg-surface p-4 md:p-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="font-bold">FlexDrive · {{ section === 'audience' ? 'საიტის აქტივობა' : section === 'journey' ? 'გაფორმება და ბანკის პასუხები' : 'საიდან მოვიდა გაყიდვა' }}</h2>
      <button type="button" class="text-sm font-semibold text-accent-primary underline" @click="load">განახლება</button>
    </div>
    <p v-if="failed" role="alert" class="mt-3 text-sm">მონაცემები ვერ ჩაიტვირთა. სცადე განახლება.</p>
    <p v-else-if="!report" role="status" class="mt-3 text-sm">იტვირთება…</p>
    <template v-else>
      <template v-if="section === 'audience'">
        <div class="my-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div v-for="(value, label) in counts" :key="label" class="rounded-lg bg-surface-2 p-3">
            <p class="text-xs text-text-muted">{{ label }}</p><strong class="text-xl tabular-nums">{{ reportNumber(value) }}</strong>
          </div>
        </div>
        <p class="text-sm">ყიდვის წილი · {{ report.totals.visitors ? (100 * report.totals.buyers / report.totals.visitors).toFixed(1) + '%' : '—' }} · ამ პერიოდში შემოსული ბრაუზერებიდან რამდენს დავუკავშირეთ დადასტურებული გადახდა.</p>
        <details v-if="report.daily.length" class="mt-4">
          <summary class="cursor-pointer text-sm font-semibold">დღეების მიხედვით · თბილისის დრო</summary>
          <div class="mt-3 max-h-80 overflow-auto"><table class="w-full whitespace-nowrap text-right text-sm">
            <thead><tr><th class="p-2 text-left">თარიღი</th><th>უნიკალური</th><th>სტუმარი</th><th>ანგარიშით</th><th>ვიზიტები</th><th>ნახვები</th></tr></thead>
            <tbody><tr v-for="row in report.daily" :key="row.day" class="border-t border-border-default">
              <td class="p-2 text-left">{{ reportDate(row.day) }}</td><td>{{ row.visitors }}</td><td>{{ row.visitors - row.members }}</td><td>{{ row.members }}</td><td>{{ row.sessions }}</td><td>{{ row.views }}</td>
            </tr></tbody>
          </table></div>
        </details>
        <p class="mt-3 text-xs leading-5 text-text-muted">30 წუთის უმოქმედობის შემდეგ ახალი ვიზიტი იწყება. ერთი ბრაუზერი პერიოდში ერთხელ ითვლება, სხვა მოწყობილობა ცალკე. დღის მაჩვენებლები ერთმანეთს არ ემატება. შედარებისთვის ქვემოთ GA4-ის მონაცემებია.</p>
      </template>
      <template v-else-if="section === 'journey'">
        <h3 class="mt-5 text-sm font-bold">უნიკალური ბრაუზერები თითოეულ ეტაპზე</h3>
        <div v-for="(label, key) in steps" :key="key" class="flex justify-between gap-3 border-b border-border-default py-2 text-sm"><span>{{ label }}</span><b>{{ report.stages[key] }}</b></div>
        <p class="mt-2 text-xs text-text-muted">კალათით {{ report.paths.find(p => p.path_type === 'cart')?.people ?? 0 }} · ახლავე ყიდვით {{ report.paths.find(p => p.path_type === 'buy_now')?.people ?? 0 }}. ერთმა ბრაუზერმა შეიძლება ორივე გზა გამოიყენოს ან დატოვოს წინასწარ არჩეული მეთოდი.</p>
        <h3 class="mt-5 text-sm font-bold">ბარათი და კრედო · გადახდის მცდელობები</h3>
        <div v-for="(label, key) in results" :key="key" class="flex justify-between gap-3 border-b border-border-default py-2 text-sm"><span>{{ label }}</span><b>{{ report.attempts[key] ?? 0 }}</b></div>
        <p class="mt-3 text-xs leading-5 text-text-muted">ამოცნობილი ბრაუზერები {{ report.attempts.people }} · ბრაუზერთან დაუკავშირებელი მცდელობები {{ report.attempts.unidentified ?? 0 }}. შედეგი ნაჩვენებია მცდელობის დაწყების თარიღით. ბანკში შექმნა შუალედური ეტაპია. კრედოზე წარმატება ხელმოწერით შექმნილ შეკვეთას ნიშნავს.</p>
      </template>
      <template v-else>
        <div v-if="report.sources.length" class="mt-4 overflow-auto"><table class="w-full whitespace-nowrap text-right text-sm">
          <thead><tr><th class="p-2 text-left">წყარო</th><th class="p-2">ვიზიტები</th><th class="p-2">შეკვეთები</th><th class="p-2">ჩარიცხვა დაბრუნებების შემდეგ</th><th class="p-2">პროდუქტის მოგება</th></tr></thead>
          <tbody><tr v-for="row in report.sources" :key="row.source" class="border-t border-border-default">
            <td class="p-2 text-left">{{ sources[row.source] }}</td><td class="p-2">{{ row.visits ?? '—' }}</td><td class="p-2">{{ row.orders }}</td><td class="p-2">{{ reportMoney(row.amount) }}</td><td class="p-2">{{ reportMoney(row.profit) }}</td>
          </tr></tbody>
        </table></div>
        <p v-else class="mt-4 text-sm">პერიოდში ჩარიცხვები და დაბრუნებები არ არის.</p>
        <p class="mt-3 text-xs leading-5 text-text-muted">შეკვეთის გაფორმების ვიზიტის წყარო. რეკლამა ცალკე ჩანს მხოლოდ შესაბამისი ნიშნით. ძველი და ამოუცნობი წყაროები დაუდგენელია. თანხები ჩარიცხვისა და დაბრუნების თარიღებით, კრედო ამონაწერის დადასტურებით. პროდუქტის მოგება არ მოიცავს რეკლამას, საკომისიოსა და მიტანის ხარჯებს. უცნობი თვითღირებულებისას ჩანს „—“.</p>
        <p v-if="report.excluded_payments" class="mt-2 text-xs">გამორიცხული შიდა ოპერაციები · {{ report.excluded_payments }}</p>
        <p v-if="report.ga_ready === false" class="mt-2 text-xs">GA4-ში სერვერიდან გაყიდვების გადაცემა ჯერ არ არის კონფიგურირებული.</p>
      </template>
      <p class="mt-4 border-t border-border-default pt-3 text-xs leading-5 text-text-muted">
        ვიზიტები აღირიცხება ანალიტიკაზე თანხმობით. {{ report.first_event ? 'პირველი ჩანაწერი ' + new Date(report.first_event).toLocaleDateString('ka-GE', { timeZone: 'Asia/Tbilisi' }) : 'ვიზიტების ისტორია ჯერ არ გვაქვს.' }}
        {{ internal ? 'ამ ბრაუზერის შიდა აქტივობა გამორიცხულია.' : '' }}
      </p>
    </template>
  </section>
  <section v-if="section === 'audience'" class="mb-6 overflow-hidden rounded-xl border border-border-default bg-surface" aria-labelledby="audience-chart-title">
    <div class="p-5 pb-2"><h2 id="audience-chart-title" class="text-base font-bold">ვიზიტები და მომხმარებლები დღეების მიხედვით</h2><p class="mt-2 text-xs leading-5 text-text-muted">{{ chartNote }} <span v-if="report?.daily.length">ერთ ბრაუზერს დღეში ერთხელ ვითვლით. 30 წუთის უმოქმედობის შემდეგ ახალი ვიზიტი იწყება. დღიური უნიკალური მაჩვენებლები არ ჯამდება.</span></p></div>
    <ClientOnly v-if="chartDays.length"><LazyBusinessAudienceChart :daily="chartDays" /></ClientOnly>
    <p v-else class="py-10 text-center text-sm text-text-muted">{{ (!report && !failed) || googleLoading ? 'იტვირთება…' : 'გრაფიკის მონაცემები მიუწვდომელია.' }}</p>
    <details class="p-5 pt-3"><summary class="cursor-pointer text-xs font-semibold text-text-secondary">დღიური მონაცემების ნახვა ცხრილში</summary><div class="mt-4 max-h-[320px] overflow-auto rounded-lg" :class="scrollClass"><table class="w-full text-left text-xs"><thead class="sticky top-0 bg-surface-2 text-text-secondary"><tr><th class="p-3">თარიღი</th><th class="p-3 text-right">ვიზიტები</th><th class="p-3 text-right">მომხმარებლები</th></tr></thead><tbody><tr v-for="day in chartDays" :key="day.date" class="border-t border-border-default"><td class="p-3">{{ reportDate(day.date) }}</td><td class="p-3 text-right tabular-nums">{{ reportNumber(day.sessions) }}</td><td class="p-3 text-right tabular-nums">{{ reportNumber(day.users) }}</td></tr></tbody></table></div></details>
  </section>
</template>
