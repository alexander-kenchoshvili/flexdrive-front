import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(path, globals) {
  const source = readFileSync(new URL("../app/" + path, import.meta.url), "utf8");
  const out = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } });
  return new Function("require", "exports", ...Object.keys(globals),
    out.outputText + ";return exports.default;")(() => ({}), {}, ...Object.values(globals));
}

function setup() {
  let event;
  const calls = [];
  const headers = {};
  const plugin = load("plugins/homeData.server.ts", {
    defineNuxtPlugin: fn => fn, useRequestEvent: () => event,
    useRequestHeaders: () => headers, useApiBaseUrl: () => "https://example.test/api",
    $fetch: async (path, options) => {
      calls.push(path);
      assert.equal(options.credentials, "omit");
      return { secondary: { layout: options.body?.slug }, nested: { value: calls.length } };
    },
  });
  return { calls, headers, start(path = "/", method = "GET", preview = false) {
    event = { path, method, context: { storefrontPreviewOnly: preview } };
    plugin();
    return event.context.homeReads;
  } };
}

test("parallel home requests share only public shell reads and never mutable state", async () => {
  const c = setup();
  const a = c.start(), b = c.start("/ru/?q=test");
  assert.equal(c.calls.length, 9);
  assert.equal(c.calls.filter(p => p === "/catalog/categories/").length, 2);
  assert.equal(c.calls.filter(p => p === "/pages/getCurrentContent/").length, 2);
  const menu = await a.get("/pages/menu/");
  menu.nested.value = -1;
  assert.notEqual((await b.get("/pages/menu/")).nested.value, -1);
});

test("no speculative calls for preview, signed-in requests or other routes", () => {
  const c = setup();
  c.start("/profile"); c.start("/checkout"); c.start("/", "POST"); c.start("/", "GET", true);
  for (const key of ["access_token", "refresh_token", "fd_preview_access", "sessionid"]) {
    c.headers.cookie = "theme=dark; " + key + "=test";
    c.start();
  }
  c.headers.cookie = "";
  c.headers.authorization = "test";
  c.start();
  assert.equal(c.calls.length, 0);
});

test("guest skips me, preserves first CSRF seed and retains account lookup for auth cookies", async () => {
  for (const cookie of ["", "csrftoken=" + "a".repeat(32), "access_token=test", "refresh_token=test"]) {
    const calls = [], store = {};
    const fetch = async url => { calls.push(url); return { id: 1 }; };
    fetch.raw = async url => { calls.push(url); return { headers: new Headers(), _data: {} }; };
    const plugin = load("plugins/initAuth.server.ts", {
      defineNuxtPlugin: fn => fn, useGlobalStore: () => store, useRequestEvent: () => ({}),
      useRequestHeaders: () => ({ cookie }), useApiBaseUrl: () => "", $fetch: fetch,
    });
    await plugin();
    assert.equal(store.authResolved, true);
    assert.deepEqual(calls, !cookie ? ["/accounts/session/"] :
      cookie.startsWith("csrftoken") ? [] : ["/accounts/me/"]);
  }
});

test("catalog SSR shares navigation and generic layout only, excluding auth and previews", async () => {
  const c = setup();
  const listing = c.start("/catalog?q=part");
  const category = c.start("/en/catalog/category/hoods");
  const product = c.start("/ru/catalog/hood-fd-04-0001");
  assert.equal(c.calls.length, 4);
  assert.equal(product.size, 3);
  assert.equal(product.has("layout:catalog"), false);
  const layout = await listing.get("layout:catalog");
  assert.equal(layout.secondary.layout, "catalog");
  layout.secondary.layout = "changed";
  assert.equal((await category.get("layout:catalog")).secondary.layout, "catalog");
  assert.equal(c.start("/catalog", "GET", true), undefined);
  c.headers.cookie = "access_token=private";
  assert.equal(c.start("/catalog/category/hoods"), undefined);
});
