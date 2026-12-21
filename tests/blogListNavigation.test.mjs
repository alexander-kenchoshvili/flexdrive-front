import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse } = require("@vue/compiler-sfc");
const { createRouter, createMemoryHistory } = require("vue-router");
const script = parse(readFileSync(new URL("../app/components/SmartComponents/BlogList/BlogList.vue", import.meta.url), "utf8")).descriptor.scriptSetup.content;
const code = ts.transpileModule(script.replaceAll("import.meta.client", "true"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const flush = async () => { for (let i = 0; i < 5; i++) await vue.nextTick(); };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const result = (page = 1) => ({ count: 27, results: [], total_pages: 3, current_page: page, page_size: 9, facets: { categories: [] } });

async function start(t, { path = "/blogs", fetcher, delayedNuxtRoute = false } = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:pathMatch(.*)*", component: { render: () => null } }] });
  await router.push(path);
  const nuxtRoute = vue.reactive({ ...router.currentRoute.value });
  const route = delayedNuxtRoute ? nuxtRoute : new Proxy({}, { get: (_, key) => router.currentRoute.value[key] });
  const calls = [], hooks = [], stops = [], debounced = [];
  const globals = {
    ...vue,
    useRoute: () => route, useRouter: () => router,
    useRuntimeConfig: () => ({ public: { siteUrl: "https://flexdrive.ge" } }),
    defineProps: () => ({}), useHead() {}, useSeoMeta() {},
    createError: (data) => Object.assign(new Error(data.statusMessage), data),
    onBeforeUnmount: (fn) => hooks.push(fn),
    watch: (...args) => { const stop = vue.watch(...args); stops.push(stop); return stop; },
    window: { scrollTo() {} },
  };
  const mocks = {
    "@vueuse/core": { watchDebounced: (_source, fn) => { debounced.push(fn); return () => {}; } },
    "~/utils/publicPageError": { publicPageError: (e) => ({ statusCode: e?.statusCode || 503, statusMessage: "Blog unavailable" }) },
    "~/utils/structuredData": { buildBreadcrumbStructuredData: () => null, serializeStructuredData: JSON.stringify },
    "~/composables/blog/useBlogApi": { useBlogApi: () => ({ fetchBlogPosts: async (params) => {
      calls.push({ ...params });
      return fetcher ? fetcher(params, calls.length) : result(params.page);
    } }) },
  };
  const setup = new AsyncFunction("require", "exports", ...Object.keys(globals), `${code}\nreturn { postsResponse, postsError, postsPending, searchTerm, retryLoad, handleCategoryUpdate, handleSortUpdate };`)(
    (name) => mocks[name] ?? catalogLocaleModules[name] ?? {}, {}, ...Object.values(globals),
  );
  const unmount = () => { for (const fn of hooks) fn(); };
  t.after(() => { unmount(); for (const stop of stops) stop(); });
  return { router, route, nuxtRoute, calls, setup, unmount, debounced };
}

test("leaving blogs then changing catalog/search/page never requests blog posts or rewrites the catalog URL", async (t) => {
  const c = await start(t); const state = await c.setup;
  assert.equal(c.calls.length, 1);
  for (const path of ["/about-us", "/contact", "/catalog?q=ფარი", "/catalog?q=ფარი&page=2", "/catalog/category/sarkeebi?page=2", "/blogs/122-article?page=2"]) {
    await c.router.push(path); await flush();
    await state.retryLoad();
    assert.equal(c.calls.length, 1, path);
    const before = c.router.currentRoute.value.fullPath;
    state.searchTerm.value = "queued blog search";
    for (const callback of c.debounced) await callback();
    assert.equal(c.router.currentRoute.value.fullPath, before, path);
  }
});

test("authoritative router path/query wins while Nuxt's old blog route is still displayed", async (t) => {
  const c = await start(t, { delayedNuxtRoute: true }); await c.setup;
  await c.router.push("/catalog?q=ფარი&page=2");
  c.nuxtRoute.query = { page: "2", q: "ფარი" }; await flush();
  assert.equal(c.calls.length, 1);
  await c.router.push("/blogs?search=ზეთი&category=maintenance&ordering=oldest&page=2"); await flush();
  assert.deepEqual(c.calls.at(-1), { placement: "list", page: 2, search: "ზეთი", category: "maintenance", ordering: "oldest" });
});

test("an initial request completing after unmount cannot install active route watchers", async (t) => {
  const initial = deferred();
  const c = await start(t, { fetcher: () => initial.promise });
  c.unmount();
  await c.router.push("/catalog?q=ფარი&page=2");
  initial.resolve(result()); await c.setup;
  await c.router.push("/catalog?q=სარკე&page=3"); await flush();
  assert.equal(c.calls.length, 1);
});

test("late blog responses/errors cannot overwrite state after leaving, and returning loads the real blog page", async (t) => {
  for (const fail of [false, true]) {
    const pending = deferred();
    const c = await start(t, { fetcher: (params, call) => call === 2 ? pending.promise : result(params.page) });
    const state = await c.setup;
    await c.router.push("/blogs?page=2"); await flush();
    assert.equal(c.calls.length, 2);
    await c.router.push("/catalog?page=2"); await flush();
    if (fail) pending.reject({ statusCode: 404 }); else pending.resolve(result(2));
    await flush();
    assert.equal(state.postsResponse.value.current_page, 1);
    assert.equal(state.postsError.value, null);
    await c.router.push("/blogs?page=3&search=ზეთი"); await flush();
    assert.deepEqual(c.calls.at(-1), { placement: "list", page: 3, search: "ზეთი" });
    assert.equal(state.postsResponse.value.current_page, 3);
  }
});

test("normal blog pagination, category, sort and search remain active, including the slash alias", async (t) => {
  const c = await start(t, { path: "/blogs/" }); const state = await c.setup;
  await c.router.push("/blogs?page=2&category=maintenance&search=ზეთი&ordering=oldest"); await flush();
  assert.deepEqual(c.calls.at(-1), { placement: "list", page: 2, category: "maintenance", search: "ზეთი", ordering: "oldest" });
  await state.handleCategoryUpdate("tips"); await flush();
  assert.equal(c.router.currentRoute.value.query.page, undefined);
  assert.equal(c.calls.at(-1).category, "tips");
  await state.handleSortUpdate("newest"); await flush();
  assert.equal(c.router.currentRoute.value.query.ordering, undefined);
  state.searchTerm.value = "სარკე";
  for (const callback of c.debounced) await callback(); await flush();
  assert.equal(c.calls.at(-1).search, "სარკე");
});
