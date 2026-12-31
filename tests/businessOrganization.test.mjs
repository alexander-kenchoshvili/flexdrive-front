import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
const require = createRequire(import.meta.url), ts = require("typescript"), vue = require("vue");
const { parse, compileScript } = require("@vue/compiler-sfc"), { renderToString } = require("@vue/server-renderer");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const execute = (source, globals = {}, mocks = {}) => {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  return new Function("require", "exports", ...Object.keys(globals), `${outputText}\nreturn exports;`)((name) => mocks[name] ?? require(name), {}, ...Object.values(globals));
};
const codeButton = execute(compileScript(parse(read("app/components/catalog/ProductCodeCopy.vue")).descriptor, {
  id: "business-copy-test", inlineTemplate: true,
}).content, {});
const utils = {};
for (const name of ["businessReport", "businessAnalytics", "businessMarketing", "businessRouting", "businessDecisions", "businessInsights", "httpError"]) {
  const mocks = Object.fromEntries(Object.entries(utils).flatMap(([key, value]) => [[key, value], ["./" + key.split("/").pop(), value]]));
  utils[`~/utils/${name}`] = execute(read(`app/utils/${name}.ts`), {}, mocks);
}
const state = (value) => ({ report: vue.ref(value), loading: vue.ref(false), errorMessage: vue.ref(""), load() {} });
const period = { start: "2026-11-01", end: "2026-11-25" };
const render = async (name, props, resources = {}) => {
  const { descriptor } = parse(read(`app/components/business/${name}.vue`));
  const source = compileScript(descriptor, { id: name, inlineTemplate: true }).content;
  const resource = (endpoint) => state(resources[endpoint] ?? null);
  const component = execute(source, { ...vue, shallowRef: (value) => vue.shallowRef(name === "BusinessCheckout" && resources.checkout ? resources.checkout : value), ref: (value) => vue.ref(name === "BusinessCheckout" && value === undefined ? resources.checkout?.detail?.id : value), useBusinessAuth: () => ({ user: vue.ref({ id: 1 }) }), $fetch: { create: () => async () => resources.checkout }, useRoute: () => ({ path: "/business/carts", query: period, hash: "" }), useApiBaseUrl: () => "https://api.flexdrive.ge/api", useBusinessAnalytics: () => state(resources.google), useBusinessMarketing: () => state(resources.meta), navigateTo() {} }, { ...utils, "~/components/catalog/ProductCodeCopy.vue": codeButton, "~/composables/useBusinessResource": { useBusinessResource: resource } }).default;
  const app = vue.createSSRApp(component, props);
  app.component("NuxtLink", { props: ["to"], setup: (p, { slots }) => () => vue.h("a", { href: p.to.path || p.to }, slots.default?.()) });
  app.component("BaseButton", { setup: (_, { slots }) => () => vue.h("button", slots.default?.()) });
  return renderToString(app);
};

test("period analysis shows external bank outflows and Google clicks from the same selection", async () => {
  const html = await render("BusinessPeriodAnalysis", { period }, {
    "/business/period-analysis/": {
      previous_period: { start: "2026-10-01", end: "2026-10-25" },
      shop: { net_received: "140.00", paid_orders: 2, product_cost_net: null },
      previous_shop: { net_received: "100.00", paid_orders: 1 },
      net_received_change: "40.00", events: [{ date: "2026-11-03", kind: "peak_receipts", amount: "140.00" }],
    },
    "/business/cash-flow/": { status: "ready",
      incoming: { groups: [{ label: "საიტიდან ჩარიცხვები", total: "100.00" }, { label: "შიდა გადარიცხვები", total: "900.00" }] },
      outgoing: { groups: [{ label: "რეკლამა", total: "130.00" }, { label: "შიდა გადარიცხვები", total: "800.00" }] },
    },
    "/business/analytics/": { status: "ready", search: { status: "ready", no_results: 4, no_result_terms: [{ term: "Corolla ფარი", count: 4 }] } },
    "/business/search-console/": { status: "ready", period, summary: { clicks: 8 }, queries: { status: "ready", rows: [
      { query: "Corolla ნათურა", clicks: 8, impressions: 120 }, { query: "Only impression", clicks: 0, impressions: 25 },
    ] } },
  });
  for (const content of ["გასული თანხა შემოსულს აღემატება", utils["~/utils/businessReport"].reportMoney(30), "Corolla ნათურა", "8 დაწკაპუნება Google-ის ძიებიდან", "Corolla ფარი", "03.11.2026"]) {
    assert.ok(html.includes(content), content);
  }
  assert.ok(!html.includes("Only impression"));
  assert.ok(!html.includes("შიდა გადარიცხვები"));
});

