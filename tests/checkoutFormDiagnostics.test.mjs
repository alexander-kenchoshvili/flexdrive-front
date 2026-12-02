import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript"), vue = require("vue");
const { parse } = require("@vue/compiler-sfc");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const execute = (source, globals = {}, mocks = {}) => {
  const code = ts.transpileModule(source.replaceAll("import.meta.client", "true"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", ...Object.keys(globals), code)(
    (name) => mocks[name] ?? require(name), exports, ...Object.values(globals),
  );
  return exports;
};
const helpers = execute(read("app/utils/checkoutFormDiagnostics.ts"));
const snapshotHelpers = execute(read("app/utils/checkoutSnapshot.ts"));
const { checkoutSchema } = execute(read("app/composables/useCommerceValidationSchemas.ts")).useCommerceValidationSchemas();
const renderer = vue.createRenderer({
  createComment: () => ({}), createText: () => ({}), createElement: () => ({}), insert() {}, remove() {},
  setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null,
});
const flush = async () => { for (let i = 0; i < 12; i++) await vue.nextTick(); await new Promise((r) => setTimeout(r, 0)); };

test("real checkout schema errors become safe field codes without messages or submitted values", () => {
  const data = { buyer_type: "individual", first_name: "", last_name: "", personal_number: "PRIVATE-ID", email: "PRIVATE-EMAIL",
    phone: "PRIVATE-PHONE", company_name: "", company_identification_code: "", company_is_vat_registered: null,
    delivery_region_id: null, delivery_city_id: null, delivery_service_slug: "standard", city: "", address_line: "",
    terms_accepted: false, payment_method: "card", note: "PRIVATE-NOTE" };
  const result = checkoutSchema.safeParse(data);
  assert.equal(result.success, false);
  const errors = Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
  const diagnostic = helpers.checkoutFormDiagnostics(errors, "browser", "card");
  for (const [field, code] of [["first_name", "required"], ["personal_number", "invalid_format"], ["phone", "invalid_format"],
    ["delivery_city_id", "selection_required"], ["terms_accepted", "acceptance_required"]]) {
    assert.ok(diagnostic.fields.some((issue) => issue.field === field && issue.code === code));
  }
  assert.doesNotMatch(JSON.stringify(diagnostic), /PRIVATE|შეიყვანე|value|message/);
});

test("unexpected errors are generic and unknown keys and methods cannot enter diagnostics", () => {
  const diagnostic = helpers.checkoutFormDiagnostics({ phone: "PRIVATE RESPONSE WITH CUSTOMER DATA", PRIVATE: "secret", email: "" }, "server", "PRIVATE-METHOD", 400);
  assert.deepEqual(diagnostic, { origin: "server", payment_method: "unknown", fields: [{ field: "phone", code: "invalid" }], http_status: 400 });
  assert.equal(helpers.checkoutFormDiagnostics({ PRIVATE: "secret" }, "browser", "card"), null);
  assert.equal(helpers.checkoutFormDiagnostics({ phone: "error" }, "browser", { toString: () => "card", value: "PRIVATE" }).payment_method, "unknown");
  assert.equal(helpers.checkoutFormDiagnostics({ phone: "This field is required." }, "browser", "card", 400).http_status, undefined);
  for (const status of [200, 600, NaN, "400"]) assert.equal(helpers.checkoutFormDiagnostics({ phone: "error" }, "server", "card", status).http_status, undefined);
  assert.equal(helpers.checkoutFormDiagnostics({ address_line: "Ensure this field has no more than 255 characters." }, "server", "card", 400).fields[0].code, "too_long");
});

function mountProgress({ source = "cart", consent = true, host = "flexdrive.ge", internal = false, staff = false, fail = false, formValues = null } = {}) {
  const requests = [], analyticsConsentGranted = vue.ref(consent), basket = vue.ref("basket-one");
  const customer = vue.ref("guest"), ready = vue.ref(true), timers = [], listeners = new Map();
  let now = 100000;
  const { useCheckoutProgress } = execute(read("app/composables/commerce/useCheckoutProgress.ts"), {
    ...vue, useCookieConsent: () => ({ analyticsConsentGranted }), useBusinessAuth: () => ({ user: vue.ref(staff ? { id: 1 } : null) }),
    useApiBaseUrl: () => "/api",
    window: { location: { hostname: host }, addEventListener: (name, cb) => listeners.set(name, cb), removeEventListener: (name) => listeners.delete(name) },
    document: { cookie: "csrftoken=local-csrf", visibilityState: "hidden", addEventListener: (name, cb) => listeners.set(name, cb), removeEventListener: (name) => listeners.delete(name) },
    Date: { now: () => now }, setTimeout: (cb, delay) => { const timer = { cb, delay, active: true }; timers.push(timer); return timer; }, clearTimeout: (timer) => { timer.active = false; },
    localStorage: { getItem: () => internal ? "1" : null },
    $fetch: { create: () => async (path, options) => { requests.push({ path, ...options }); if (fail) throw Error("diagnostics offline"); } },
  }, { "~/utils/checkoutFormDiagnostics": helpers, "~/utils/checkoutSnapshot": snapshotHelpers, "~/utils/trackingHost": { isProductionTrackingHost: (name) => name === "flexdrive.ge" } });
  let progress;
  const app = renderer.createApp({ setup() { progress = useCheckoutProgress(source, ready, basket, vue.ref(null), vue.ref(null), formValues ? { values: () => ({ ...formValues }), owner: () => customer.value } : undefined); return () => null; } });
  app.mount({});
  return { progress, requests, app, analyticsConsentGranted, basket, customer, ready, timers, listeners,
    runTimer: async () => { const timer = timers.find((entry) => entry.active); assert.ok(timer); timer.active = false; now += timer.delay; timer.cb(); await flush(); } };
}

test("actual observation collector retains changed fields, reasons, origin and method on both sources", async () => {
  for (const source of ["cart", "buy_now"]) {
    const current = mountProgress({ source });
    try {
      const errors = { phone: "შეიყვანე ტელეფონის ნომერი." };
      current.progress.recordFormInvalid(errors, "browser", "card");
      current.progress.recordFormInvalid(errors, "browser", "card");
      current.progress.recordFormInvalid({ phone: "PRIVATE UNKNOWN ERROR" }, "browser", "card");
      current.progress.recordFormInvalid({ personal_number: "შეიყვანე 11-ნიშნა პირადი ნომერი." }, "browser", "card");
      current.progress.recordFormInvalid(errors, "server", "card", 400);
      current.progress.recordFormInvalid(errors, "browser", "credo_dayavi");
      await flush();
      const issues = current.requests.filter((r) => r.body?.stage === "form_invalid");
      assert.equal(issues.length, 5);
      assert.ok(issues.every((r) => r.body.source === source && r.body.analytics_consent && r.keepalive));
      assert.equal(issues[3].body.form_diagnostics.http_status, 400);
      assert.doesNotMatch(JSON.stringify(issues), /PRIVATE|message|value/);
    } finally { current.app.unmount(); }
  }
});

test("operational diagnostics retain internal traffic, host and staff exclusions", async () => {
  for (const options of [{ internal: true }, { staff: true }, { host: "localhost" }]) {
    const current = mountProgress(options);
    try { current.progress.recordFormInvalid({ phone: "error" }, "browser", "card"); await flush(); assert.equal(current.requests.length, 0); }
    finally { current.app.unmount(); }
  }
});

test("diagnostic failures remain detached from checkout and never trigger a payment request", async () => {
  const current = mountProgress({ fail: true });
  try {
    assert.equal(current.progress.recordFormInvalid({ phone: "error" }, "server", "card", 400), undefined);
    await flush();
    assert.ok(current.requests.every((r) => r.path === "/business/checkout-progress/"));
  } finally { current.app.unmount(); }
});

test("snapshot allowlist preserves exact invalid/partial fields, empty corrections and bounded Unicode text", () => {
  const snapshot = snapshotHelpers.checkoutSnapshot({ first_name: "  ანა  ", phone: "+995 555 12 34 56", personal_number: "12",
    email: "bad-email", password: "SECRET", card_number: "SECRET", csrf_token: "SECRET", terms_accepted: false,
    company_is_vat_registered: false, note: "😀".repeat(3000), delivery_region_id: 1, delivery_city_id: null });
  assert.equal(snapshot.values.first_name, "  ანა  ");
  assert.equal(snapshot.values.phone, "+995 555 12 34 56");
  assert.equal(snapshot.values.personal_number, "12");
  assert.equal(snapshot.values.terms_accepted, false);
  assert.equal(snapshot.values.company_is_vat_registered, false);
  assert.equal(Array.from(snapshot.values.note).length, 2048);
  assert.deepEqual(snapshot.truncated_fields, ["note"]);
  assert.doesNotMatch(JSON.stringify(snapshot), /SECRET|csrf|card_number|password/);
});

test("both sources autosave typed fields without analytics consent and preserve clearing", async () => {
  for (const source of ["cart", "buy_now"]) {
    const values = vue.reactive({ first_name: "", phone: "", personal_number: "", payment_method: "card", buyer_type: "individual", terms_accepted: false });
    const current = mountProgress({ source, consent: false, formValues: values });
    try {
      await flush();
      assert.equal(current.requests.length, 1);
      assert.equal(current.requests[0].body.operational_checkout, true);
      assert.equal(current.requests[0].body.analytics_consent, false);
      values.first_name = "ანა"; values.phone = "555123456";
      await flush(); await current.runTimer();
      let saved = current.requests.filter((r) => r.body?.stage === "form_updated");
      assert.equal(saved.length, 1);
      assert.equal(saved[0].body.form_snapshot.values.phone, "555123456");
      values.phone = "555123457";
      await flush(); await current.runTimer();
      values.first_name = ""; values.phone = "";
      await flush(); current.listeners.get("focusout")(); await flush();
      saved = current.requests.filter((r) => r.body?.stage === "form_updated");
      assert.equal(saved.at(-1).body.form_snapshot.values.phone, "");
      assert.equal(saved.at(-1).body.form_snapshot.values.first_name, "");
      assert.ok(saved.every((r) => r.keepalive && r.body.analytics_consent === false));
      values.first_name = "ანა"; values.phone = "555123456";
      current.progress.flushForm(); await flush();
      saved = current.requests.filter((r) => r.body?.stage === "form_updated");
      assert.equal(saved.at(-1).body.form_snapshot.values.phone, "555123456");
      assert.notEqual(saved[0].body.observation_id, saved.at(-1).body.observation_id);
      const count = saved.length;
      current.progress.flushForm(); await flush();
      assert.equal(current.requests.filter((r) => r.body?.stage === "form_updated").length, count);
    } finally { current.app.unmount(); }
  }
});

test("error captures retain the moment's fields even after values change before the queue sends", async () => {
  const values = vue.reactive({ first_name: "ანა", phone: "555123456", personal_number: "" });
  const current = mountProgress({ consent: false, formValues: values });
  try {
    current.progress.recordFormInvalid({ personal_number: "შეიყვანე 11-ნიშნა პირადი ნომერი." }, "browser", "card");
    values.phone = "555123457";
    current.progress.flushForm(); await flush();
    const error = current.requests.find((r) => r.body?.stage === "form_invalid");
    assert.equal(error.body.form_snapshot.values.phone, "555123456");
    assert.equal(error.body.form_snapshot.values.personal_number, "");
    assert.equal(error.body.form_diagnostics.fields[0].field, "personal_number");
    assert.equal(current.requests.filter((r) => r.body?.stage === "form_updated").at(-1).body.form_snapshot.values.phone, "555123457");
  } finally { current.app.unmount(); }
});

test("visibility and page exit flush latest data, and disposal removes listeners and timers", async () => {
  const values = vue.reactive({ phone: "555123456" });
  const current = mountProgress({ formValues: values });
  values.phone = "555123457";
  current.listeners.get("visibilitychange")(); await flush();
  assert.equal(current.requests.filter((r) => r.body?.stage === "form_updated").at(-1).body.form_snapshot.values.phone, "555123457");
  values.phone = "555123458";
  current.listeners.get("pagehide")(); await flush();
  assert.equal(current.requests.filter((r) => r.body?.stage === "form_updated").at(-1).body.form_snapshot.values.phone, "555123458");
  current.app.unmount(); await flush();
  assert.equal(current.listeners.size, 0);
  assert.equal(current.timers.some((timer) => timer.active), false);
});

test("restoring a value after a different error snapshot persists the actual final value", async () => {
  const values = vue.reactive({ phone: "555123456" });
  const current = mountProgress({ formValues: values });
  try {
    current.progress.flushForm(); await flush();
    values.phone = "bad-phone";
    current.progress.recordFormInvalid({ phone: "შეიყვანე ქართული მობილურის ნომერი, მაგალითად: 555 12 34 56." }, "browser", "card");
    values.phone = "555123456";
    current.progress.flushForm(); await flush();
    const saved = current.requests.filter((r) => r.body?.form_snapshot);
    assert.deepEqual(saved.map((r) => r.body.form_snapshot.values.phone), ["555123456", "bad-phone", "555123456"]);
  } finally { current.app.unmount(); }
});

test("queued snapshots for an old owner or basket do not attach to the new checkout context", async () => {
  const values = vue.reactive({ phone: "555123456" });
  const current = mountProgress({ formValues: values });
  try {
    current.progress.flushForm();
    current.customer.value = "another-account";
    current.basket.value = "another-basket";
    values.phone = "555123457";
    await flush(); current.progress.flushForm(); await flush();
    const saved = current.requests.filter((r) => r.body?.form_snapshot);
    assert.ok(saved.length);
    assert.ok(saved.every((r) => r.body.form_snapshot.values.phone === "555123457"));
  } finally { current.app.unmount(); }
});

test("both pages connect actual form values, location labels and account owner to capture", () => {
  for (const page of ["checkout/index.vue", "buy-now/checkout.vue"]) {
    const script = parse(read(`app/pages/${page}`)).descriptor.scriptSetup.content;
    assert.match(script, /values: checkoutValues/);
    assert.match(script, /values: \(\) => \(\{ \.\.\.checkoutValues/);
    assert.match(script, /delivery_region_name:/);
    assert.match(script, /owner: \(\) => String\(globalStore.currentUser\?\.id/);
  }
});

test("capture carries a stable page context and exact contents, with a fresh context for a changed basket", async () => {
  const current = mountProgress({ formValues: vue.reactive({ phone: "555123456" }) });
  try {
    current.basket.value = JSON.stringify([[1, "150.00", 1]]);
    current.progress.flushForm(); await flush();
    const first = current.requests.find((r) => r.body?.form_snapshot);
    assert.deepEqual(first.body.basket_contents, [[1, "150.00", 1]]);
    assert.match(first.body.context_id, /^[0-9a-f-]{36}$/);
    current.progress.recordFormInvalid({ phone: "error" }, "browser", "card"); await flush();
    const error = current.requests.find((r) => r.body?.stage === "form_invalid");
    assert.equal(error.body.context_id, first.body.context_id);
    current.basket.value = JSON.stringify([[1, "150.00", 2]]);
    current.progress.flushForm(); await flush();
    const last = current.requests.filter((r) => r.body?.form_snapshot).at(-1);
    assert.notEqual(last.body.context_id, first.body.context_id);
    assert.deepEqual(last.body.basket_contents, [[1, "150.00", 2]]);
  } finally { current.app.unmount(); }
});

for (const page of ["checkout/index.vue", "buy-now/checkout.vue"]) {
  test(`${page} records invalid-browser and server-response fields without form values`, async () => {
    const script = parse(read(`app/pages/${page}`)).descriptor.scriptSetup.content;
    const ast = ts.createSourceFile("page.ts", script, ts.ScriptTarget.Latest, true);
    const source = ast.statements.filter((s) => ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => ["submitForm", "buildCheckoutPayload"].includes(d.name.getText(ast)))).map((s) => s.getText(ast)).join("\n");
    const events = [], calls = [], scrolls = [];
    const errors = { personal_number: "შეიყვანე 11-ნიშნა პირადი ნომერი." };
    const ctx = {
      validateSubmit: (valid, invalid) => ({ valid, invalid }), recordCheckoutProgress: (stage) => events.push(stage),
      recordFormInvalid: (...args) => calls.push(helpers.checkoutFormDiagnostics(...args)),
      paymentMethod: vue.ref("credo_installment"), formError: vue.ref(null), scrollToFirstInvalidField: async (value) => scrolls.push(value),
      submitPending: vue.ref(false), cartStore: { initialized: true, isEmpty: false, hasPriceChanges: false },
      buyNowStore: { hasSession: true, isCheckoutAvailable: true }, isCredoMethod: () => false,
      deliveryQuoteReady: vue.ref(true), deliveryQuote: vue.ref({ quote_token: "LOCAL-QUOTE" }),
      setErrors() {}, trackAddPaymentInfo() {}, checkoutAnalyticsItems: vue.ref([]), buyNowCheckoutAnalyticsItems: vue.ref([]),
      executeRecaptcha: async () => "LOCAL-CAPTCHA", getOrCreateKey: () => "LOCAL-KEY",
      startCartCardPayment: async () => { throw { status: 400, data: errors }; },
      startBuyNowCardPayment: async () => { throw { status: 400, data: errors }; },
      extractPaymentError: () => null, extractBuyNowErrorCode: () => null, isCartPriceChangeError: () => false,
      isCartAvailabilityError: () => false, extractFieldErrors: (error) => error.data, resolveHttpStatusCode: (error) => error.status,
    };
    const code = ts.transpileModule(`${source}\nreturn submitForm;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const callbacks = new Function(...Object.keys(ctx), code)(...Object.values(ctx));
    await callbacks.invalid({ errors, values: { phone: "PRIVATE-PHONE" } });
    assert.equal(calls[0].origin, "browser");
    assert.equal(calls[0].payment_method, "credo_installment");
    await callbacks.valid({ buyer_type: "individual", personal_number: "PRIVATE-ID", first_name: "PRIVATE", last_name: "PRIVATE",
      email: "", phone: "PRIVATE-PHONE", city: "PRIVATE-CITY", address_line: "PRIVATE-ADDRESS", payment_method: "card", terms_accepted: true });
    assert.equal(calls[1].origin, "server");
    assert.equal(calls[1].http_status, 400);
    assert.equal(calls[1].payment_method, "card");
    assert.equal(scrolls.length, 2);
    assert.doesNotMatch(JSON.stringify(calls), /PRIVATE/);
  });
}
