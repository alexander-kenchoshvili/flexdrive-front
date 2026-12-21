import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const pinia = require("pinia");
function execute(path, globals = {}, mocks = {}, client = false, dev = false) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
    .replaceAll("import.meta.dev", String(dev)).replaceAll("import.meta.client", String(client)).replaceAll("import.meta.server", String(!client));
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function("require", "exports", ...Object.keys(globals), `${code}\nreturn exports;`)(
    (name) => mocks[name] ?? catalogLocaleModules[name] ?? require(name), {}, ...Object.values(globals),
  );
}
const indexing = execute("app/utils/seoIndexing.ts");
const paths = execute("app/utils/routePaths.ts", {}, { "~/utils/seoIndexing": indexing });
const http = execute("app/utils/httpError.ts");
function context(client = false, dev = false, storefrontLocales = "") {
  pinia.setActivePinia(pinia.createPinia());
  const calls = [], redirects = [];
  const apiFetchRaw = async (url, options) => {
    calls.push({ url, options });
    if (options?.body?.slug === "main") {
      return { secondary: { hero: { conf: { componentName: "HeroSection" }, data: { translations: { en: {}, ru: {} } } } } };
    }
    if (options?.body?.single_id && options.body.slug !== "blogs") throw { statusCode: 404 };
    return { secondary: { page: { conf: { componentName: "BlogInner" }, data: { title: "Article" } } },
      seo: { title: "Article", canonical: "/blogs/108-real-article" },
      canonical_path: options?.body?.single_slug === "old-article" ? "/blogs/108-real-article" : null };
  };
  const mocks = {
    pinia, "~/composables/apiFetch": { apiFetchRaw }, "~/utils/httpError": http,
    "~/utils/seoIndexing": indexing, "~/utils/routePaths": paths,
    "./useMenu": { useMenu: () => ({ findMenuBySlug: () => null }) },
    "~/utils/pageScrollCoordinator": { markPagePending() {} },
    h3: { createError: (data) => Object.assign(new Error(data.statusMessage), data) },
  };
  const store = execute("app/stores/useGlobalStore.ts", {}, mocks).useGlobalStore();
  const middleware = execute("app/middleware/pageLoader.global.ts", {
    defineNuxtRouteMiddleware: (handler) => handler,
    useGlobalStore: () => store,
    useRuntimeConfig: () => ({ public: { storefrontLocales } }),
    navigateTo: (target, options) => { redirects.push({ target, options }); return { redirected: true }; },
  }, mocks, client, dev).default;
  return { store, middleware, calls, redirects };
}
const route = (path, query = {}, meta = {}) => ({ path, fullPath: path, query, meta });

test("actual CMS store refuses invented nested paths without requesting a real parent page", async () => {
  for (const path of ["/about-us/invented", "/about-us/invented/deeper", "/blogs/0-invalid", "/blogs/108-real-article/extra", "/catalog/category/lights/extra"]) {
    const c = context();
    await assert.rejects(c.store.initPage(path), (error) => error.statusCode === 404);
    assert.equal(c.calls.length, 0);
    assert.equal(c.store.isComponentsLoad, false);
  }
});

test("root, ordinary CMS pages and real catalog category paths retain their existing API requests", async () => {
  for (const [path, slug] of [["/", "main"], ["/about-us", "about-us"], ["/blogs", "blogs"], ["/catalog", "catalog"], ["/catalog/category/lights", "catalog"]]) {
    const c = context();
    await c.store.initPage(path);
    assert.deepEqual(c.calls[0].options.body, { slug });
    assert.equal(c.store.isComponentsLoad, true);
  }
});

test("actual CMS store sends article IDs/slugs to the authoritative backend and propagates wrong-prefix 404", async () => {
  const c = context();
  await c.store.initPage("/blogs/108-real-article");
  assert.deepEqual(c.calls[0].options.body, { slug: "blogs", single_id: 108, single_slug: "real-article" });
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(c.store.initPage("/invented/108-real-article"), (error) => error.statusCode === 404);
  } finally { console.error = originalError; }
  assert.equal(c.store.isComponentsLoad, false);
  assert.deepEqual(c.store.components, {});
});

test("real route middleware returns 404 for invented nested paths on server and client", async () => {
  for (const client of [false, true]) {
    const c = context(client);
    await assert.rejects(c.middleware(route("/about-us/invented"), route("/")), (error) => error.statusCode === 404);
    assert.equal(c.calls.length, 0);
    assert.equal(c.redirects.length, 0);
  }
});

test("old article slug redirects permanently to the backend's real canonical path and retains query", async () => {
  for (const client of [false, true]) {
    const c = context(client);
    const query = { source: "shared" };
    await c.middleware(route("/blogs/108-old-article", query), route("/"));
    assert.deepEqual(c.redirects, [{ target: { path: "/blogs/108-real-article", query }, options: { redirectCode: 301, replace: true } }]);
  }
});