test("checkout renders concrete field reasons, origin, payment and unknown legacy errors", async () => {
  const checkout = {
    period, products: [{ id: 1, name: "Part", sku: "FD-TEST-1", started: 1, unfinished: 1,
      counts: { open: 0, before_bank: 1, bank_pending: 0, bank_issue: 0, paid: 0, paid_later: 0 } }], page: 1, pages: 1,
    detail: { id: 1, page: 1, pages: 1, cases: [{ started_at: "2026-12-02T06:00:00Z", source: "კალათით", quantity: 1,
      unit_price: "550.00", basket_subtotal: "550.00", payment_attempts: 0, result: "before_bank", label: "ბანკამდე შეჩერდა",
      reason: null, has_checkout_steps: true, steps_limited: false,
      form_snapshot: { at: "2026-12-02T06:03:00Z", fields: [
        { field: "first_name", label: "სახელი", value: "ანა", truncated: false },
        { field: "phone", label: "ტელეფონის ნომერი", value: "+995 555 12 34 56", truncated: false },
        { field: "personal_number", label: "პირადი ნომერი", value: "", truncated: false },
        { field: "note", label: "შენიშვნა", value: "<img src=x onerror=alert(1)>", truncated: true },
      ] }, steps: [
        { at: "2026-12-02T06:01:00Z", label: "ფორმა შევსებას ან შესწორებას ითხოვდა", kind: "issue", stage: "form_invalid", form_diagnostics: null },
        { at: "2026-12-02T06:02:00Z", label: "ფორმა შევსებას ან შესწორებას ითხოვდა", kind: "issue", stage: "form_invalid",
          form_snapshot: { at: "2026-12-02T06:02:00Z", fields: [{ field: "phone", label: "ტელეფონის ნომერი", value: "555123457", truncated: false }] }, form_diagnostics: {
          origin: "browser", origin_label: "ბრაუზერში ველების შემოწმება", payment_label: "ბარათით გადახდა", http_status: null,
          fields: [{ field: "personal_number", label: "პირადი ნომერი", reason: "საჭიროა 11-ნიშნა პირადი ნომერი" }] } },
        { at: "2026-12-02T06:03:00Z", label: "ფორმა შევსებას ან შესწორებას ითხოვდა", kind: "issue", stage: "form_invalid", form_diagnostics: {
          origin: "server", origin_label: "სერვერის პასუხში დაბრუნებული ველის შეცდომა", payment_label: "კრედოს დაყავი", http_status: 400,
          fields: [{ field: "email", label: "ელფოსტა", reason: "ელფოსტის ფორმატი არასწორია" },
            { field: "phone", label: "ტელეფონის ნომერი", reason: "<script>unsafe</script>" }] } },
      ] }] },
  };
  const html = await render("BusinessCheckout", {}, { checkout });
  assert.ok(html.includes("FD-TEST-1"));
  assert.equal(html.match(/aria-label="SKU-ის კოპირება"/g)?.length, 1);
  assert.ok(html.indexOf('aria-label="SKU-ის კოპირება"') < html.indexOf('aria-expanded="true"'));
  for (const text of ["საჭიროა 11-ნიშნა პირადი ნომერი", "ბრაუზერში ველების შემოწმება", "ბარათით გადახდა", "კრედოს დაყავი", "HTTP 400",
    "სერვერის პასუხში დაბრუნებული ველის შეცდომა", "ამ შეცდომაზე ველისა და მიზეზის დეტალები არ აღრიცხულა", "გადახდის მოთხოვნის გაგზავნა შეაჩერა"])
    assert.ok(html.includes(text), text);
  assert.ok(html.includes("&lt;script&gt;unsafe&lt;/script&gt;"));
  assert.ok(!html.includes("<script>unsafe"));
  for (const text of ["საკონტაქტო მონაცემები", "+995 555 12 34 56", "მონაცემები შეცდომის დროს", "555123457", "ნაჩვენებია ტექსტის ნაწილი"]) assert.ok(html.includes(text), text);
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("ანალიტიკაზე თანხმობის შემდეგ"));
});

