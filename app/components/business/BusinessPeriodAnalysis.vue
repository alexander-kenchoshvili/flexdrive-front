<script setup lang="ts">
import { useBusinessResource } from "~/composables/useBusinessResource";
import { analyticsSource, type AnalyticsReport } from "~/utils/businessAnalytics";
import { marketingMoney, type MarketingReport } from "~/utils/businessMarketing";
import { reportDate, reportMoney, reportNumber, type BusinessPeriod, type ReportSummary } from "~/utils/businessReport";
import type { SearchConsoleReport } from "~/utils/businessSearchConsole";

const props = defineProps<{ period: BusinessPeriod }>();
type Analysis = {
  previous_period: BusinessPeriod;
  shop: ReportSummary;
  previous_shop: ReportSummary;
  net_received_change: string;
  events: { date: string; kind: "peak_receipts" | "peak_refunds"; amount: string }[];
};
type BankGroup = { label: string; total: string };
type BankReport = { status: string; incoming?: { groups: BankGroup[] }; outgoing?: { groups: BankGroup[] } };
type Ads = NonNullable<MarketingReport["ads"]>;
type AdsComparison = { ads?: Ads; previous_ads?: Ads };

const { report: analysis, loading: shopLoading, errorMessage: shopError, load: loadShop } = useBusinessResource<Analysis>("/business/period-analysis/");
const { report: bank, loading: bankLoading, errorMessage: bankError, load: loadBank } = useBusinessResource<BankReport>("/business/cash-flow/");
const { report: traffic, loading: trafficLoading, errorMessage: trafficError, load: loadTraffic } = useBusinessResource<AnalyticsReport>("/business/analytics/");
const { report: google, loading: googleLoading, errorMessage: googleError, load: loadGoogle } = useBusinessResource<SearchConsoleReport>("/business/search-console/");
const { report: marketing, loading: marketingLoading, errorMessage: marketingError, load: loadMarketing } = useBusinessResource<AdsComparison>("/business/decisions/meta/");
const load = () => {
  const dates = { ...props.period };
  return Promise.all([loadShop(dates), loadBank({ ...dates, currency: "GEL" }), loadTraffic(dates), loadGoogle(dates), loadMarketing(dates)]);
};
onMounted(load);
watch(() => [props.period.start, props.period.end], load);

const shopMetrics = [
  { key: "net_received", label: "გადახდებიდან მიღებული თანხა დაბრუნებების შემდეგ" },
  { key: "refunded", label: "კლიენტებისთვის დაბრუნებული თანხა" },
  { key: "paid_orders", label: "გადახდილი შეკვეთები" },
  { key: "product_sales_net", label: "ნაწილების გაყიდვები დღგ-ის გარეშე" },
  { key: "product_cost_net", label: "გაყიდული ნაწილების თვითღირებულება დღგ-ის გარეშე" },
  { key: "product_profit_net", label: "ნაწილების გაყიდვების შედეგი თვითღირებულების შემდეგ, დღგ-ის გარეშე" },
  { key: "courier_payable", label: "კურიერის აღრიცხული ხარჯი" },
  { key: "return_delivery_cost", label: "დაბრუნების მიტანის ხარჯი" },
  { key: "unsaleable_cost_net", label: "გასაყიდად უვარგისი დაბრუნებული ნაწილების ღირებულება დღგ-ის გარეშე" },
];
const periodLabel = (period: BusinessPeriod) => `${reportDate(period.start)} – ${reportDate(period.end)}`;
const shopValue = (summary: ReportSummary, key: string) => key === "paid_orders" ? reportNumber(summary[key]) : reportMoney(summary[key]);
const difference = (amount: number, positive: string, negative: string, unchanged: string) => amount === 0 ? unchanged : `${amount > 0 ? positive : negative} ${reportMoney(Math.abs(amount))}.`;
const bankGroups = (groups: BankGroup[] = []) => groups.filter((group) => group.label !== "შიდა გადარიცხვები");
const amountInCents = (groups: BankGroup[]) => groups.reduce((sum, group) => sum + Math.round(Number(group.total) * 100), 0);
const outgoing = computed(() => bankGroups(bank.value?.outgoing?.groups));
const bankTotals = computed(() => {
  if (bank.value?.status !== "ready" || !bank.value.incoming || !bank.value.outgoing) return null;
  const incoming = amountInCents(bankGroups(bank.value.incoming.groups));
  const spent = amountInCents(outgoing.value);
  return { incoming: incoming / 100, spent: spent / 100, difference: (incoming - spent) / 100 };
});