test("dedicated product/private routes keep skipCmsLoader behavior and do not call the CMS API", async () => {
  for (const path of ["/catalog/part-fd-01-0001", "/profile/orders/token", "/checkout", "/business/users"]) {
    const c = context();
    await c.middleware(route(path, {}, { skipCmsLoader: true }), route("/"));
    assert.equal(c.calls.length, 0);
    assert.equal(c.redirects.length, 0);
  }
});


test("derived vehicle-part paths use the existing CMS contract and malformed paths stay 404", async () => {
  const c = context();
  const path = "/parts/subaru/forester/2010/headlight-0123456789ab";
  await c.store.initPage(path);
  assert.deepEqual(c.calls[0].options.body, { catalog_path: path });
  assert.equal(c.store.isSingleView, false);
  for (const bad of ["/parts/subaru/forester/1800/headlight", "/parts/subaru/forester/2010/headlight/extra"]) {
    const invalid = context();
    await assert.rejects(invalid.store.initPage(bad), (error) => error.statusCode === 404);
    assert.equal(invalid.calls.length, 0);
  }
});

test("derived listing base and pagination can index, but price/order/search queries remain noindex", () => {
  const policy = execute("app/utils/cmsCollectionSeo.ts", {}, { "~/utils/seoIndexing": indexing, "~/utils/routePaths": paths });
  const path = "/parts/subaru/forester/2010/headlight-0123456789ab";
  assert.deepEqual(policy.resolveCmsCollectionSeoPolicy(path, {}, true), { canonicalPath: path, robots: "index, follow" });
  assert.deepEqual(policy.resolveCmsCollectionSeoPolicy(path, { page: "2" }, true), { canonicalPath: `${path}?page=2`, robots: "index, follow" });
  for (const query of [{ min_price: "50" }, { ordering: "price_asc" }, { q: "arbitrary" }, { year: "2011" }]) {
    assert.deepEqual(policy.resolveCmsCollectionSeoPolicy(path, query, true), { canonicalPath: path, robots: "noindex, follow" });
  }
});

test("localized account and support routes reuse the canonical CMS payload when switching language", async () => {
  for (const path of ["/login", "/delivery", "/contact", "/privacy-policy"]) {
    const c = context(true, true);
    await c.middleware(route(`/en${path}`), route("/"));
    await c.middleware(route(`/ru${path}`), route(`/en${path}`));
    assert.deepEqual(c.calls.map(({ options }) => options.body), [{ slug: path.slice(1) }]);
  }
});

test("production keeps disabled languages closed, including home and dedicated checkout routes", async () => {
  for (const client of [false, true]) {
    for (const path of ["/en", "/ru/", "/en/login", "/ru/profile/orders/test", "/en/delivery", "/ru/catalog", "/en/checkout/payment/success"]) {
      const c = context(client);
      await assert.rejects(c.middleware(route(path, {}, { skipCmsLoader: path.includes("payment") }), route("/")),
        (error) => error.statusCode === 404);
      assert.equal(c.calls.length, 0);
    }
  }
});

test("production serves enabled languages over the existing CMS and dedicated route entry points", async () => {
  for (const client of [false, true]) {
    const c = context(client, false, "en");
    await c.middleware(route("/en"), route("/catalog"));
    await c.middleware(route("/en/catalog"), route("/en"));
    await c.middleware(route("/en/checkout/payment/success", { payment_token: "test" }, { skipCmsLoader: true }), route("/"));
    await assert.rejects(c.middleware(route("/ru/catalog"), route("/")), (error) => error.statusCode === 404);
    assert.deepEqual(c.calls.map(({ options }) => options.body), [{ slug: "main" }, { slug: "catalog" }]);
    assert.equal(c.redirects.length, 0);
  }
});

test("both production language codes activate independently of the development build", async () => {
  const c = context(false, false, "en, ru");
  await c.middleware(route("/en/login"), route("/"));
  await c.middleware(route("/ru/delivery"), route("/"));
  await c.middleware(route("/catalog"), route("/ru/delivery"));
  assert.deepEqual(c.calls.map(({ options }) => options.body), [{ slug: "login" }, { slug: "delivery" }, { slug: "catalog" }]);
});

test("localized filtered and paginated URLs use the Georgian indexing rules", () => {
  const policy = execute("app/utils/cmsCollectionSeo.ts", {}, { "~/utils/seoIndexing": indexing, "~/utils/routePaths": paths });
  for (const path of ["/catalog", "/catalog/category/lights", "/blogs", "/parts/subaru/forester/2010/headlight-0123456789ab"]) {
    const model = path.startsWith("/parts");
    for (const language of ["en", "ru"]) {
      for (const query of [{}, { page: "2" }, { make: "subaru", year: "2010" }, { ordering: "price" }, { q: "search" }]) {
        const source = policy.resolveCmsCollectionSeoPolicy(path, query, model);
        assert.deepEqual(policy.resolveCmsCollectionSeoPolicy(`/${language}${path}`, query, model), {
          ...source, canonicalPath: `/${language}${source.canonicalPath}`,
        });
      }
    }
  }
});