test("recovered purchases and their steps are excluded even from an older API response", async () => {
  const snapshot = { at: "2026-12-02T06:00:00Z", fields: [{ field: "phone", label: "ტელეფონი", value: "PRIVATE-PHONE", truncated: false }] };
  const checkout = { period, page: 1, pages: 1, products: [{ id: 1, name: "Part", sku: "FD-1", started: 1, unfinished: 0,
    counts: { open: 0, before_bank: 0, bank_pending: 0, bank_issue: 0, paid: 0, paid_later: 1 } }],
    detail: { id: 1, page: 1, pages: 1, cases: [{ started_at: snapshot.at, source: "კალათით", quantity: 1, unit_price: "150.00", basket_subtotal: "150.00",
      payment_attempts: 1, result: "paid_later", label: "შეფერხების შემდეგ წარმატებით დასრულდა", reason: null,
      has_checkout_steps: true, steps_limited: false, form_snapshot: snapshot,
      contact: [{ field: "phone", label: "ტელეფონი", value: "PRIVATE-PHONE", at: snapshot.at, previous: true }],
      steps: [{ at: snapshot.at, label: "ფორმა შევსებას ან შესწორებას ითხოვდა", kind: "issue", stage: "form_invalid", form_snapshot: snapshot,
        form_diagnostics: { origin: "browser", origin_label: "ბრაუზერში ველების შემოწმება", payment_label: "ბარათით გადახდა", http_status: null,
          fields: [{ field: "personal_number", label: "პირადი ნომერი", reason: "საჭიროა 11-ნიშნა პირადი ნომერი" }] } },
        { at: "2026-12-02T06:05:00Z", label: "გაფორმება წარმატებით დასრულდა", kind: "step" }] }] } };
  const html = await render("BusinessCheckout", {}, { checkout });
  assert.ok(!html.includes("შეფერხების შემდეგ წარმატებით დასრულდა"));
  assert.ok(!html.includes("საჭიროა 11-ნიშნა პირადი ნომერი"));
  assert.ok(!html.includes("გაფორმება წარმატებით დასრულდა"));
  assert.ok(!html.includes("PRIVATE-PHONE"));
  assert.ok(!html.includes("მონაცემები შეცდომის დროს"));
  assert.ok(!html.includes('<option value="paid">'));
  assert.ok(!html.includes('<option value="paid_later">'));
});

test("navigation preserves legacy URLs, safe returns and explicit source groups", () => {
  const routing = utils["~/utils/businessRouting"];
  assert.equal(routing.BUSINESS_SECTIONS[0].key, "overview");
  for (const path of ["/business", "/business/checkout", "/business/payments", "/business/carts", "/business/users", "/business/google-search", "/business/marketing", "/business/meta-events", "/business/social", "/business/diagnostics"]) assert.equal(routing.businessReturnPath(path), path);
  assert.equal(routing.businessReturnPath("/business/unknown"), "/business");
  assert.ok(routing.BUSINESS_GROUPS.find((group) => group.label === "ჩვენი მაღაზია").keys.includes("payments"));
  assert.deepEqual(routing.BUSINESS_GROUPS.find((group) => group.label === "Google").keys, ["users", "google-search"]);
  assert.deepEqual(routing.BUSINESS_GROUPS.find((group) => group.label === "Meta").keys, ["marketing", "meta-events", "social"]);
});

test("campaigns use objective-specific results, preserve money units and escape names", async () => {
  const metrics = { spend: "20.00", impressions: 100, clicks: 10, reach: 80, website_purchases: "2", website_purchase_value: "60.00", link_clicks: "6", landing_page_views: "4" };
  const html = await render("BusinessCampaigns", { ads: { status: "ready", currency: "USD", timezone: "Asia/Tbilisi", campaign_metadata_status: "ready", campaigns: [
    { ...metrics, id: "1", name: '<script>private</script>', objective: "OUTCOME_SALES", effective_status: "PAUSED" },
    { ...metrics, id: "2", name: "Traffic", objective: "OUTCOME_TRAFFIC", effective_status: "ACTIVE" },
    { ...metrics, id: "3", name: "Unknown", objective: null, effective_status: null },
  ] } });
  for (const text of ["გაყიდვები", "ვიზიტები", "შეძენები · Meta", "გვერდის ჩატვირთვები", "მიზანი უცნობია", "სტატუსი უცნობია", "ROAS", "USD", "—"]) assert.ok(html.includes(text), text);
  assert.ok(html.includes("&lt;script&gt;")); assert.ok(!html.includes("<script>private"));
});

