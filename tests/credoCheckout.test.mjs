import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const vue = require("vue");
const { parse, compileScript } = require("@vue/compiler-sfc");
const { renderToString } = require("vue/server-renderer");
const storage = new Map();
globalThis.sessionStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
};
function evaluate(source, mocks = {}, globals = {}) {
  const code = ts.transpileModule(source.replaceAll("import.meta.client", "true"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", ...Object.keys(vue), ...Object.keys(globals), code)(
    (name) => mocks[name] ?? (catalogLocaleModules[name] ?? require(name)), exports, ...Object.values(vue), ...Object.values(globals),
  );
  return exports;
}
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const util = evaluate(read("app/utils/credoCheckout.ts"));
const token = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const app = (stage = "processing", overrides = {}) => ({ application_token: token, source: "cart", stage, ...overrides });
const renderer = vue.createRenderer({
  createComment: () => ({}), createText: () => ({}), createElement: () => ({}), insert() {}, remove() {},
  setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null,
});
const flush = async () => { for (let i = 0; i < 8; i++) await vue.nextTick(); };

test("only exact documented bank origins and installment paths can navigate", () => {
  assert.equal(util.safeCredoRedirect("https://ganvadeba.credo.ge/installment/abc"), "https://ganvadeba.credo.ge/installment/abc");
  for (const url of ["http://ganvadeba.credo.ge/installment/a", "https://ganvadeba.credo.ge.attacker.test/installment/a",
    "https://attacker.test/installment/a", "https://user:password@ganvadeba.credo.ge/installment/a", "//ganvadeba.credo.ge/installment/a",
    "https://ganvadeba.credo.ge/installment/../a", "https://ganvadeba.credo.ge/installment/%2e%2e/a",
    "https://ganvadeba.credo.ge/installment/a?token=secret", "https://ganvadeba.credo.ge/installment/a#x",
    "https://ganvadeba.credo.ge/installment/", "javascript:alert(1)", null]) assert.equal(util.safeCredoRedirect(url), null, String(url));
});
test("recovery is isolated by source/account and stores no bank link or buyer details", () => {
  storage.clear();
  util.storeCredoApplication("cart", "guest", token);
  assert.equal(util.readCredoApplication("cart", "guest"), token);
  assert.equal(util.readCredoApplication("buy_now", "guest"), null);
  assert.equal(util.readCredoApplication("cart", "12"), null);
  util.clearCredoApplication("cart", "guest", other);
  assert.equal(util.readCredoApplication("cart", "guest"), token);
  util.clearCredoApplication("cart", "guest", token);
  assert.equal(util.readCredoApplication("cart", "guest"), null);
  util.storeCredoApplication("cart", "guest", "../../orders");
  assert.equal(storage.size, 0);
});
test("corrupt/unavailable storage never blocks financing", () => {
  storage.set("flexdrive:credo-application:cart", "{broken");
  assert.equal(util.readCredoApplication("cart", "guest"), null);
  const saved = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem() { throw Error(); }, setItem() { throw Error(); }, removeItem() { throw Error(); } };
  try { assert.doesNotThrow(() => util.storeCredoApplication("cart", "guest", token)); }
  finally { globalThis.sessionStorage = saved; }
});

