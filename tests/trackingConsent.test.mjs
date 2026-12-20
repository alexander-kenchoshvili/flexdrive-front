import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const vue = require("vue");

function execute(path, globals = {}, mocks = {}) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  return new Function("require", "exports", ...Object.keys(globals), `${outputText}\nreturn exports;`)(
    (name) => mocks[name] ?? require(name), exports, ...Object.values(globals),
  );
}

const routing = execute("app/utils/businessRouting.ts");
const trackingHost = execute("app/utils/trackingHost.ts");
const optional = (tracking) => ({
  version: 1, preferences: true, functionality: true,
  analytics: tracking, marketing: tracking, updatedAt: "2026-10-09T12:00:00Z",
});

function context(t, saved = null, { path = "/", hostname = "flexdrive.ge", existingGtag, existingFbq } = {}) {
  const cookie = vue.ref(saved);
  const states = new Map();
  const window = { location: { pathname: path, hostname }, ...(existingGtag ? { gtag: existingGtag } : {}), ...(existingFbq ? { fbq: existingFbq } : {}) };
  let head;
  const scope = vue.effectScope();
  t.after(() => scope.stop());
  const globals = {
    ...vue, window,
    defineNuxtPlugin: (plugin) => plugin,
    useRuntimeConfig: () => ({ public: { gtmId: "GTM-EXAMPLE1" } }),
    useCookie: () => cookie,
    useState: (key, init) => {
      if (!states.has(key)) states.set(key, vue.ref(init()));
      return states.get(key);
    },
    useHead: (input) => { head = vue.computed(input); },
  };
  const consent = execute("app/composables/useCookieConsent.ts", globals).useCookieConsent();
  globals.useCookieConsent = () => consent;
  const plugin = execute("app/plugins/google-tag-manager.client.ts", globals, { "~/utils/businessRouting": routing, "~/utils/trackingHost": trackingHost }).default;
  scope.run(() => plugin.setup());
  const commands = () => (window.dataLayer ?? []).filter((item) => item[0] === "consent");
  return { window, cookie, consent, commands, scripts: () => head?.value.script ?? [] };
}

const assertConsent = (command, action, tracking) => {
  assert.equal(Array.isArray(command), false, "gtag arrays are not recognised consent commands");
  assert.equal(Object.prototype.toString.call(command), "[object Arguments]");
  assert.deepEqual(Array.from(command).slice(0, 2), ["consent", action]);
  for (const name of ["analytics_storage", "ad_storage", "ad_user_data", "ad_personalization"]) {
    assert.equal(command[2][name], tracking ? "granted" : "denied");
  }
  assert.equal(command[2].security_storage, "granted");
};

test("fresh visit and refusal keep GTM unloaded and send a recognised denied default", async (t) => {
  const ctx = context(t);
  assertConsent(ctx.commands()[0], "default", false);
  assert.deepEqual(ctx.scripts(), []);
  assert.equal(ctx.window.dataLayer.some((item) => item.event === "gtm.js"), false);
  ctx.consent.rejectOptionalCookies();
  await vue.nextTick();
  // An explicit refusal leaves the already denied state unchanged.
  assert.equal(ctx.consent.hasConsentDecision.value, true);
  assertConsent(ctx.commands().at(-1), "default", false);
  assert.deepEqual(ctx.scripts(), []);
});

test("accept queues the granted update before loading GTM and loads it only once", async (t) => {
  const ctx = context(t);
  ctx.consent.acceptAllCookies();
  await vue.nextTick();
  assertConsent(ctx.commands().at(-1), "update", true);
  const updateIndex = ctx.window.dataLayer.findIndex((item) => item[0] === "consent" && item[1] === "update");
  const startIndex = ctx.window.dataLayer.findIndex((item) => item.event === "gtm.js");
  assert.ok(updateIndex < startIndex);
  assert.equal(ctx.scripts().length, 1);
  assert.match(ctx.scripts()[0].src, /gtm\.js\?id=GTM-EXAMPLE1$/);
  ctx.consent.saveConsent({ preferences: false, functionality: true, analytics: true, marketing: true });
  await vue.nextTick();
  assert.equal(ctx.window.dataLayer.filter((item) => item.event === "gtm.js").length, 1);
});