test("cart views retain quantity, source distinctions, unknown order links and admin detail", async () => {
  const base = { status: "ready", note: "მიმდინარე შიგთავსი", generated_at: "2026-11-25T06:00:00Z", total: 1, page: 1, pages: 1 };
  const current = await render("BusinessCartReport", { period, mode: "contents" }, { "/business/carts/": { ...base, rows: [{ id: 7, owner: "ანგარიშის კალათა", owner_account: { id: 12, name: "<b>ანა</b>", email: "ana@example.com" }, updated_at: base.generated_at, products: 6, units: 8, remaining: 1, items: [{ name: "Part", sku: "FD-01-0001", quantity: 3 }] }] } });
  assert.ok(current.includes("FD-01-0001")); assert.ok(current.includes("× 3")); assert.ok(current.includes("https://api.flexdrive.ge/manager-fd/commerce/cart/7/change/"));
  assert.ok(current.includes("მფლობელი:")); assert.ok(current.includes("ana@example.com"));
  assert.ok(current.includes("&lt;b&gt;ანა&lt;/b&gt;")); assert.ok(!current.includes("<b>ანა</b>"));
  const guest = await render("BusinessCartReport", { period, mode: "contents" }, { "/business/carts/": { ...base, rows: [{ id: 8, owner: "სტუმრის კალათა — ვინაობა უცნობია", owner_account: null, products: 1, units: 1, remaining: 0, items: [] }] } });
  assert.ok(guest.includes("ვინაობა უცნობია")); assert.ok(!guest.includes("მფლობელი:"));
  const additions = await render("BusinessCartReport", { period, mode: "additions" }, { "/business/carts/": { ...base, totals: { additions: 2, units: 5, carts: 1 }, rows: [{ id: 1, at: base.generated_at, name: '<img src=x>', sku: "FD-01-0001", quantity: 2, later_order: null }] } });
  assert.ok(additions.includes("კავშირი ვერ დადასტურდა")); assert.ok(additions.includes("განსხვავებული კალათები")); assert.ok(additions.includes("&lt;img"));
});

test("overview has six linked metrics, a maximum of three facts and source labels", async () => {
  const html = await render("BusinessOverview", { period, shop: { summary: { paid_orders: 1, product_received: "60.00", refunded: "1.00", received: "69.00", refunded_orders: 1 }, previous: {}, comparisons: {}, payment_attention: 4 } }, {
    google: { status: "ready", summary: { sessions: 20 }, search: { status: "ready", no_results: 3 } },
    meta: { status: "partial", ads: { status: "ready", currency: "USD", summary: { spend: "34.27" } } },
    "/business/audience/": { status: "ready", new_users: 12 },
  });
  for (const text of ["დადასტურებული შეკვეთები", "პროდუქტების გაყიდვები", "ახალი მომხმარებლები", "ვიზიტები", "რეკლამის ხარჯი", "საყურადღებო გადახდები", "ჩვენი ბაზა", "Google Analytics", "Meta"]) assert.ok(html.includes(text), text);
  assert.ok(html.includes('/business/payments'));
  assert.equal((html.match(/<li /g) || []).length, 3);
  assert.equal((html.match(/<h3 class="mt-2 text-sm font-semibold"/g) || []).length, 6);
});

test("audience preserves overlapping new/returning totals and missing-data distinction", async () => {
  const html = await render("BusinessAudience", { period }, { "/business/audience/": { status: "ready", new_users: 3, returning_users: 2, first_sources: [{ source: "fb / paid", new_users: 3 }], daily: [{ date: "2026-11-25", new_users: 3, returning_users: 2 }] } });
  assert.ok(html.includes("ჯგუფებსა და დღიურ უნიკალურ მომხმარებლებს არ ვაჯამებთ")); assert.ok(html.includes("fb / paid"));
  const missing = await render("BusinessAudience", { period }, { "/business/audience/": { status: "unavailable", message: "მიუწვდომელია", fetched_at: null } });
  assert.ok(missing.includes("მიუწვდომელია")); assert.ok(!missing.includes("<table"));
});