const ads = computed(() => marketing.value?.ads);
const oldAds = computed(() => marketing.value?.previous_ads);
const adCostPerPurchase = (report?: Ads) => {
  const purchases = Number(report?.summary?.website_purchases);
  return report?.status === "ready" && purchases > 0 ? Number(report.summary?.spend) / purchases : null;
};
const marketingDirection = computed(() => {
  if (ads.value?.status !== "ready" || !ads.value.summary) return "";
  const currentCost = adCostPerPurchase(ads.value), oldCost = adCostPerPurchase(oldAds.value);
  if (currentCost !== null && oldCost !== null && ads.value.currency === oldAds.value?.currency && currentCost > oldCost) {
    return "Meta-ს მიხედვით ერთი შეძენის მოტანა გაძვირდა. კამპანიებში გადაამოწმეთ, გაიზარდა დაწკაპუნების ფასი თუ ნაკლები ვიზიტი დასრულდა შეძენით.";
  }
  const campaign = ads.value.campaigns?.find((row) => row.objective === "OUTCOME_SALES" && Number(row.spend) > 0 && Number(row.website_purchases) === 0);
  return campaign ? `გადაამოწმეთ „${campaign.name}“ — გაყიდვების კამპანიაზე თანხა დაიხარჯა და Meta-ს ამ პერიოდში შეძენა არ დაუფიქსირებია. ნახეთ რეკლამის ბმული, პროდუქტის ხელმისაწვდომობა და ყიდვის გზა.` : "";
});
const misses = computed(() => traffic.value?.search?.no_result_terms?.filter((row) => row.term && row.term !== "(not set)") ?? []);
const googleQueries = computed(() => (google.value?.queries?.rows ?? []).filter((row) => row.query && row.clicks > 0).slice(0, 5));
const events = computed(() => {
  const entries = (analysis.value?.events ?? []).map((event) => ({
    date: event.date,
    label: event.kind === "peak_receipts" ? "გაყიდვებიდან ყველაზე მეტი თანხა შემოვიდა" : "ყველაზე მეტი თანხა დაუბრუნდათ კლიენტებს",
    value: reportMoney(event.amount),
  }));
  if (ads.value?.status === "ready") {
    const peak = (ads.value.daily ?? []).reduce<NonNullable<Ads["daily"]>[number] | null>((best, row) => !best || Number(row.spend) > Number(best.spend) ? row : best, null);
    if (peak && Number(peak.spend) > 0) entries.push({ date: peak.date, label: "Meta-ს რეკლამაზე ყველაზე მეტი დაიხარჯა", value: marketingMoney(peak.spend, ads.value.currency) });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date));
});
const trafficSource = (value: string) => {
  const labels: Record<string, string> = { organic: "ძიება", referral: "სხვა საიტის ბმული", cpc: "ფასიანი რეკლამა" };
  const [source, medium] = value.split(" / ");
  return medium && labels[medium] ? `${source} · ${labels[medium]}` : analyticsSource(value);
};
const recommendations = computed(() => {
  const firstMiss = misses.value[0];
  return [
    marketingDirection.value,
    traffic.value?.status !== "stale" && firstMiss ? `შეამოწმეთ „${firstMiss.term}“ — ამ ფრაზით ${reportNumber(firstMiss.count)} ძიება უშედეგო იყო. გადაამოწმეთ პროდუქტის დასახელება, კატალოგი და მარაგი.` : "",
    bankTotals.value && outgoing.value.some((group) => group.label === "სხვა გასავალი" && Number(group.total) > 0) ? "გადაამოწმეთ „სხვა გასავალი“ ფინანსებში. დაუზუსტებელი გადახდების გარჩევა დაგეხმარებათ გაიგოთ, რაში დაიხარჯა ეს თანხა." : "",
  ].filter(Boolean);
});

const sourceNotices: Record<string, string> = {
  stale: "ნაჩვენებია ბოლო მიღებული მონაცემები. განახლება ვერ მოხერხდა.",
  restricted: "საბანკო ანგარიშის ნახვის უფლება ამ მომხმარებელს არ აქვს.",
  busy: "ბანკის ანგარიში ახლდება. სცადეთ ცოტა ხანში.",
  disconnected: "საბანკო ანგარიში ამ გარემოში არ არის დაკავშირებული.",
  not_configured: "წყარო ამ გარემოში არ არის დაკავშირებული.",
  range_limit: "ამ თარიღებისთვის წყაროს მონაცემები ჯერ არ აქვს ან ისტორიის ფარგლებს სცდება.",
};
const sourceNotice = (status?: string) => sourceNotices[status ?? ""] || "მონაცემები დროებით მიუწვდომელია.";
</script>