test("revocation updates Google and loaded Meta; reacceptance grants both without reinitializing GTM", async (t) => {
  const meta = [];
  const ctx = context(t, optional(true), { existingFbq: (...args) => meta.push(args) });
  assertConsent(ctx.commands()[0], "default", true);
  assert.deepEqual(meta.at(-1), ["consent", "grant"]);
  ctx.consent.rejectOptionalCookies();
  await vue.nextTick();
  assertConsent(ctx.commands().at(-1), "update", false);
  assert.deepEqual(meta.at(-1), ["consent", "revoke"]);
  ctx.consent.acceptAllCookies();
  await vue.nextTick();
  assertConsent(ctx.commands().at(-1), "update", true);
  assert.deepEqual(meta.at(-1), ["consent", "grant"]);
  assert.equal(ctx.window.dataLayer.filter((item) => item.event === "gtm.js").length, 1);
});

test("saved rejection survives reload and invalid or partial tracking consent cannot enable GTM", (t) => {
  for (const saved of [optional(false), { ...optional(true), version: 0 }, { ...optional(true), marketing: false }, { ...optional(true), analytics: false }]) {
    const ctx = context(t, saved);
    assertConsent(ctx.commands()[0], "default", false);
    assert.deepEqual(ctx.scripts(), []);
  }
});

test("saved acceptance is applied before the first container message", (t) => {
  const ctx = context(t, optional(true));
  assertConsent(ctx.window.dataLayer[0], "default", true);
  assert.equal(ctx.window.dataLayer[1].event, "gtm.js");
});

test("late GTM load synchronizes Meta with the latest choice", async (t) => {
  const ctx = context(t, optional(true));
  const onload = ctx.scripts()[0].onload;
  ctx.consent.rejectOptionalCookies();
  await vue.nextTick();
  const meta = [];
  ctx.window.fbq = (...args) => meta.push(args);
  onload();
  assert.deepEqual(meta, [["consent", "revoke"]]);
});

test("an existing Google gtag implementation is preserved and receives changes", async (t) => {
  const calls = [];
  const existingGtag = (...args) => calls.push(args);
  const ctx = context(t, null, { existingGtag });
  assert.equal(ctx.window.gtag, existingGtag);
  ctx.consent.acceptAllCookies();
  await vue.nextTick();
  assert.deepEqual(calls.map((call) => call.slice(0, 2)), [["consent", "default"], ["consent", "update"]]);
  assert.equal(calls.at(-1)[2].analytics_storage, "granted");
});

test("private business routes initialize neither Google nor Meta tracking", (t) => {
  for (const path of ["/business", "/business/login", "/business/finance"]) {
    const ctx = context(t, optional(true), { path, existingFbq() { throw new Error("private Meta tracking"); } });
    assert.equal(ctx.window.dataLayer, undefined);
    assert.equal(ctx.window.gtag, undefined);
    assert.deepEqual(ctx.scripts(), []);
  }
});


test("local, staging and temporary production hosts never initialize tracking, even after acceptance", async (t) => {
  for (const hostname of ["localhost", "127.0.0.1", "::1", "flexdrive-front.vercel.app",
    "flexdrive-prod-front-pdzcv.ondigitalocean.app", "staging.flexdrive.ge",
    "www.flexdrive.ge", "flexdrive.ge.evil.test", ""]) {
    const ctx = context(t, optional(true), { hostname, existingFbq() { throw new Error("nonproduction Meta tracking"); } });
    ctx.consent.rejectOptionalCookies();
    await vue.nextTick();
    ctx.consent.acceptAllCookies();
    await vue.nextTick();
    assert.equal(ctx.window.dataLayer, undefined, hostname);
    assert.equal(ctx.window.gtag, undefined, hostname);
    assert.equal(ctx.window.__flexdriveGtmId, undefined, hostname);
    assert.deepEqual(ctx.scripts(), [], hostname);
  }
});


function clarityContext(t, { hostname = "flexdrive.ge", path = "/catalog", granted = false, referrer = "" } = {}) {
  const analyticsConsentGranted = vue.ref(granted);
  const scripts = [];
  const cookies = [];
  const events = {};
  let before;
  let after;
  let reloads = 0;
  const scope = vue.effectScope();
  t.after(() => scope.stop());
  const location = {
    hostname, pathname: path, search: "", hash: "",
    reload: () => { reloads++; },
  };
  const window = {
    location,
    addEventListener: (type, listener) => { events[type] = listener; },
  };
  const document = {
    referrer,
    createElement: () => ({ remove() { this.removed = true; } }),
    head: { append: (script) => scripts.push(script) },
    set cookie(value) { cookies.push(value); },
  };
  const router = {
    beforeEach: (guard) => { before = guard; },
    afterEach: (hook) => { after = hook; },
  };
  const plugin = execute("app/plugins/microsoft-clarity.client.ts", {
    ...vue, window, document,
    defineNuxtPlugin: (plugin) => plugin,
    useCookieConsent: () => ({ analyticsConsentGranted }),
    useRouter: () => router,
  }, { "~/utils/trackingHost": trackingHost }).default;
  scope.run(() => plugin.setup());
  return { analyticsConsentGranted, window, scripts, cookies, events, location,
    reloads: () => reloads, before: (...args) => before(...args), after: (...args) => after(...args) };
}