test("all new report templates and typed scripts compile without a full Nuxt build", () => {
  for (const name of ["BusinessMetaEvents", "BusinessCheckout", "BusinessAudience", "BusinessOverview", "BusinessCartReport", "BusinessCarts", "BusinessCampaigns", "BusinessDiagnostics", "BusinessDiagnosticsStatus", "BusinessGoogleSearch", "BusinessPeriodPage", "BusinessSocial", "BusinessTabs", "BusinessUsers", "BusinessMarketing"]) {
    const { descriptor, errors } = parse(read(`app/components/business/${name}.vue`));
    assert.deepEqual(errors, []);
    if (descriptor.scriptSetup) assert.ok(compileScript(descriptor, { id: name, inlineTemplate: true }).content);
    else assert.ok(descriptor.template);
  }
});


test("cart observation requires consent, production host and external traffic", async () => {
  const source = read("app/composables/commerce/useCommerceApi.ts").replaceAll("import.meta.client", "true").replaceAll("import.meta.server", "false");
  for (const scenario of [
    { consent: true, host: "flexdrive.ge", expected: true },
    { consent: false, host: "flexdrive.ge" },
    { consent: true, host: "preview.flexdrive.ge" },
    { consent: true, host: "flexdrive.ge", internal: true },
    { consent: true, host: "flexdrive.ge", business: true },
  ]) {
    const requests = [];
    const api = execute(source, {
      useCookieConsent: () => ({ analyticsConsentGranted: { value: scenario.consent }, marketingConsentGranted: { value: false } }),
      useBusinessAuth: () => ({ user: { value: scenario.business ? { id: 1 } : null } }),
      window: { location: { hostname: scenario.host } },
      localStorage: { getItem: () => scenario.internal ? "1" : null },
      globalThis: { crypto: { randomUUID: () => "observation-id" } },
    }, {
      "~/utils/trackingHost": { isProductionTrackingHost: (host) => host === "flexdrive.ge" },
      "~/utils/storeActivity": execute(read("app/utils/storeActivity.ts")),
      "~/utils/metaBrowserIdentifiers": { metaBrowserIdentifierHeaders: () => ({}) },
      "~/composables/apiFetch": { apiFetchRaw: async (path, options) => { requests.push({ path, ...options }); return {}; } },
    }).useCommerceApi();
    await api.addCartItem({ product_id: 7, quantity: 2 });
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].body, { product_id: 7, quantity: 2, ...(scenario.expected ? { analytics_consent: true, analytics_event_id: "observation-id" } : {}) });
  }
});


test("Meta events show independent source counts and a denied response never becomes zero", async () => {
  const rows = [{ event: "Purchase", label: "შეძენის მოვლენა", browser: 2, server: 3 }];
  const html = await render("BusinessMetaEvents", {}, { "/business/meta-events/": { status: "ready", rows, sources: { browser: { status: "ready" }, server: { status: "ready" } } } });
  for (const label of ["ბრაუზერი · Pixel", "სერვერი · CAPI", "შეძენის მოვლენა", "რიცხვებს არ ვაჯამებთ", "დომენით გაფილტრული არ არის"]) assert.ok(html.includes(label), label);
  assert.match(html, /tabular-nums">2<\/td>/); assert.match(html, /tabular-nums">3<\/td>/);
  const denied = await render("BusinessMetaEvents", {}, { "/business/meta-events/": { status: "unavailable", rows: [{ ...rows[0], browser: null, server: null }], sources: { browser: { status: "unavailable", message: "წვდომა შესამოწმებელია" }, server: { status: "unavailable" } } } });
  assert.ok(denied.includes("ნულოვან მოვლენებს არ ნიშნავს")); assert.ok(denied.includes("წვდომა შესამოწმებელია"));
  assert.match(denied, /tabular-nums">—<\/td>/); assert.doesNotMatch(denied, /tabular-nums">0<\/td>/);
});