<template>
  <div class="space-y-5">
    <section class="rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-shop">
      <h2 id="analysis-shop" class="text-lg font-bold">შემოსავალი და გაყიდვების შედეგი</h2>
      <p v-if="shopLoading" class="mt-3 text-sm" role="status">იტვირთება გაყიდვების ანგარიში…</p>
      <p v-else-if="shopError" class="mt-3 text-sm" role="status">{{ shopError }}</p>
      <template v-else-if="analysis">
        <p class="mt-2 text-sm leading-6">{{ difference(Number(analysis.net_received_change), 'დაბრუნებების შემდეგ მიღებული თანხა გაიზარდა', 'დაბრუნებების შემდეგ მიღებული თანხა შემცირდა', 'დაბრუნებების შემდეგ მიღებული თანხა წინა პერიოდის დონეზეა.') }}</p>
        <p class="mt-1 text-xs text-text-muted">შედარების პერიოდი {{ periodLabel(analysis.previous_period) }}</p>
        <table class="mt-4 w-full table-fixed text-left text-xs sm:text-sm">
          <thead class="border-b border-border-default text-text-muted"><tr><th scope="col" class="w-1/2 py-2">მაჩვენებელი</th><th scope="col" class="py-2 text-right">ამ პერიოდში</th><th scope="col" class="py-2 text-right">წინა პერიოდში</th></tr></thead>
          <tbody><tr v-for="metric in shopMetrics" :key="metric.key" class="border-b border-border-default"><th scope="row" class="py-2 pr-2 font-medium">{{ metric.label }}</th><td class="break-words py-2 pl-1 text-right tabular-nums">{{ shopValue(analysis.shop, metric.key) }}</td><td class="break-words py-2 pl-1 text-right tabular-nums">{{ shopValue(analysis.previous_shop, metric.key) }}</td></tr></tbody>
        </table>
        <p class="mt-3 text-xs leading-5 text-text-muted">გაყიდვების შედეგი მოიცავს ნაწილის გაყიდვის ფასსა და თვითღირებულებას შორის სხვაობას. კომპანიის სრული მოგებისთვის საჭიროა ყველა პერიოდის ხარჯის სრული აღრიცხვა. ტირე აღნიშნავს, რომ თანხის დასათვლელად მონაცემი აკლია.</p>
      </template>
      <NuxtLink :to="{ path: '/business/sales', query: period }" class="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold underline">გაყიდვების დეტალები</NuxtLink>
    </section>

    <section class="rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-bank">
      <h2 id="analysis-bank" class="text-lg font-bold">რა თანხა შემოვიდა და რაში დაიხარჯა</h2>
      <p class="mt-1 text-xs leading-5 text-text-muted">საქართველოს ბანკში ლარით აღრიცხული მოძრაობა, საკუთარ ანგარიშებს შორის გადარიცხვების გამოკლებით. კატეგორიები ბანკის ჩანაწერების მიხედვითაა დაჯგუფებული.</p>
      <p v-if="bankLoading" class="mt-3 text-sm" role="status">იტვირთება საბანკო მოძრაობა…</p>
      <template v-else-if="bankTotals">
        <p class="mt-3 text-sm leading-6">შემოვიდა <strong>{{ reportMoney(bankTotals.incoming) }}</strong> · გავიდა <strong>{{ reportMoney(bankTotals.spent) }}</strong>.</p>
        <p class="mt-1 text-sm">{{ difference(bankTotals.difference, 'შემოსული თანხა გასულს აღემატება', 'გასული თანხა შემოსულს აღემატება', 'შემოსული და გასული თანხები ტოლია.') }}</p>
        <dl v-if="outgoing.length" class="mt-3 divide-y divide-border-default">
          <div v-for="group in outgoing" :key="group.label" class="flex justify-between gap-3 py-2 text-sm"><dt>{{ group.label }}</dt><dd class="shrink-0 tabular-nums">{{ reportMoney(group.total) }}</dd></div>
        </dl>
      </template>
      <p v-else class="mt-3 text-sm">{{ bankError || sourceNotice(bank?.status) }}</p>
      <NuxtLink :to="{ path: '/business/finance', query: period }" class="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold underline">ფინანსების დეტალები</NuxtLink>
    </section>

    <section class="rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-marketing">
      <h2 id="analysis-marketing" class="text-lg font-bold">როგორ იმუშავა რეკლამამ</h2>
      <p v-if="marketingLoading" class="mt-3 text-sm" role="status">იტვირთება Meta-ს რეკლამის ანგარიში…</p>
      <template v-else-if="ads?.summary">
        <p v-if="ads.status === 'stale'" class="mt-2 text-sm">{{ sourceNotice(ads.status) }}</p>
        <p class="mt-3 text-sm leading-6">Meta-ს რეკლამაზე დაიხარჯა <strong>{{ marketingMoney(ads.summary.spend, ads.currency) }}</strong>. რეკლამის ბმულს დააჭირეს {{ reportNumber(ads.summary.link_clicks) }}-ჯერ.</p>
        <p class="mt-1 text-sm leading-6">Meta-ს მიერ რეკლამისთვის მიკუთვნებული შეძენები <strong>{{ reportNumber(ads.summary.website_purchases) }}</strong> · ხარჯი ერთ ასეთ შეძენაზე <strong>{{ marketingMoney(adCostPerPurchase(ads), ads.currency) }}</strong>.</p>
        <p v-if="oldAds?.summary && ['ready', 'empty'].includes(oldAds.status)" class="mt-1 text-xs leading-5 text-text-muted">წინა პერიოდში Meta-ზე დაიხარჯა {{ marketingMoney(oldAds.summary.spend, oldAds.currency) }} და ერთ შეძენაზე ხარჯი იყო {{ marketingMoney(adCostPerPurchase(oldAds), oldAds.currency) }}.</p>
        <dl v-if="ads.campaigns?.length" class="mt-3 divide-y divide-border-default">
          <div v-for="campaign in ads.campaigns.slice(0, 3)" :key="campaign.id" class="grid gap-1 py-2 text-sm sm:grid-cols-2 sm:gap-3"><dt class="break-words">{{ campaign.name }}</dt><dd class="tabular-nums sm:text-right">{{ marketingMoney(campaign.spend, ads.currency) }} · {{ reportNumber(campaign.website_purchases) }} შეძენა Meta-ს მიხედვით</dd></div>
        </dl>
      </template>
      <p v-else class="mt-3 text-sm">{{ marketingError || sourceNotice(ads?.status) }}</p>
      <NuxtLink :to="{ path: '/business/marketing', query: period }" class="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold underline">კამპანიების დეტალები</NuxtLink>
    </section>

    <div class="grid gap-5 lg:grid-cols-3">
      <section class="min-w-0 rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-traffic">
        <h2 id="analysis-traffic" class="text-lg font-bold">საიდან შემოვიდნენ</h2>
        <p v-if="trafficLoading" class="mt-3 text-sm" role="status">იტვირთება ვიზიტები…</p>
        <template v-else-if="traffic?.summary">
          <p v-if="traffic.status === 'stale'" class="mt-2 text-xs">{{ sourceNotice(traffic.status) }}</p>
          <p class="mt-3 text-sm">{{ reportNumber(traffic.summary.totalUsers) }} მომხმარებელი · {{ reportNumber(traffic.summary.sessions) }} ვიზიტი</p>
          <dl class="mt-3 divide-y divide-border-default"><div v-for="row in traffic.sources?.slice(0, 5)" :key="row.source" class="flex justify-between gap-3 py-2 text-sm"><dt class="break-words [overflow-wrap:anywhere]">{{ trafficSource(row.source) }}</dt><dd class="tabular-nums">{{ reportNumber(row.sessions) }}</dd></div></dl>
          <p v-for="warning in traffic.warnings" :key="warning" class="mt-2 text-xs text-text-muted">{{ warning }}</p>
        </template>
        <p v-else class="mt-3 text-sm">{{ trafficError || sourceNotice(traffic?.status) }}</p>
        <NuxtLink :to="{ path: '/business/users', query: { ...period, tab: 'acquisition' } }" class="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold underline">ყველა წყაროს ნახვა</NuxtLink>
      </section>

      <section class="min-w-0 rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-google">
        <h2 id="analysis-google" class="text-lg font-bold">რომელი ძიებიდან დააჭირეს ჩვენს ბმულს</h2>
        <p v-if="googleLoading" class="mt-3 text-sm" role="status">იტვირთება Google-ის ძიებები…</p>
        <template v-else-if="google?.summary">
          <p v-if="google.status === 'stale'" class="mt-2 text-xs">{{ sourceNotice(google.status) }}</p>
          <p class="mt-3 text-sm">{{ reportNumber(google.summary.clicks) }} დაწკაპუნება Google-ის ძიებიდან</p>
          <p v-if="google.period" class="mt-1 text-xs text-text-muted">Google-ის მონაცემები {{ periodLabel(google.period) }}. ზოგი საძიებო ფრაზა დაფარულია.</p>
          <p v-if="google.status !== 'stale' && google.previous?.summary && google.previous_period" class="mt-1 text-xs text-text-muted">წინა პერიოდში ({{ periodLabel(google.previous_period) }}) ჩვენს ბმულებს {{ reportNumber(google.previous.summary.clicks) }}-ჯერ დააჭირეს.</p>
          <dl v-if="googleQueries.length" class="mt-3 divide-y divide-border-default"><div v-for="row in googleQueries" :key="row.query" class="flex justify-between gap-3 py-2 text-sm"><dt class="break-all">{{ row.query }}</dt><dd class="tabular-nums">{{ reportNumber(row.clicks) }}</dd></div></dl>
          <p v-else class="mt-2 text-xs text-text-muted">{{ google.queries?.status === 'ready' ? 'ფრაზების სიაში დაწკაპუნებები არ ჩანს.' : 'საძიებო ფრაზების სია მიუწვდომელია.' }}</p>
        </template>
        <p v-else class="mt-3 text-sm">{{ googleError || google?.message || sourceNotice(google?.status) }}</p>
        <NuxtLink :to="{ path: '/business/google-search', query: period }" class="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold underline">Google-ის ძიების დეტალები</NuxtLink>
      </section>

      <section class="min-w-0 rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-search">
        <h2 id="analysis-search" class="text-lg font-bold">რა ვერ იპოვეს ჩვენს საიტზე</h2>
        <p v-if="trafficLoading" class="mt-3 text-sm" role="status">იტვირთება საიტის შიდა ძიებები…</p>
        <template v-else-if="traffic?.search?.status === 'ready'">
          <p v-if="traffic.status === 'stale'" class="mt-2 text-xs">{{ sourceNotice(traffic.status) }}</p>
          <p class="mt-3 text-sm">{{ reportNumber(traffic.search.no_results) }} ძიება პროდუქტის გარეშე</p>
          <dl v-if="misses.length" class="mt-3 divide-y divide-border-default"><div v-for="row in misses.slice(0, 5)" :key="row.term" class="flex justify-between gap-3 py-2 text-sm"><dt class="break-all">{{ row.term }}</dt><dd class="tabular-nums">{{ reportNumber(row.count) }}</dd></div></dl>
          <p v-else-if="traffic.search.no_results" class="mt-2 text-xs text-text-muted">უშედეგო საძიებო სიტყვების სია მიუწვდომელია.</p>
        </template>
        <p v-else class="mt-3 text-sm">{{ trafficError || traffic?.search?.message || sourceNotice(traffic?.status) }}</p>
        <NuxtLink :to="{ path: '/business/users', query: { ...period, tab: 'search' } }" class="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold underline">შიდა ძიების დეტალები</NuxtLink>
      </section>
    </div>

    <section class="rounded-xl border border-border-default bg-surface p-4 sm:p-6" aria-labelledby="analysis-next">
      <h2 id="analysis-next" class="text-lg font-bold">რა მოხდა და რა გადავამოწმოთ</h2>
      <ul v-if="events.length" class="mt-3 space-y-2 text-sm">
        <li v-for="event in events" :key="event.label"><time :datetime="event.date" class="font-semibold">{{ reportDate(event.date) }}</time> · {{ event.label }} · {{ event.value }}</li>
      </ul>
      <ol v-if="recommendations.length" class="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6"><li v-for="item in recommendations" :key="item">{{ item }}</li></ol>
      <p v-else-if="shopLoading || bankLoading || trafficLoading || marketingLoading" class="mt-3 text-sm" role="status">იტვირთება მონაცემები…</p>
      <p v-else class="mt-3 text-sm text-text-muted">მიღებული მონაცემებით დამატებითი გადასამოწმებელი საკითხი არ გამოვლენილა.</p>
    </section>
  </div>
</template>