function mountStatus(api, localApi = api, clock = { now: 0 }) {
  const timers = new Map(); const delays = new Map(); let next = 0; let state;
  const value = vue.ref(token);
  const module = evaluate(read("app/composables/commerce/useCredoApplicationStatus.ts"), {
    "~/composables/commerce/useCommerceApi": { useCommerceApi: () => ({ getCredoApplicationStatus: localApi, refreshCredoApplication: api }) },
    "~/utils/credoCheckout": util,
  }, {
    setTimeout: (fn, delay) => { timers.set(++next, fn); delays.set(next, delay); return next; },
    clearTimeout: (id) => { timers.delete(id); delays.delete(id); },
    Date: { now: () => clock.now, parse: Date.parse },
  });
  const mounted = renderer.createApp({ setup() { state = module.useCredoApplicationStatus(value); return () => null; } });
  mounted.mount({});
  return { get state() { return state; }, value, timers, delays, clock, unmount: () => mounted.unmount() };
}
test("local status requests do not overlap; late response from old route cannot win", async () => {
  const waiting = [];
  const page = mountStatus((id) => new Promise((resolve) => waiting.push({ id, resolve })));
  assert.equal(waiting.length, 1);
  await page.state.refresh(); assert.equal(waiting.length, 1);
  page.value.value = other; await flush(); assert.equal(waiting.length, 2);
  waiting[1].resolve(app("ready_to_ship", { application_token: other })); await flush();
  waiting[0].resolve(app("rejected")); await flush();
  assert.equal(page.state.application.value.application_token, other);
  assert.equal(page.state.application.value.stage, "ready_to_ship");
  assert.equal(page.timers.size, 0); page.unmount();
});
test("one network failure stays silent, preserves last evidence and never creates an application", async () => {
  let calls = 0;
  const page = mountStatus(async () => { if (++calls === 1) return app(); throw Error("private provider payload"); });
  await flush(); assert.equal(page.state.application.value.stage, "processing");
  await page.state.refresh();
  assert.equal(page.state.application.value.stage, "processing");
  assert.equal(page.state.error.value, null); assert.equal(page.state.notice.value, null);
  assert.equal(page.timers.size, 1); page.unmount(); assert.equal(page.timers.size, 0);
});
for (const stage of ["ready_to_ship", "funding_completed", "rejected", "cancelled", "start_failed", "review"]) {
  test(`status ${stage} stops automatic reads and unmount ignores outstanding work`, async () => {
    const page = mountStatus(async () => app(stage)); await flush();
    assert.equal(page.timers.size, 0); page.unmount();
  });
}
test("returning from the bank refreshes once and removes listeners on unmount", async () => {
  const originalWindow = globalThis.window; const originalDocument = globalThis.document;
  const focus = new Map(); const visibility = new Map(); let calls = 0; let page;
  globalThis.window = { addEventListener: (event, fn) => focus.set(event, fn), removeEventListener: (event) => focus.delete(event) };
  globalThis.document = { hidden: false, addEventListener: (event, fn) => visibility.set(event, fn), removeEventListener: (event) => visibility.delete(event) };
  try {
    page = mountStatus(async () => { calls++; return app(); }); await flush();
    assert.equal(calls, 1);
    globalThis.document.hidden = true; visibility.get("visibilitychange")(); await flush();
    assert.equal(calls, 1);
    globalThis.document.hidden = false; focus.get("focus")(); visibility.get("visibilitychange")(); await flush();
    assert.equal(calls, 2);
    page.unmount(); page = null;
    assert.equal(focus.size, 0); assert.equal(visibility.size, 0);
  } finally {
    page?.unmount();
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});

test("hidden tab never polls bank refresh in the background and resumes on return", async () => {
  const originalDocument = globalThis.document;
  const listeners = new Map(); let page; let calls = 0;
  globalThis.document = { hidden: false, addEventListener: (event, fn) => listeners.set(event, fn), removeEventListener: (event) => listeners.delete(event) };
  try {
    page = mountStatus(async () => { calls++; return app(); }); await flush();
    globalThis.document.hidden = true;
    for (let i = 0; i < 3; i++) {
      const [id, callback] = [...page.timers][0]; page.timers.delete(id); callback(); await flush();
      assert.equal(calls, 1); assert.equal(page.timers.size, 1);
    }
    globalThis.document.hidden = false; listeners.get("visibilitychange")(); await flush();
    assert.equal(calls, 2);
  } finally {
    page?.unmount();
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});

test("invalid token never calls the local API", async () => {
  let calls = 0; const page = mountStatus(async () => { calls++; return app(); }); await flush();
  page.value.value = "../../../orders"; await flush();
  assert.equal(calls, 1); assert.ok(page.state.error.value); page.unmount();
});

function component(path, mocks = {}, globals = {}) {
  const script = compileScript(parse(read(path), { filename: path }).descriptor, { id: path, inlineTemplate: true }).content;
  return evaluate(script, { vue, ...mocks }, globals).default;
}
test("both Georgian choices are native disabled until enabled; selection and busy state render correctly", async () => {
  const Choice = component("app/components/common/BaseChoiceCard.vue");
  const Methods = component("app/components/commerce/CheckoutCredoPaymentMethods.vue", {
    "~/components/common/BaseChoiceCard.vue": { default: Choice },
  });
  const render = (props) => renderToString(vue.createSSRApp(Methods, props));
  const disabled = await render({ modelValue: "card" });
  assert.equal((disabled.match(/disabled/g) || []).length, 2);
  assert.match(disabled, /credo-ge.svg/); assert.match(disabled, /dayavi.svg/);
  const enabled = await render({ enabled: true, quoteReady: true, amountEligible: true, modelValue: "credo_dayavi" });
  assert.doesNotMatch(enabled, /disabled/); assert.match(enabled, /value="credo_dayavi" checked/);
  assert.match(enabled, /კრედოს გვერდზე/);
  const busy = await render({ enabled: true, disabled: true });
  assert.equal((busy.match(/disabled/g) || []).length, 2);
});

for (const [source, path] of [["cart", "app/pages/checkout/index.vue"], ["buy_now", "app/pages/buy-now/checkout.vue"]]) {
  test(`${source} actual submit uses one offer, quoted total and original idempotency key`, async () => {
    const ast = ts.createSourceFile("checkout.ts", parse(read(path)).descriptor.scriptSetup.content, ts.ScriptTarget.ES2022, true);
    const declaration = ast.statements.flatMap((s) => ts.isVariableStatement(s) ? [...s.declarationList.declarations] : [])
      .find((d) => d.name.getText(ast) === "submitForm");
    const calls = []; const key = "original-key"; const events = [];
    const refs = { value: false };
    const mocks = {
      validateSubmit: (fn) => fn, submitPending: refs, cartStore: { initialized: true, isEmpty: false, hasPriceChanges: false },
      buyNowStore: { hasSession: true, requiresConfirmation: false, isCheckoutAvailable: true, initialized: true },
      credoAmount: { value: { eligible: true, minimumLabel: "150" } },
      recordCheckoutProgress() {}, deliveryQuoteReady: { value: true }, deliveryQuoteError: { value: null },
      formError: { value: null }, setErrors() {}, trackAddPaymentInfo() {}, checkoutAnalyticsItems: { value: [] },
      buyNowCheckoutAnalyticsItems: { value: [] }, executeRecaptcha: async () => "captcha",
      buildCheckoutPayload: (v) => ({ payment_method: v.payment_method, delivery_quote_token: "signed-quote", personal_number: "00000000001" }),
      isCredoMethod: util.isCredoMethod, credoOfferForMethod: util.credoOfferForMethod, credoPaymentEnabled: { value: true },
      startCredoApplication: async (...args) => { calls.push(args); return app(); }, getOrCreateKey: () => key,
      syncProfileBackfill: async () => {}, openCredoApplication: async (value, redirect) => events.push([value, redirect]),
      scrollToSubmitFeedback() {},
    };
    const fn = evaluate("exports.submit = " + declaration.initializer.getText(ast), {}, { t: (value) => value, localPath: (path) => path, ...mocks }).submit;
    await fn({ payment_method: "credo_dayavi" });
    assert.equal(calls.length, 1); assert.equal(calls[0][0], source); assert.equal(calls[0][2], key);
    assert.equal(calls[0][1].payment_method, "credo"); assert.equal(calls[0][1].requested_offer, "dayavi");
    assert.equal(calls[0][1].delivery_quote_token, "signed-quote"); assert.equal(events[0][1], true);
    mocks.credoAmount.value.eligible = false;
    for (const method of ["credo_dayavi", "credo_installment"]) {
      await fn({ payment_method: method });
      assert.equal(calls.length, 1);
      assert.match(mocks.formError.value, /150 ₾-დან/);
      assert.equal(refs.value, false);
    }
  });
}




test("actual order success page never emits a Credo Purchase on signature, unknown or test funding", () => {
  const script = parse(read("app/pages/checkout/success/[token].vue")).descriptor.scriptSetup.content;
  const ast = ts.createSourceFile("success.ts", script, ts.ScriptTarget.ES2022, true);
  const declaration = ast.statements.flatMap((s) => ts.isVariableStatement(s) ? [...s.declarationList.declarations] : [])
    .find((d) => d.name.getText(ast) === "trackLoadedPurchase");
  const order = { value: null }; const events = [];
  const track = evaluate("exports.track = " + declaration.initializer.getText(ast), {}, {
    order, trackPurchase: (payload) => events.push(payload), purchaseAnalyticsItems: { value: [] },
  }).track;
  for (const purchase_eligible of [undefined, false]) {
    order.value = { payment_method: "credo", payment_status: "pending", order_number: "FD-REAL", total: "69.00", purchase_eligible };
    track();
  }
  assert.equal(events.length, 0);
  order.value.purchase_eligible = true; track();
  assert.equal(events.length, 1);
  assert.equal(events[0].transactionId, "FD-REAL");
  assert.equal(events[0].value, "69.00");
  assert.equal(events[0].paymentType, "credo");
});

function resultPage({ continueQuery = "1", source = "cart" } = {}) {
  const application = vue.ref(null);
  const route = vue.reactive({ params: { token }, path: `/checkout/credo/${token}`, query: continueQuery ? { continue: continueQuery } : {} });
  const navigations = []; const keys = [];
  const script = parse(read("app/pages/checkout/credo/[token].vue")).descriptor.scriptSetup.content;
  const module = evaluate(script + "; exports.restart = restartCheckout;", {
    "~/composables/commerce/useCheckoutIdempotency": { useCheckoutIdempotency: (kind) => ({ clearKey: () => keys.push(kind) }) },
    "~/composables/commerce/useCredoApplicationStatus": { useCredoApplicationStatus: () => ({ application, pending: vue.ref(false), error: vue.ref(null), refresh() {} }) },
    "~/utils/credoCheckout": util,
  }, {
    definePageMeta() {}, useSeoMeta() {}, useRoute: () => route, useGlobalStore: () => ({ currentUser: null }),
    navigateTo: async (destination, options) => {
      navigations.push([destination, options]);
      if (typeof destination === "object") route.query = destination.query || {};
    },
  });
  return { application, navigations, keys, ...module, source };
}
test("status page consumes legacy continue flag but keeps the local tab open", async () => {
  const page = resultPage();
  page.application.value = app("processing", { redirect_url: "https://ganvadeba.credo.ge/installment/test" }); await flush();
  assert.deepEqual(page.navigations[0], [{ path: `/checkout/credo/${token}`, query: {} }, { replace: true }]);
  assert.equal(page.navigations.length, 1);
  page.application.value = app("awaiting_signature", { redirect_url: "https://ganvadeba.credo.ge/installment/test" }); await flush();
  assert.equal(page.navigations.length, 1);
});
test("recovery and browser Back never automatically redirect to bank; unsafe links are rejected", async () => {
  const page = resultPage({ continueQuery: null });
  page.application.value = app("processing", { redirect_url: "https://ganvadeba.credo.ge/installment/test" }); await flush();
  assert.equal(page.navigations.length, 0);
  page.application.value = app("processing", { redirect_url: "https://attacker.test/installment/test" }); await flush();
  assert.equal(page.navigations.length, 0);
  const template = read("app/pages/checkout/credo/[token].vue");
  assert.match(template, /:href="redirectUrl" target="_blank" rel="noopener noreferrer"/);
  assert.match(template, /ახალ ჩანართში/);
});
for (const [source, keySource, destination] of [["cart", "cart", "/checkout"], ["buy_now", "buy-now", "/buy-now/checkout"]]) {
  test(`${source} restart clears its key only after server-confirmed rejection/cancellation`, async () => {
    const page = resultPage({ continueQuery: null });
    page.application.value = app("processing", { source, can_restart_checkout: false }); await flush();
    await page.restart(); assert.equal(page.keys.length, 0); assert.equal(page.navigations.length, 0);
    page.application.value = app("rejected", { source, can_restart_checkout: true }); await flush();
    await page.restart(); assert.deepEqual(page.keys, [keySource]); assert.equal(page.navigations[0][0], destination);
  });
}

test("trusted signature opens order details automatically but review and malformed order tokens cannot", async () => {
  const page = resultPage({ continueQuery: null });
  page.application.value = app("awaiting_signature", { order_public_token: other }); await flush();
  page.application.value = app("review", { order_public_token: other }); await flush();
  page.application.value = app("ready_to_ship", { ready_to_ship: true, order_public_token: "//attacker.test" }); await flush();
  assert.equal(page.navigations.length, 0);
  page.application.value = app("ready_to_ship", { ready_to_ship: true, order_public_token: other }); await flush();
  assert.deepEqual(page.navigations, [[`/checkout/success/${other}`, { replace: true }]]);
});

test("pending Credo order is never labelled paid", () => {
  const { useCommercePresentation } = evaluate(read("app/composables/commerce/useCommercePresentation.ts"));
  const ui = useCommercePresentation();
  assert.equal(ui.getPaymentStatusLabel("pending", "credo"), "განვადება გაფორმებულია");
  assert.equal(ui.getPaymentStatusLabel("paid", "credo"), "განვადება გაფორმებულია");
  assert.equal(ui.getPaymentStatusLabel("paid", "card"), "გადახდილია");
  assert.equal(ui.getPaymentStatusLabel("cancelled", "credo"), "გადახდა გაუქმებულია");
});

const bankLink = "https://ganvadeba.credo.ge/installment/example";
const continueApplication = () => app("processing", { redirect_url: bankLink });

test("documented no-data waiting is quiet and paused response stops timers, focus reads and reload polling", async () => {
  storage.clear(); util.markCredoBankOpened(token);
  const originalWindow = globalThis.window; const originalDocument = globalThis.document;
  const focus = new Map(); const visibility = new Map(); let calls = 0; let page;
  let response = app("not_found", { redirect_url: bankLink, automatic_check_paused: false });
  globalThis.window = { addEventListener: (event, fn) => focus.set(event, fn), removeEventListener: (event) => focus.delete(event) };
  globalThis.document = { hidden: false, addEventListener: (event, fn) => visibility.set(event, fn), removeEventListener: (event) => visibility.delete(event) };
  try {
    const api = async () => { calls++; return response; };
    page = mountStatus(api, async () => response); await flush();
    assert.equal(page.timers.size, 1); await tickStatus(page);
    assert.equal(calls, 1); assert.equal(page.state.error.value, null); assert.equal(page.state.notice.value, null);
    response = { ...response, automatic_check_paused: true };
    await tickStatus(page); assert.equal(calls, 2); assert.equal(page.timers.size, 0);
    focus.get("focus")(); visibility.get("visibilitychange")(); page.state.startMonitoring(); await flush();
    assert.equal(calls, 2); assert.equal(page.timers.size, 0);
    page.unmount(); page = mountStatus(api, async () => response); await flush();
    assert.equal(calls, 2); assert.equal(page.timers.size, 0);
    assert.equal(page.state.application.value.redirect_url, bankLink);
  } finally {
    page?.unmount(); storage.clear();
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});

test("manual paused refresh is explicit and genuine bank status resumes monitoring", async () => {
  storage.clear(); const calls = [];
  const paused = app("not_found", { redirect_url: bankLink, automatic_check_paused: true });
  const page = mountStatus(async (...args) => {
    calls.push(args); return app("awaiting_signature", { redirect_url: bankLink, checked_at: "2026-11-29T12:00:00Z", automatic_check_paused: false });
  }, async () => paused);
  await flush(); assert.equal(page.timers.size, 0);
  await page.state.refresh(); assert.deepEqual(calls, [[token, true]]);
  assert.equal(page.state.application.value.stage, "awaiting_signature");
  assert.equal(page.timers.size, 1); page.unmount(); storage.clear();
});

async function renderCredoStatus(application) {
  const BaseButton = component("app/components/common/BaseButton.vue");
  const Page = component("app/pages/checkout/credo/[token].vue", {
    "~/components/common/BaseButton.vue": { default: BaseButton },
    "~/composables/commerce/useCheckoutIdempotency": { useCheckoutIdempotency: () => ({ clearKey() {} }) },
    "~/composables/commerce/useCredoApplicationStatus": { useCredoApplicationStatus: () => ({
      application: vue.ref(application),
      pending: vue.ref(false), error: vue.ref(null), notice: vue.ref(null), refresh() {}, startMonitoring() {},
    }) }, "~/utils/credoCheckout": util,
  }, {
    definePageMeta() {}, useSeoMeta() {}, useRoute: () => ({ params: { token }, path: `/checkout/credo/${token}`, query: {} }),
    useGlobalStore: () => ({ currentUser: null }), navigateTo() {},
  });
  const mounted = vue.createSSRApp(Page);
  mounted.component("NuxtLink", { props: ["to"], setup: (props, { slots }) => () => vue.h("a", { href: props.to }, slots.default?.()) });
  return renderToString(mounted);
}

test("no bank link never promises a new tab or suggests a duplicate application", async () => {
  for (const redirect_url of [null, "https://attacker.test/installment/test"]) {
    const html = await renderCredoStatus(app("processing", { redirect_url }));
    assert.match(html, /კრედოს გვერდზე გადასვლა ამჟამად ვერ ხერხდება/);
    assert.match(html, /ახალი განაცხადი არ დაიწყოთ/);
    assert.match(html, /სტატუსის განახლება/);
    assert.doesNotMatch(html, /ახალ ჩანართში|გაგრძელება კრედოში|attacker|ჩექაუთში დაბრუნება/);
  }
});

test("actual paused page keeps existing link and manual refresh with accurate non-cancellation copy", async () => {
  const html = await renderCredoStatus(app("not_found", {
    redirect_url: bankLink, automatic_check_paused: true, label: "კრედოში სტატუსი ჯერ არ დასტურდება.",
  }));
  assert.match(html, /ავტომატური შემოწმება შეჩერებულია/);
  assert.match(html, /სტატუსის განახლება/); assert.ok(html.includes(bankLink));
  assert.doesNotMatch(html, /role="alert"|ჩექაუთში დაბრუნება|დაბრუნებისას სტატუსს ავტომატურად/);
});

const tickStatus = async (page) => {
  const [id, callback] = [...page.timers][0];
  page.clock.now += page.delays.get(id); page.delays.delete(id);
  page.timers.delete(id); callback(); await flush();
};

test("new application loads its saved link without any bank refresh, timer or focus refresh", async () => {
  storage.clear();
  const originalWindow = globalThis.window; const listeners = new Map();
  globalThis.window = { addEventListener: (event, fn) => listeners.set(event, fn), removeEventListener: (event) => listeners.delete(event) };
  let bankCalls = 0; let localCalls = 0; let page;
  try {
    page = mountStatus(() => { bankCalls++; return new Promise(() => {}); }, async () => { localCalls++; return continueApplication(); });
    await flush();
    assert.equal(localCalls, 1); assert.equal(bankCalls, 0);
    assert.equal(page.state.application.value.redirect_url, bankLink);
    assert.equal(page.state.pending.value, false); assert.equal(page.state.error.value, null);
    assert.equal(page.timers.size, 0);
    listeners.get("focus")(); await flush();
    assert.equal(localCalls, 1); assert.equal(bankCalls, 0);
  } finally {
    page?.unmount();
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
  }
});

test("bank click starts monitoring without delaying navigation; one 504 stays silent and preserves link", async () => {
  storage.clear(); let calls = 0;
  const page = mountStatus(async () => {
    if (++calls === 1) throw { response: { status: 504 }, message: "private provider data" };
    return app("awaiting_signature", { redirect_url: bankLink });
  }, async () => continueApplication());
  await flush(); page.state.startMonitoring();
  assert.equal(calls, 0); assert.equal(page.state.pending.value, false);
  assert.equal(util.hasCredoBankOpened(token), true);
  await tickStatus(page);
  assert.equal(calls, 1); assert.equal(page.state.error.value, null);
  assert.equal(page.state.notice.value, null);
  assert.equal(page.state.application.value.redirect_url, bankLink);
  await tickStatus(page);
  assert.equal(calls, 2); assert.equal(page.state.notice.value, null);
  assert.equal(page.state.application.value.stage, "awaiting_signature");
  page.unmount(); storage.clear();
});

test("bank return refreshes only after click and coalesces focus with visibility events", async () => {
  storage.clear();
  const originalWindow = globalThis.window; const originalDocument = globalThis.document;
  const focus = new Map(); const visibility = new Map(); let page; let calls = 0;
  globalThis.window = { addEventListener: (event, fn) => focus.set(event, fn), removeEventListener: (event) => focus.delete(event) };
  globalThis.document = { hidden: false, addEventListener: (event, fn) => visibility.set(event, fn), removeEventListener: (event) => visibility.delete(event) };
  try {
    page = mountStatus(async () => { calls++; return continueApplication(); }, async () => continueApplication());
    await flush();
    focus.get("focus")(); visibility.get("visibilitychange")(); await flush();
    assert.equal(calls, 0);
    page.state.startMonitoring(); globalThis.document.hidden = true;
    visibility.get("visibilitychange")(); await tickStatus(page); assert.equal(calls, 0);
    globalThis.document.hidden = false;
    focus.get("focus")(); visibility.get("visibilitychange")(); await flush();
    assert.equal(calls, 1); assert.equal(page.state.error.value, null);
  } finally {
    page?.unmount(); storage.clear();
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});

test("reload restores monitoring for the same opened application and signature clears the hint", async () => {
  storage.clear(); let calls = 0;
  let page = mountStatus(async () => { calls++; return continueApplication(); }, async () => continueApplication());
  await flush(); page.state.startMonitoring(); page.unmount();
  page = mountStatus(async () => { calls++; return app("ready_to_ship", { ready_to_ship: true }); }, async () => continueApplication());
  await flush(); assert.equal(calls, 0); assert.equal(page.timers.size, 1);
  await tickStatus(page);
  assert.equal(calls, 1); assert.equal(page.timers.size, 0);
  assert.equal(util.hasCredoBankOpened(token), false); page.unmount();
});

test("monitoring hint cannot activate another application and unavailable storage does not block the current tab", async () => {
  storage.clear(); util.markCredoBankOpened(other);
  let calls = 0;
  const page = mountStatus(async () => { calls++; return continueApplication(); }, async () => continueApplication());
  await flush(); assert.equal(page.timers.size, 0); assert.equal(calls, 0);
  const saved = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem() { throw Error(); }, setItem() { throw Error(); }, removeItem() { throw Error(); } };
  try {
    assert.doesNotThrow(() => page.state.startMonitoring());
    await tickStatus(page); assert.equal(calls, 1);
  } finally { globalThis.sessionStorage = saved; page.unmount(); storage.clear(); }
});

test("failed initial local read retries only saved state and stops polling once the link loads", async () => {
  storage.clear(); let bankCalls = 0; let localCalls = 0;
  const page = mountStatus(async () => { bankCalls++; return continueApplication(); }, async () => {
    if (++localCalls === 1) throw { statusCode: 504 };
    return continueApplication();
  });
  await flush(); assert.ok(page.state.error.value); assert.equal(bankCalls, 0);
  await tickStatus(page);
  assert.equal(localCalls, 2); assert.equal(bankCalls, 0);
  assert.equal(page.state.error.value, null); assert.equal(page.timers.size, 0); page.unmount();
});

test("lost access clears the cached bank link and stops automatic refresh; manual retry reads local first", async () => {
  storage.clear(); let localCalls = 0; let bankCalls = 0;
  const page = mountStatus(async () => { bankCalls++; throw { response: { status: 403 } }; }, async () => { localCalls++; return continueApplication(); });
  await flush(); page.state.startMonitoring(); await tickStatus(page);
  assert.equal(bankCalls, 1); assert.equal(page.state.application.value, null);
  assert.ok(page.state.error.value); assert.equal(page.state.notice.value, null); assert.equal(page.timers.size, 0);
  await page.state.refresh(); assert.equal(localCalls, 2); assert.equal(bankCalls, 1);
  page.unmount(); storage.clear();
});

test("an uncertain submission without a continuation link still recovers through status monitoring", async () => {
  storage.clear(); let calls = 0;
  const page = mountStatus(async () => { calls++; return continueApplication(); }, async () => app());
  await flush(); assert.equal(calls, 0); assert.equal(page.timers.size, 1);
  await tickStatus(page); assert.equal(calls, 1);
  assert.equal(page.state.application.value.redirect_url, bankLink); assert.equal(page.timers.size, 1); page.unmount();
});

test("a late bank refresh cannot overwrite another route or mutate state after unmount", async () => {
  storage.clear(); const waiting = [];
  const page = mountStatus(() => new Promise((resolve) => waiting.push(resolve)), async (id) => continueApplicationFor(id));
  function continueApplicationFor(id) { return app("processing", { application_token: id, redirect_url: bankLink }); }
  await flush(); page.state.startMonitoring();
  const pending = page.state.refresh(); assert.equal(waiting.length, 1);
  page.value.value = other; await flush();
  waiting[0](app("rejected")); await pending;
  assert.equal(page.state.application.value.application_token, other); assert.equal(page.state.application.value.stage, "processing");
  page.state.startMonitoring(); const afterUnmount = page.state.refresh();
  page.unmount(); waiting[1](app("ready_to_ship")); await afterUnmount;
  assert.equal(page.state.application.value.stage, "processing"); assert.equal(page.timers.size, 0); storage.clear();
});

test("actual continuation link opens natively, starts monitoring on click and middle-click, and renders transient notice without alert", async () => {
  let starts = 0; const nodes = [];
  const BaseButton = component("app/components/common/BaseButton.vue");
  const Page = component("app/pages/checkout/credo/[token].vue", {
    "~/components/common/BaseButton.vue": { default: BaseButton },
    "~/composables/commerce/useCheckoutIdempotency": { useCheckoutIdempotency: () => ({ clearKey() {} }) },
    "~/composables/commerce/useCredoApplicationStatus": { useCredoApplicationStatus: () => ({
      application: vue.ref(continueApplication()), pending: vue.ref(false), error: vue.ref(null),
      notice: vue.ref("სტატუსის შემოწმება დროებით ფერხდება."), refresh() {}, startMonitoring() { starts++; },
    }) },
    "~/utils/credoCheckout": util,
  }, {
    definePageMeta() {}, useSeoMeta() {},
    useRoute: () => ({ params: { token }, path: `/checkout/credo/${token}`, query: {} }),
    useGlobalStore: () => ({ currentUser: null }), navigateTo() {},
  });
  const host = vue.createRenderer({
    createComment: () => ({}), createText: (text) => ({ text }),
    createElement: (type) => { const node = { type, props: {} }; nodes.push(node); return node; },
    insert() {}, remove() {}, setText() {}, setElementText() {},
    patchProp: (node, key, previous, value) => { node.props[key] = value; },
    parentNode: () => null, nextSibling: () => null,
  });
  const mounted = host.createApp(Page);
  mounted.component("NuxtLink", { props: ["to"], setup: (props, { slots }) => () => vue.h("a", { href: props.to }, slots.default?.()) });
  mounted.mount({});
  const link = nodes.find((node) => node.type === "a" && node.props.href === bankLink);
  assert.ok(link); assert.equal(link.props.target, "_blank"); assert.equal(link.props.rel, "noopener noreferrer");
  const event = { button: 0, preventDefault() { assert.fail("native bank link was blocked"); } };
  link.props.onClick(event); assert.equal(starts, 1);
  link.props.onAuxclick({ ...event, button: 2 }); assert.equal(starts, 1);
  link.props.onAuxclick({ ...event, button: 1 }); assert.equal(starts, 2);
  assert.ok(nodes.some((node) => node.props.role === "status"));
  assert.equal(nodes.some((node) => node.props.role === "alert"), false); mounted.unmount();
});

test("prolonged failures show one stable notice; cached 200 replies cannot fake bank recovery", async () => {
  storage.clear();
  const checked = "2026-11-29T08:00:00.000Z";
  const cached = () => app("processing", { redirect_url: bankLink, checked_at: checked });
  const clock = { now: Date.parse(checked) }; let calls = 0;
  const page = mountStatus(async () => {
    calls++;
    if ([1, 3, 5].includes(calls)) throw { response: { status: 504 }, message: "private query hash" };
    return calls === 7 ? app("awaiting_signature", { redirect_url: bankLink, checked_at: new Date(clock.now).toISOString() }) : cached();
  }, async () => cached(), clock);
  await flush(); page.state.startMonitoring();
  await tickStatus(page);
  assert.equal(page.state.notice.value, null); assert.equal([...page.delays.values()][0], 30000);
  await tickStatus(page); // An unchanged cooldown reply cannot reset failure #1.
  await tickStatus(page);
  assert.equal(page.state.notice.value, null); assert.equal([...page.delays.values()][0], 60000);
  await tickStatus(page); // Another unchanged saved response.
  await tickStatus(page);
  const notice = page.state.notice.value;
  assert.match(notice, /დადასტურების მიღება გვიანდება/); assert.doesNotMatch(notice, /private|hash/);
  assert.equal(page.state.application.value.redirect_url, bankLink);
  assert.equal(page.state.error.value, null); assert.equal([...page.delays.values()][0], 120000);
  await tickStatus(page);
  assert.equal(page.state.notice.value, notice); // No hide/show on cached success.
  await tickStatus(page);
  assert.equal(page.state.notice.value, null); assert.equal(page.state.application.value.stage, "awaiting_signature");
  assert.equal([...page.delays.values()][0], 30000); page.unmount(); storage.clear();
});

test("several failures within a short interval stay silent and cached replies never claim denial", async () => {
  storage.clear();
  const page = mountStatus(async () => { throw { statusCode: 503 }; }, async () => continueApplication());
  await flush();
  for (let i = 0; i < 4; i++) await page.state.refresh();
  assert.equal(page.state.notice.value, null); assert.equal(page.state.error.value, null);
  assert.equal(page.state.application.value.stage, "processing");
  assert.equal(page.state.application.value.redirect_url, bankLink);
  assert.equal([...page.delays.values()][0], 120000); page.unmount(); storage.clear();
});

test("focus and visibility cannot bypass failure backoff; explicit manual refresh remains available", async () => {
  storage.clear(); const originalWindow = globalThis.window; const originalDocument = globalThis.document;
  const focus = new Map(); const visibility = new Map(); let page; let calls = 0;
  globalThis.window = { addEventListener: (event, fn) => focus.set(event, fn), removeEventListener: (event) => focus.delete(event) };
  globalThis.document = { hidden: false, addEventListener: (event, fn) => visibility.set(event, fn), removeEventListener: (event) => visibility.delete(event) };
  try {
    page = mountStatus(async () => { calls++; throw { statusCode: 504 }; }, async () => continueApplication());
    await flush(); page.state.startMonitoring(); await tickStatus(page); assert.equal(calls, 1);
    for (let i = 0; i < 3; i++) {
      focus.get("focus")(); visibility.get("visibilitychange")(); await flush();
    }
    assert.equal(calls, 1); assert.equal(page.state.notice.value, null);
    await page.state.refresh(); assert.equal(calls, 2);
    assert.equal([...page.delays.values()][0], 60000);
  } finally {
    page?.unmount(); storage.clear();
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});

test("known draft and identification are ordinary waiting states and never require a new application", async () => {
  storage.clear(); let checks = 0;
  const page = mountStatus(async () => app("identification", { redirect_url: bankLink, checked_at: new Date(++checks * 1000).toISOString() }), async () => continueApplication());
  await flush(); page.state.startMonitoring();
  for (let i = 0; i < 6; i++) {
    await tickStatus(page);
    assert.equal(page.state.notice.value, null); assert.equal(page.state.error.value, null);
    assert.equal(page.state.application.value.stage, "identification");
  }
  assert.equal(checks, 6); page.unmount(); storage.clear();
});

test("trusted signature clears prolonged delay, stops polling and preserves the existing success flow", async () => {
  storage.clear(); let signed = false;
  const page = mountStatus(async () => {
    if (!signed) throw { statusCode: 504 };
    return app("ready_to_ship", { ready_to_ship: true, order_public_token: other, checked_at: new Date().toISOString() });
  }, async () => continueApplication());
  await flush(); page.state.startMonitoring();
  for (let i = 0; i < 4; i++) await tickStatus(page);
  assert.ok(page.state.notice.value);
  signed = true; await tickStatus(page);
  assert.equal(page.state.notice.value, null); assert.equal(page.state.application.value.ready_to_ship, true);
  assert.equal(page.state.application.value.order_public_token, other); assert.equal(page.timers.size, 0);
  assert.equal(util.hasCredoBankOpened(token), false); page.unmount();
});

test("route change resets prolonged delay and ignores another application's monitoring hint", async () => {
  storage.clear();
  const page = mountStatus(async () => { throw { statusCode: 504 }; }, async (id) => app("processing", { application_token: id, redirect_url: bankLink }));
  await flush(); page.state.startMonitoring();
  for (let i = 0; i < 4; i++) await tickStatus(page);
  assert.ok(page.state.notice.value);
  page.value.value = other; await flush();
  assert.equal(page.state.application.value.application_token, other);
  assert.equal(page.state.notice.value, null); assert.equal(page.timers.size, 0);
  page.unmount(); storage.clear();
});

test("minimum compares exact final GEL totals and fails closed for invalid amounts", () => {
  for (const [total, eligible, shortfall] of [
    ["0.00", false, "150"], ["149.99", false, "0.01"], ["150.00", true, "0"],
    ["150.01", true, "0"], ["126.00", false, "24"], ["149.90", false, "0.10"],
  ]) {
    const value = util.credoAmountEligibility(total);
    assert.equal(value.eligible, eligible, total);
    assert.equal(value.shortfallLabel, shortfall, total);
  }
  for (const total of ["NaN", "", "-1", "149.999", "Infinity"]) {
    assert.equal(util.credoAmountEligibility(total).eligible, false);
  }
  assert.equal(util.credoAmountEligibility("149.99", "0").eligible, false);
  assert.equal(util.credoAmountEligibility("150.00", "bad").eligible, true);
});

test("both actual financing radios show compact minimum copy and stay disabled below the threshold", async () => {
  const Choice = component("app/components/common/BaseChoiceCard.vue");
  const Methods = component("app/components/commerce/CheckoutCredoPaymentMethods.vue", {
    "~/components/common/BaseChoiceCard.vue": { default: Choice },
  });
  const render = (props) => renderToString(vue.createSSRApp(Methods, { enabled: true, ...props }));
  const below = await render({ quoteReady: true, amountEligible: false, minimumLabel: "150" });
  assert.equal((below.match(/disabled/g) || []).length, 2);
  assert.equal((below.match(/ხელმისაწვდომია 150 ₾-დან/g) || []).length, 2);
  assert.doesNotMatch(below, /checkout-payment-option--credo-enabled/);
  const waiting = await render({ quoteReady: false, amountEligible: true });
  assert.equal((waiting.match(/disabled/g) || []).length, 2);
  assert.match(waiting, /ჯერ გამოთვალე მიწოდების ფასი/);
  const ready = await render({ quoteReady: true, amountEligible: true });
  assert.doesNotMatch(ready, /disabled/);
});

for (const path of ["app/pages/checkout/index.vue", "app/pages/buy-now/checkout.vue"]) {
  test(`${path} actual amount watcher clears a financing selection only after the final quote`, async () => {
    const ast = ts.createSourceFile("page.ts", parse(read(path)).descriptor.scriptSetup.content, ts.ScriptTarget.ES2022, true);
    const watcher = ast.statements.find((s) => ts.isExpressionStatement(s) && s.getText(ast).startsWith("watch([deliveryQuoteReady, credoAmount, paymentMethod]"));
    assert.ok(watcher);
    const amount = vue.ref(util.credoAmountEligibility("150.00"));
    const ready = vue.ref(true); const method = vue.ref("credo_dayavi"); const reset = vue.ref(false);
    let clears = 0;
    const { stop } = evaluate("exports.stop = " + watcher.expression.getText(ast), {}, {
      credoAmount: amount, deliveryQuoteReady: ready, paymentMethod: method, credoSelectionReset: reset,
      clearKey() { clears++; }, setFieldValue(name, value) { assert.equal(name, "payment_method"); method.value = value; },
      isCredoMethod: util.isCredoMethod,
    });
    ready.value = false; amount.value = util.credoAmountEligibility("140.00"); await flush();
    assert.equal(method.value, "credo_dayavi"); assert.equal(clears, 0);
    ready.value = true; await flush();
    assert.equal(method.value, "card"); assert.equal(clears, 1); assert.equal(reset.value, true);
    amount.value = util.credoAmountEligibility("160.00"); await flush();
    assert.equal(method.value, "card"); assert.equal(reset.value, false);
    method.value = "credo_installment"; await flush();
    amount.value = util.credoAmountEligibility("149.99"); await flush();
    assert.equal(method.value, "card"); assert.equal(clears, 2);
    stop();
  });
}