test("checkout highlights the final saved step and timestamp without inventing an exit reason", async () => {
  const html = await render("BusinessCheckout", {}, { checkout: {
    period, page: 1, pages: 1, limited: false,
    products: [{ id: 1, name: "ფარი", sku: "FD-01-0001", started: 1, unfinished: 1, counts: { open: 0, before_bank: 1, bank_pending: 0, bank_issue: 0, paid: 0, paid_later: 0 } }],
    detail: { id: 1, page: 1, pages: 1, cases: [{ started_at: "2026-11-20T06:00:00Z", source: "კალათით", quantity: 1, unit_price: "60.00", basket_subtotal: "60.00", payment_attempts: 0, result: "before_bank", label: "ბანკამდე შეჩერდა", reason: null, has_checkout_steps: true, steps_limited: false,
      steps: [{ at: "2026-11-20T06:00:00Z", label: "გაფორმების გვერდი გაიხსნა", kind: "step" }, { at: "2026-11-20T06:04:00Z", label: "მიტანის ფასი გამოჩნდა", kind: "step" }] }] },
  } });
  assert.ok(html.includes("მიტანის ფასი გამოჩნდა"));
  assert.ok(!html.includes("ბოლო აღრიცხული ნაბიჯი"));
  assert.ok(html.includes('datetime="2026-11-20T06:04:00Z"'));
  assert.ok(html.includes("კონკრეტული შეცდომა არ არის აღრიცხული")); assert.ok(!html.includes("ბანკმა გადახდა უარყო"));
  assert.ok(html.includes("დაწყება · პირველი აღრიცხული მოქმედება"));
  assert.ok(html.includes('datetime="2026-11-20T06:00:00Z"'));
  assert.ok(html.includes("10:00:00")); assert.ok(html.includes("10:04:00"));
  assert.ok(html.includes("აღრიცხული მოწყობილობა: უცნობია"));
  assert.ok(html.includes("არ ადგენს გვერდიდან გასვლის დროს"));
});


test("checkout shows observed devices per step and uses 24-hour Tbilisi times across midnight", async () => {
  const checkout = {
    period, page: 1, pages: 1, limited: false,
    products: [{ id: 1, name: "ფარი", started: 1, unfinished: 0, counts: { open: 1, before_bank: 0, bank_pending: 0, bank_issue: 0, paid: 0, paid_later: 0 } }],
    detail: { id: 1, page: 1, pages: 1, cases: [{ started_at: "2026-11-28T20:52:07Z", source: "ახლავე ყიდვით", quantity: 1, unit_price: "60.00", basket_subtotal: "60.00", payment_attempts: 0, result: "open", label: "გაფორმება ჯერ მიმდინარეობს", reason: null, has_checkout_steps: true, steps_limited: false,
      devices: ["mobile", "desktop"],
      steps: [{ at: "2026-11-28T20:52:07Z", label: "გაფორმების გვერდი გაიხსნა", kind: "step", device_type: "mobile" }, { at: "2026-11-29T14:55:21Z", label: "მიტანის ფასი გამოჩნდა", kind: "step", device_type: "desktop" }] }] },
  };
  const html = await render("BusinessCheckout", {}, { checkout });
  assert.ok(html.includes("00:52:07")); assert.ok(html.includes("18:55:21"));
  assert.doesNotMatch(html, /[AP]M|24:52/);
  assert.ok(html.includes("აღრიცხული მოწყობილობა: ტელეფონი · კომპიუტერი (ლეპტოპი / დესკტოპი)"));
  assert.match(html, /<li[^>]*>[\s\S]*?ტელეფონი[\s\S]*?<\/li>/);
  assert.match(html, /<li[^>]*>[\s\S]*?კომპიუტერი \(ლეპტოპი \/ დესკტოპი\)[\s\S]*?<\/li>/);
  checkout.detail.cases[0].devices = ["unknown", "<script>unsafe</script>"];
  checkout.detail.cases[0].steps[0].device_type = "<script>unsafe</script>";
  const unknown = await render("BusinessCheckout", {}, { checkout });
  assert.ok(unknown.includes("აღრიცხული მოწყობილობა: უცნობია · უცნობია"));
  assert.doesNotMatch(unknown, /<script>|unsafe/);
});