test("Clarity waits for analytics alone and queues consent before requesting the tag", async (t) => {
  const c = clarityContext(t);
  assert.equal(c.scripts.length, 0);
  c.analyticsConsentGranted.value = true;
  await vue.nextTick();
  assert.equal(c.scripts.length, 1);
  assert.equal(c.scripts[0].src, "https://www.clarity.ms/tag/zw21kzmgye");
  assert.deepEqual(c.window.clarity.q, [
    ["consentv2", { analytics_Storage: "granted", ad_Storage: "denied" }],
  ]);
  c.after();
  assert.equal(c.scripts.length, 1);
});

test("Clarity excludes private routes, arbitrary query values, and preview hosts", (t) => {
  for (const path of [
    "/profile", "/profile/orders/order-token", "/business", "/%62usiness/finance",
    "/reset-password/reset-token", "/confirm-email/activation-token", "/activate/activation-token",
    "/checkout/success/order-token", "/checkout/credo/application-token", "/checkout/payment/success",
    "/catalog?q=private", "/catalog?toString=private", "/catalog?make=JF1GPAA60G8310591",
    "/catalog/a#secret", "/buy-now/checkout?return_to=%2Fprofile%2Forders%2Fsecret",
  ]) {
    const c = clarityContext(t, { granted: true });
    c.location.pathname = path;
    c.before({ fullPath: path });
    assert.equal(c.scripts[0].removed, true);
    assert.deepEqual(c.window.clarity.q, [["stop"]]);
    assert.equal(clarityContext(t, { path, granted: true }).scripts.length, 0);
  }
  assert.equal(clarityContext(t, { hostname: "staging.flexdrive.ge", granted: true }).scripts.length, 0);
});

test("Clarity records public pages, structured filters and masked checkout screens", (t) => {
  for (const path of [
    "/", "/contact", "/vehicles/1-subaru", "/catalog?page=2&make=subaru&categories=body,lights",
    "/cart", "/wishlist", "/checkout", "/buy-now/checkout?return_to=%2Fcatalog%2Fexample",
  ]) {
    assert.equal(clarityContext(t, { path, granted: true }).scripts.length, 1, path);
  }
});

test("Clarity skips unsafe referrers and loads on a fresh document after leaving private content", (t) => {
  const c = clarityContext(t, { path: "/profile", granted: true });
  c.location.pathname = "/catalog";
  c.after();
  assert.equal(c.scripts.length, 0);
  assert.equal(c.reloads(), 1);
  for (const referrer of ["https://flexdrive.ge/checkout/success/secret", "https://flexdrive.ge/catalog?q=private"]) {
    assert.equal(clarityContext(t, { granted: true, referrer }).scripts.length, 0);
  }
});

test("Clarity stops before protected navigation and resumes with a fresh document on return", (t) => {
  const c = clarityContext(t, { path: "/catalog/category/brakes", granted: true });
  c.location.pathname = "/profile/orders";
  c.events.popstate();
  assert.equal(c.scripts[0].removed, true);
  c.after();
  assert.equal(c.reloads(), 0);
  c.location.pathname = "/catalog/example-product";
  c.after(null, null, new Error("aborted"));
  assert.equal(c.reloads(), 0);
  c.after();
  assert.equal(c.reloads(), 1);
});

test("revocation removes the pending grant and expires first-party cookies even on a late load", async (t) => {
  const c = clarityContext(t, { granted: true });
  c.analyticsConsentGranted.value = false;
  await vue.nextTick();
  const denied = ["consentv2", { analytics_Storage: "denied", ad_Storage: "denied" }];
  assert.deepEqual(c.window.clarity.q, [denied, ["stop"]]);
  assert.equal(c.scripts[0].removed, true);
  assert.equal(c.cookies.length, 4);
  const calls = [];
  c.window.clarity = (...args) => calls.push(args);
  c.scripts[0].onload();
  assert.deepEqual(calls, [denied, ["stop"]]);
  assert.equal(c.reloads(), 0);
  c.analyticsConsentGranted.value = true;
  await vue.nextTick();
  assert.equal(c.reloads(), 1);
});
