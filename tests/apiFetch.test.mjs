import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = process.env.FLEXDRIVE_FRONTEND_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(root, "package.json"));
const ts = require("typescript");
const ohashUrl = pathToFileURL(require.resolve("ohash"));
const ohash = await import(ohashUrl.href);
const { digest: browserDigest } = await import(new URL("./crypto/js/index.mjs", ohashUrl));
const source = readFileSync(resolve(root, "app/composables/apiFetch.ts"), "utf8");
const compiled = ts.transpileModule(source.replaceAll("import.meta.server", "true"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function context(hashing = ohash, homeReads) {
  const asyncCalls = [], secureCalls = [], fetchCalls = [];
  const response = { results: [{ slug: "radiator-fd-07-0001" }] };
  const securedOptions = { credentials: "include", headers: { "X-Test": "secured" } };
  const mocks = {
    "#app": { useAsyncData: (key, handler, options) => {
      const call = { key, handler, options };
      asyncCalls.push(call);
      return call;
    } },
    ohash: hashing,
    "./secureFetch": { buildSecureFetchOptions: async (url, options) => {
      secureCalls.push({ url, options });
      return securedOptions;
    } },
    "./useTokenRefreshHandler": { useTokenRefreshHandler: () => assert.fail("unexpected auth refresh") },
    "./useAuth": { useAuth: () => assert.fail("unexpected logout") },
    "~/utils/authRouting": {},
  };
  const api = new Function("useRequestEvent", "useNuxtApp", "require", "exports", "$fetch", `${compiled}\nreturn exports;`)(
    () => ({context: {homeReads}}), () => ({runWithContext: (fn) => fn()}),
    (name) => mocks[name] ?? require(name), {},
    async (url, options) => { fetchCalls.push({ url, options }); return response; },
  );
  return { ...api, asyncCalls, secureCalls, fetchCalls, response, securedOptions };
}

const observedRequests = [
  ["/pages/menu/"],
  ["/pages/footer/"],
  ["/catalog/categories/"],
  ["/catalog/categories/radiatorebi-da-gagrileba/"],
  ["/catalog/products/?page=6&page_size=15&category=radiatorebi-da-gagrileba"],
  ["/catalog/products/sanisle-bude-zaglushkit-fd-04-0268/"],
  ["/pages/getCurrentContent/", { method: "POST", body: { slug: "subaru-forester" } }],
];

test("observed menu, category, listing and product requests emit opaque payload keys", () => {
  const c = context();
  for (const [url, options] of observedRequests) {
    const { key } = c.apiFetch(url, options);
    assert.match(key, /^api-data:[A-Za-z0-9_-]+$/);
    assert.doesNotMatch(key, /[/\\?#]|-undefined/);
    assert.ok(!key.includes(url), "payload key must not expose the endpoint as a crawlable path");
  }
  assert.equal(new Set(c.asyncCalls.map(({ key }) => key)).size, observedRequests.length);
});

test("same requests share keys while pagination, filters, products and CMS bodies remain distinct", () => {
  const c = context();
  const requests = [
    ...observedRequests,
    ["/catalog/products/?page=7&page_size=15&category=radiatorebi-da-gagrileba"],
    ["/catalog/products/?page=6&page_size=15&make=subaru"],
    ["/catalog/products/other-part-fd-07-0002/"],
    ["/catalog/products/?q=%E1%83%A4%E1%83%90%E1%83%A0%E1%83%98"],
    ["/pages/getCurrentContent/", { method: "POST", body: { slug: "ფარები" } }],
    ["/pages/getCurrentContent/", { method: "POST", body: { slug: "subaru-forester", preview: true } }],
  ];
  const keys = requests.map(([url, options]) => c.apiFetch(url, options).key);
  assert.equal(new Set(keys).size, requests.length);
  for (const [index, [url, options]] of requests.entries()) {
    assert.equal(context().apiFetch(url, options).key, keys[index]);
  }
  assert.equal(c.apiFetch("/pages/menu/").key, c.apiFetch("/pages/menu/", { body: undefined }).key);
});

test("server and browser hash implementations generate matching hydration keys, including Georgian text", () => {
  const server = context();
  const browser = context({ hash: (value) => browserDigest(ohash.serialize(value)) });
  for (const [url, options] of [...observedRequests,
    ["/catalog/products/?q=ფარი&make=subaru"],
    ["/pages/getCurrentContent/", { method: "POST", body: { slug: "ქართული-გვერდი" } }],
  ]) {
    assert.equal(server.apiFetch(url, options).key, browser.apiFetch(url, options).key);
  }
});

test("key changes preserve the original HTTP URL, options, security wrapper and response", async () => {
  const c = context();
  for (const [url, options = {}] of observedRequests) {
    const call = c.apiFetch(url, options);
    assert.equal(await call.handler(), c.response);
    assert.equal(c.secureCalls.at(-1).url, url);
    assert.equal(c.secureCalls.at(-1).options, options);
    assert.deepEqual(c.fetchCalls.at(-1), { url, options: c.securedOptions });
    assert.equal(call.options.default(), null);
  }
});

test("raw API calls continue to bypass async-data caching", async () => {
  const c = context(), options = { method: "POST", body: { slug: "catalog" } };
  assert.equal(await c.apiFetchRaw("/pages/getCurrentContent/", options), c.response);
  assert.equal(c.asyncCalls.length, 0);
  assert.deepEqual(c.secureCalls, [{ url: "/pages/getCurrentContent/", options }]);
  assert.deepEqual(c.fetchCalls, [{ url: "/pages/getCurrentContent/", options: c.securedOptions }]);
});

test("only the matching public home request consumes a speculative read, once", async () => {
  const main = "/pages/getCurrentContent/";
  const c = context(ohash, new Map([[main, Promise.resolve({ home: true })],
    ["/pages/menu/", Promise.resolve(undefined)]]));
  const options = { method: "POST", body: { slug: "main" } };
  await c.apiFetchRaw(main, { ...options, body: { slug: "main", preview: true } });
  await c.apiFetchRaw(main, { ...options, headers: { "X-Test": "extra" } });
  assert.deepEqual(await c.apiFetchRaw(main, options), { home: true });
  await c.apiFetchRaw(main, options);
  await c.apiFetchRaw("/pages/menu/");
  assert.equal(c.fetchCalls.length, 4);
});

test("only the exact generic catalog POST can consume shared layout data", async () => {
  const url = "/pages/getCurrentContent/";
  const reads = new Map([["layout:catalog", Promise.resolve({ catalog: true })]]);
  const c = context(ohash, reads);
  for (const body of [{ slug: "main" }, { catalog_path: "/parts/a/b/c" }, { slug: "catalog", preview: true }]) {
    assert.equal(await c.apiFetchRaw(url, { method: "POST", body }), c.response);
  }
  const opts = { method: "POST", body: { slug: "catalog" } };
  assert.deepEqual(await c.apiFetchRaw(url, opts), { catalog: true });
  reads.set("layout:catalog", Promise.resolve(undefined));
  assert.equal(await c.apiFetchRaw(url, opts), c.response);
  assert.equal(c.secureCalls.at(-1).options.retry, 0);
});