test("checkout header prioritizes authoritative latest activity over its start time", async () => {
  const last = "2026-11-21T06:07:08Z";
  const html = await render("BusinessCheckout", {}, { checkout: {
    period, page: 1, pages: 1, limited: false,
    products: [{ id: 1, name: "ფარი", started: 1, unfinished: 1, last_activity_at: last,
      counts: { open: 0, before_bank: 1, bank_pending: 0, bank_issue: 0, paid: 0, paid_later: 0 } }],
    detail: { id: 1, page: 1, pages: 1, cases: [{ started_at: "2026-11-20T06:00:00Z", last_activity_at: last,
      source: "კალათით", quantity: 1, unit_price: "60.00", basket_subtotal: "60.00", payment_attempts: 0,
      result: "before_bank", label: "ბანკამდე შეჩერდა", reason: null, has_checkout_steps: true, steps_limited: false, steps: [] }] },
  } });
  assert.match(html, /ბოლო აღრიცხული აქტივობა<\/h3><time[^>]*datetime="2026-11-21T06:07:08Z"/);
  assert.ok(html.includes("10:07:08"));
  assert.ok(html.includes("ბოლო აქტივობა:"));
  assert.ok(html.includes('datetime="2026-11-20T06:00:00Z"'));
});

const supportCase = (change = {}) => ({
  started_at: "2026-12-02T06:00:00Z", last_activity_at: "2026-12-02T06:01:00Z", source: "ახლავე ყიდვით",
  quantity: 1, unit_price: "130.00", basket_subtotal: "130.00", payment_attempts: 0, result: "open",
  label: "გაფორმება ჯერ მიმდინარეობს", reason: null, steps: [], steps_limited: false, has_checkout_steps: true,
  ...change,
});
const supportReport = (entry) => ({ period, page: 1, pages: 1, products: [{ id: 1, name: "ფარი", started: 1, unfinished: 1,
  counts: { open: 1, before_bank: 0, bank_pending: 0, bank_issue: 0, paid: 0, paid_later: 0 } }],
  detail: { id: 1, page: 1, pages: 1, cases: [entry] } });

