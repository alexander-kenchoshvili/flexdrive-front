import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

import { createFetch } from "ofetch";

const require = createRequire(import.meta.url);
const { ref } = require("vue");
const ts = require("typescript");
const source = readFileSync(new URL("../app/composables/catalog/useCatalogVehicleMakes.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const apiSource = readFileSync(new URL("../app/composables/catalog/useCatalogApi.ts", import.meta.url), "utf8");
const apiOutput = ts.transpileModule(apiSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const makes = [{ id: 1, slug: "toyota", name: "Toyota" }];
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

function context(fetch) {
  let app, now = 1000;
  const exports = {};
  const useState = (key, init) => app.state[key] ??= ref(init());
  new Function("require", "exports", "useNuxtApp", "useState", "Date", output)(
    () => ({ apiFetchRaw: fetch }), exports, () => app, useState, { now: () => now },
  );
  const apiExports = {};
  new Function("require", "exports", "apiFetch", apiOutput)(
    () => ({ apiFetch: fetch, apiFetchRaw: fetch, useCatalogVehicleMakes: exports.useCatalogVehicleMakes }), apiExports, fetch,
  );
  return {
    api(target) { app = target; return apiExports.useCatalogApi(); },
    app(state = {}) { app = { state }; return app; },
    use(target) { app = target; return exports.useCatalogVehicleMakes(); },
    advance(ms) { now += ms; },
  };
}

test("product list retry gets a fresh timeout and keeps its request ID", async () => {
  for (const recover of [true, false]) {
    const signals = [];
    const http = createFetch({ fetch: async (_, { signal, headers }) => {
      assert.equal(headers.get("X-FlexDrive-Request-Id"), "test-id");
      signals.push(signal);
      signal.throwIfAborted();
      if (signals.length === 2 && recover) return Response.json({ count: 1 });
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    } });
    const c = context((url, options) => http(url, { ...options, timeout: 30 }));
    const request = c.api(c.app()).getCatalogProductsRaw({}, "test-id");
    if (recover) assert.deepEqual(await request, { count: 1 });
    else await assert.rejects(request, (error) => error.cause?.name === "TimeoutError");
    assert.equal(signals.length, 2);
    assert.notEqual(signals[0], signals[1]);
    assert.equal(signals[0].aborted, true);
    assert.equal(signals[1].aborted, !recover);
  }
});

test("one make request supplies header, catalog, deep links and model-specific years", async () => {
  const calls = [], pending = deferred();
  const c = context((endpoint) => { calls.push(endpoint); return pending.promise; });
  const app = c.app(), header = c.api(app), catalog = c.api(app);
  const make = { ...makes[0], sort_order: 1 };
  const camry = { id: 23, name: "Camry", slug: "camry", sort_order: 0 };
  const corolla = { id: 24, name: "Corolla", slug: "corolla", sort_order: 1 };
  const initial = header.getVehicleMakes();
  const models = catalog.getVehicleModels("toyota");
  const years = catalog.getVehicleYears(1);
  pending.resolve([
    { ...make, models: [{ ...camry, years: [2019, 2021] }, { ...corolla, years: [2018, 2019] }] },
    { id: 2, slug: "other", models: [] },
  ]);
  await initial;
  assert.deepEqual(await models, [{ ...camry, make }, { ...corolla, make }]);
  assert.deepEqual(await years, [{ year: 2018 }, { year: 2019 }, { year: 2021 }]);
  assert.deepEqual(await header.getVehicleYears("toyota", "camry"), [{ year: 2019 }, { year: 2021 }]);
  assert.deepEqual(await catalog.getVehicleYears("1", "24"), [{ year: 2018 }, { year: 2019 }]);
  assert.deepEqual(await catalog.getVehicleModels("other"), []);
  assert.deepEqual(await header.getVehicleYears("other"), []);
  assert.deepEqual(calls, ["/catalog/vehicles/makes/?include_options=true"]);
});

test("legacy make lists, unknown combinations and make failures retain the separate endpoints", async () => {
  const calls = [];
  let fail = false;
  const c = context(async (path) => {
    calls.push(path);
    if (path.includes("/makes/")) {
      if (fail) throw Error("offline");
      return [...makes, { id: 2, slug: "other", models: [] }];
    }
    return [];
  });
  const api = c.api(c.app());
  await api.getVehicleModels("toyota");
  await api.getVehicleYears("toyota", "camry");
  await api.getVehicleYears("other", "camry");
  await api.getVehicleModels("unknown");
  c.advance(300000);
  fail = true;
  await api.getVehicleYears("toyota");
  assert.deepEqual(calls, [
    "/catalog/vehicles/makes/?include_options=true",
    "/catalog/vehicles/models/?make=toyota",
    "/catalog/vehicles/years/?make=toyota&model=camry",
    "/catalog/vehicles/years/?make=other&model=camry",
    "/catalog/vehicles/models/?make=unknown",
    "/catalog/vehicles/makes/?include_options=true",
    "/catalog/vehicles/years/?make=toyota",
  ]);
});

test("header and catalog share a pending make request and then reuse its result", async () => {
  const response = deferred();
  let calls = 0;
  const c = context(() => { calls++; return response.promise; });
  const app = c.app();
  const header = c.use(app), catalog = c.use(app);
  const first = header.getVehicleMakes(), second = catalog.getVehicleMakes();
  assert.equal(first, second);
  assert.equal(calls, 1);
  response.resolve(makes);
  assert.deepEqual(await first, makes);
  assert.deepEqual(await c.use(app).getVehicleMakes(), makes);
  assert.equal(calls, 1);
});

test("five-minute expiry refreshes the make list and a genuine empty result is cached", async () => {
  let calls = 0;
  const c = context(async () => { calls++; return calls === 1 ? [] : makes; });
  const api = c.use(c.app());
  assert.deepEqual(await api.getVehicleMakes(), []);
  c.advance(5 * 60 * 1000 - 1);
  assert.deepEqual(await api.getVehicleMakes(), []);
  assert.equal(calls, 1);
  c.advance(1);
  assert.deepEqual(await api.getVehicleMakes(), makes);
  assert.equal(calls, 2);
});

test("failed initial loads and failed expiry refreshes stay retryable", async () => {
  let fail = true, calls = 0;
  const c = context(async () => { calls++; if (fail) throw new Error("offline"); return makes; });
  const api = c.use(c.app());
  await assert.rejects(api.getVehicleMakes(), /offline/);
  fail = false;
  assert.deepEqual(await api.getVehicleMakes(), makes);
  c.advance(5 * 60 * 1000);
  fail = true;
  await assert.rejects(api.getVehicleMakes(), /offline/);
  fail = false;
  assert.deepEqual(await api.getVehicleMakes(), makes);
  assert.equal(calls, 4);
});

test("hydration uses serialized SSR data and separate Nuxt apps never share requests or data", async () => {
  const pending = [deferred(), deferred()];
  let calls = 0;
  const c = context(() => pending[calls++].promise);
  const firstApp = c.app(), secondApp = c.app();
  const first = c.use(firstApp).getVehicleMakes();
  const second = c.use(secondApp).getVehicleMakes();
  assert.notEqual(first, second);
  assert.equal(calls, 2);
  pending[0].resolve(makes);
  pending[1].resolve([]);
  await Promise.all([first, second]);
  assert.deepEqual(await c.use(secondApp).getVehicleMakes(), []);
  const hydrationState = JSON.parse(JSON.stringify(Object.fromEntries(
    Object.entries(firstApp.state).map(([key, value]) => [key, value.value]),
  )));
  const hydratedApp = c.app(Object.fromEntries(Object.entries(hydrationState).map(([key, value]) => [key, ref(value)])));
  assert.deepEqual(await c.use(hydratedApp).getVehicleMakes(), makes);
  assert.equal(calls, 2);
});

test("product and category reads retry a gateway failure once and never retry a 404", async () => {
  for (const method of ["getCatalogCategoryRaw", "getCatalogProduct"]) for (const status of [504, 404]) {
    let calls = 0;
    const http = createFetch({ fetch: async () => {
      calls++;
      return calls === 1 ? Response.json({}, { status }) : Response.json({ id: 1 });
    } });
    const c = context(http);
    const load = c.api(c.app())[method]("lights");
    if (status === 404) await assert.rejects(load);
    else assert.deepEqual(await load, { id: 1 });
    assert.equal(calls, status === 404 ? 1 : 2);
  }
});
