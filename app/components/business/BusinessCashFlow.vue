<script setup lang="ts">
import { useBusinessResource } from "~/composables/useBusinessResource";
import { reportDate, type BusinessPeriod } from "~/utils/businessReport";

type Currency = "GEL" | "USD" | "EUR";
type Movement = { date: string; amount: string; label: string };
type Group = { label: string; total: string; rows: Movement[] };
type Direction = { total: string; groups: Group[] };
type CashFlow = { currencies?: Currency[] } & (
  | { status: "disconnected" | "restricted" | "busy" | "unavailable" }
  | { status: "ready"; fetched_at: string; currency: Currency; opening: string; closing: string;
      incoming: Direction; outgoing: Direction }
);

const props = defineProps<{ period: BusinessPeriod; revision: number }>();
const emit = defineEmits<{ available: [boolean] }>();
const currency = ref<Currency>("GEL");
const expanded = ref(new Set<string>());
const toggleGroup = (event: Event, key: string) => {
  if ((event.currentTarget as HTMLDetailsElement).open) expanded.value.add(key);
  else expanded.value.delete(key);
};
const currencies = ref<Currency[]>([]);
const { report, loading, errorMessage, load } = useBusinessResource<CashFlow>("/business/cash-flow/");
const request = () => load({ ...props.period, currency: currency.value });
onMounted(request);
watch([() => props.period.start, () => props.period.end, () => props.revision, currency], request);
watch(report, (result) => {
  expanded.value.clear();
  if (!result) return;
  if (result.currencies) currencies.value = result.currencies;
  emit("available", result.status === "ready");
});
watch(errorMessage, (message) => { if (message) emit("available", false); });

const formatter = computed(() => new Intl.NumberFormat("ka-GE", {
  style: "currency", currency: currency.value, minimumFractionDigits: 2, maximumFractionDigits: 2,
}));
const money = (value: string) => formatter.value.format(Number(value));
const updated = computed(() => report.value?.status === "ready" ? new Intl.DateTimeFormat("ka-GE", {
  timeZone: "Asia/Tbilisi", hour: "2-digit", minute: "2-digit",
}).format(new Date(report.value.fetched_at)) : "");
const columns = [
  { key: "incoming", title: "შემოვიდა", sign: "+" },
  { key: "outgoing", title: "გავიდა", sign: "−" },
] as const;
const messages = {
  disconnected: "საქართველოს ბანკის ამონაწერი ჯერ არ არის დაკავშირებული.",
  restricted: "ამ მომხმარებელს საბანკო ამონაწერზე წვდომა არ აქვს.",
  busy: "ბანკი ამონაწერის მოთხოვნას წუთში ერთხელ იღებს. სცადეთ ერთ წუთში.",
  unavailable: "სრული ამონაწერის მიღება ვერ მოხერხდა. სცადეთ მოგვიანებით.",
};
</script>

<template>
  <section
    class="my-5 min-w-0 rounded-xl border border-border-default bg-surface"
    aria-labelledby="bank-flow-title" :aria-busy="loading">
    <header class="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5">
      <h2 id="bank-flow-title" class="text-base font-bold">საქართველოს ბანკი</h2>
      <div v-if="currencies.length > 1" class="flex gap-1" role="group" aria-label="ვალუტა">
        <button
          v-for="code in currencies" :key="code" type="button"
          class="min-h-11 rounded-lg px-3 text-xs font-bold"
          :class="currency === code ? 'bg-accent-soft text-accent-primary' : 'text-text-muted hover:bg-surface-2'"
          :aria-pressed="currency === code" @click="currency = code">{{ code }}</button>
      </div>
    </header>

    <p v-if="loading" class="p-4 text-sm text-text-muted sm:px-5" role="status">ამონაწერი იტვირთება…</p>
    <template v-else-if="report?.status === 'ready'">
      <div class="grid grid-cols-2 items-end gap-4 p-4 sm:px-5 md:grid-cols-4">
        <div class="col-span-2 flex flex-wrap items-end justify-between gap-2 md:contents">
          <div class="min-w-0">
            <p class="text-xs text-text-muted">საწყისი ნაშთი</p>
            <p class="mt-1 break-words text-lg font-semibold tabular-nums">{{ money(report.opening) }}</p>
          </div>
          <div class="min-w-0 md:order-last">
            <p class="text-xs text-text-muted">საბოლოო ნაშთი</p>
            <p class="mt-1 break-words text-xl font-extrabold tabular-nums">{{ money(report.closing) }}</p>
          </div>
        </div>
        <div v-for="col in columns" :key="col.key" class="min-w-0">
          <p class="text-xs text-text-muted">{{ col.title }}</p>
          <p
            class="mt-1 break-words text-lg font-bold tabular-nums"
            :class="col.key === 'incoming' ? 'text-success' : 'text-error'">
            {{ Number(report[col.key].total) ? col.sign : '' }}{{ money(report[col.key].total) }}
          </p>
        </div>
      </div>

      <div class="grid border-t border-border-default md:grid-cols-2 md:divide-x md:divide-border-default">
        <div v-for="col in columns" :key="col.key" class="min-w-0 px-4 py-3 sm:px-5">
          <h3 class="py-1 text-sm font-bold">{{ col.key === "incoming" ? "ჩარიცხვები" : "გადახდები და გადარიცხვები" }}</h3>
          <p v-if="!report[col.key].groups.length" class="py-3 text-xs text-text-muted">ამ პერიოდში მოძრაობა არ ყოფილა.</p>
          <details
            v-for="group in report[col.key].groups" :key="group.label"
            @toggle="toggleGroup($event, col.key + group.label)"
            class="group border-b border-border-muted last:border-0">
            <summary class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 py-2 text-[13px] hover:text-accent-primary">
              <span class="min-w-0 break-words"><span aria-hidden="true" class="mr-2 inline-block text-accent-primary group-open:rotate-90">›</span>{{ group.label }}</span>
              <strong class="shrink-0 tabular-nums">{{ money(group.total) }}</strong>
            </summary>
            <ul v-if="expanded.has(col.key + group.label)" class="max-h-72 overflow-y-auto rounded-lg bg-surface-2 px-3" tabindex="0" :aria-label="group.label">
              <li
                v-for="(row, index) in group.rows" :key="index"
                class="flex flex-wrap items-center justify-between gap-1 border-b border-border-muted py-2 text-xs last:border-0">
                <span class="break-words"><time :datetime="row.date" class="mr-2 text-text-muted">{{ reportDate(row.date) }}</time>{{ row.label }}</span>
                <span class="ml-auto font-semibold tabular-nums">{{ col.sign }}{{ money(row.amount) }}</span>
              </li>
            </ul>
          </details>
        </div>
      </div>
      <p class="border-t border-border-default px-4 py-3 text-xs leading-5 text-text-muted sm:px-5">
        ამონაწერი · {{ reportDate(period.start) }} – {{ reportDate(period.end) }} · განახლდა {{ updated }}
        <span
          v-if="[...report.incoming.groups, ...report.outgoing.groups].some(group => group.label === 'შიდა გადარიცხვები')"
          class="block">შიდა გადარიცხვები შედის ანგარიშის მოძრაობაში.</span>
      </p>
    </template>
    <p v-else class="px-4 py-3 text-sm text-text-muted sm:px-5" role="status">
      {{ errorMessage || (report ? messages[report.status] : "ამონაწერი იტვირთება…") }}
    </p>
  </section>
</template>