test("contact and exact field reason are visible before the collapsed history without autosave noise", async () => {
  const at = "2026-12-02T06:00:01Z";
  const entry = supportCase({ contact: [
    { field: "phone", label: "ტელეფონის ნომერი", value: "+995 555 12 34 56", at, previous: false },
    { field: "first_name", label: "სახელი", value: "ანა", at, previous: false },
    { field: "last_name", label: "გვარი", value: "ტესტი", at, previous: false },
  ], last_issue: { at, label: "ფორმა შევსებას ითხოვდა", stage: "form_invalid", form_diagnostics: {
    origin: "browser", origin_label: "ბრაუზერში", payment_label: "ბარათით", http_status: null,
    fields: [{ field: "personal_number", label: "პირადი ნომერი", reason: "საჭიროა 11-ნიშნა პირადი ნომერი" }],
  } }, saved_updates: 45, steps: Array.from({ length: 45 }, () => ({ at, stage: "form_updated", kind: "step", label: "შეკვეთის მონაცემები შეივსო ან შეიცვალა" })) });
  const html = await render("BusinessCheckout", {}, { checkout: supportReport(entry) });
  const main = html.split('<details')[0];
  for (const value of ["+995 555 12 34 56", "ანა", "ტესტი", "პირადი ნომერი", "საჭიროა 11-ნიშნა პირადი ნომერი"]) assert.ok(main.includes(value), value);
  assert.ok(main.includes('href="tel:+995555123456"'));
  // Include the global stylesheet: SSR text alone misses display:none links.
  const postcss = require("postcss");
  const { is: matchesSelector } = require("css-select");
  const { Element } = require("domhandler");
  const css = postcss.parse(readFileSync(new URL("../app/assets/css/main.css", import.meta.url), "utf8"));
  const hiddenRules = css.nodes.filter((rule) => rule.type === "rule" && rule.nodes.some(
    (node) => node.type === "decl" && node.prop === "display" && node.value === "none"));
  const tag = main.match(/<a [^>]*href="tel:[^"]+"[^>]*>/)[0];
  const attributes = Object.fromEntries([...tag.matchAll(/([a-z][a-z0-9:-]*)(?:="([^"]*)")?/gi)]
    .map((match) => [match[1], match[2] ?? ""]));
  const phone = new Element("a", attributes);
  assert.equal(hiddenRules.some((rule) => matchesSelector(phone, rule.selector)), false,
    "the actual private phone link must survive global phone-hiding CSS");
  for (const href of ["tel:+995555123456", "TEL:+995555123456"]) {
    assert.equal(hiddenRules.some((rule) => matchesSelector(new Element("a", { href }), rule.selector)), true,
      "public phone links must remain hidden");
  }
  assert.equal(hiddenRules.some((rule) => matchesSelector(new Element("div", { class: "site-contact-phone" }), rule.selector)), true);

  assert.ok(main.includes("გადახდის დაწყება არ დაფიქსირებულა"));
  assert.doesNotMatch(html, /გაფორმება ჯერ მიმდინარეობს|შეკვეთის მონაცემები შეივსო ან შეიცვალა/);
  assert.doesNotMatch(main, /არ არის შევსებული|45-ჯერ|აღრიცხული მოწყობილობა|პროდუქტების ჯამი/);
  assert.match(html, /<details[^>]*data-checkout-history[^>]*>/);
  assert.doesNotMatch(html, /<details[^>]* open/);
  assert.ok(html.includes("45-ჯერ"));
});

test("earlier contact is explicitly dated and empty captures never pretend to contain a phone or error", async () => {
  let entry = supportCase({ contact: [{ field: "phone", label: "ტელეფონი", value: "555123456", at: "2026-12-02T06:00:01Z", previous: true }] });
  let html = await render("BusinessCheckout", {}, { checkout: supportReport(entry) });
  assert.ok(html.split('<details')[0].includes("ადრე შეყვანილი · ბოლო ჩანაწერში ველი ცარიელია"));
  assert.ok(html.includes('href="tel:555123456"'));
  entry = supportCase({ contact: [], last_issue: null, form_snapshot: { at: entry.started_at,
    fields: [{ field: "phone", label: "ტელეფონი", value: "", truncated: false }] } });
  html = await render("BusinessCheckout", {}, { checkout: supportReport(entry) });
  assert.ok(html.includes("საკონტაქტო მონაცემები არ არის აღრიცხული"));
  assert.ok(html.includes("კონკრეტული შეცდომა არ არის აღრიცხული"));
  assert.doesNotMatch(html, /href="tel:|არ არის შევსებული/);
});

test("typed contact is escaped and arbitrary phone text cannot become a link", async () => {
  const entry = supportCase({ contact: [{ field: "phone", label: "ტელეფონი", value: 'javascript:alert(1)', at: "2026-12-02T06:00:01Z", previous: false },
    { field: "first_name", label: "სახელი", value: '<script>unsafe</script>', at: "2026-12-02T06:00:01Z", previous: false }] });
  const html = await render("BusinessCheckout", {}, { checkout: supportReport(entry) });
  assert.ok(html.includes('javascript:alert(1)'));
  assert.ok(html.includes('&lt;script&gt;unsafe&lt;/script&gt;'));
  assert.doesNotMatch(html, /href="(?:javascript|tel):|<script>unsafe/);
});

test("mixed legacy response shows only unfinished cases and their contact, steps and counts", async () => {
  const unfinished = supportCase({ contact: [{ field: "phone", label: "ტელეფონი", value: "555123456", at: "2026-12-02T06:00:00Z", previous: false }],
    steps: [{ at: "2026-12-02T06:00:00Z", label: "UNFINISHED STEP", kind: "step" }] });
  const report = supportReport(unfinished);
  report.products[0].started = 3;
  report.products[0].counts.paid = 1;
  report.products[0].counts.paid_later = 1;
  report.detail.cases.push(supportCase({ result: "paid", label: "PAID LABEL", contact: [{ field: "phone", label: "ტელეფონი", value: "PRIVATE-PAID", previous: false }],
    steps: [{ at: unfinished.started_at, label: "PAID STEP", kind: "step" }] }),
    supportCase({ result: "paid_later", label: "RECOVERED LABEL", steps: [{ at: unfinished.started_at, label: "RECOVERED STEP", kind: "issue" }] }));
  const html = await render("BusinessCheckout", {}, { checkout: report });
  assert.ok(html.includes("555123456"));
  assert.ok(html.includes("UNFINISHED STEP"));
  assert.equal((html.match(/<article /g) || []).length, 1);
  assert.ok(html.includes("1 დაუმთავრებელი შეძენა"));
  assert.doesNotMatch(html, /PRIVATE-PAID|PAID LABEL|PAID STEP|RECOVERED LABEL|RECOVERED STEP/);
});
