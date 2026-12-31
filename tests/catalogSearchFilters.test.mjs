import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { catalogSearchTextRuntime } from "./helpers/catalogSearchText.mjs";

const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse } = require("@vue/compiler-sfc");
const { createRouter, createMemoryHistory } = require("vue-router");

async function catalog(t, location, facets = {}, options = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:pathMatch(.*)*", component: { render: () => null } }] });
  await router.push(location);
  const requests = [];
  const categoryRequests = [];
  const response = { count: 0, results: [], total_pages: 1, page_size: 15, facets, vehicle_variant_label: options.variantLabel };
  const categories = [{ id: 1, slug: "lights", name: "ფარები", product_count: 3 }, { id: 2, slug: "mirrors", name: "სარკეები", product_count: 4 }];
  const api = {
    getCatalogCategory: async (slug) => ({ data: vue.ref(categories.find((item) => item.slug === slug)), error: vue.ref(null) }),
    getCatalogCategoryRaw: async (slug) => categories.find((item) => item.slug === slug),
    getCatalogProducts: async (params) => { requests.push(params); return { data: vue.ref(response), error: vue.ref(options.listError || null) }; },
    getCatalogProductsRaw: async (params) => { requests.push(params); return options.getCatalogProductsRaw ? options.getCatalogProductsRaw(params) : response; },
    getCatalogCategories: async (includeEmpty = false) => { categoryRequests.push(includeEmpty); return { data: vue.ref(categories), error: vue.ref(null) }; },
    getCatalogCategoriesRaw: async (includeEmpty = false) => { categoryRequests.push(includeEmpty); return categories; },
    getVehicleMakes: options.getVehicleMakes ?? (async () => []),
    getVehicleModels: options.getVehicleModels ?? (async () => []),
    getVehicleYears: options.getVehicleYears ?? (async () => []),
    getVehicleEngines: options.getVehicleEngines ?? (async () => []),
  };
  const mocks = {
    "@sentry/nuxt": { captureException() {} },
    "~/utils/productRequestDiagnostics": { createProductTrace: () => ({ diagnostic() {}, rejectedField: () => options.rejectedField }) },
    "~/utils/pageScrollCoordinator": { markPagePending() {}, markPageReady() {} },
    "@vueuse/core": { useMediaQuery: () => vue.ref(false) },
    pinia: { storeToRefs: () => ({ settings: vue.ref({}) }) },
    "~/composables/useIndexingPolicy": { useIndexingPolicy: () => ({ robots: vue.ref("") }) },
    "~/composables/catalog/useVehicleInterestTracking": { useVehicleInterestTracking: () => ({ capture: async () => {} }) },
    "~/composables/catalog/useCatalogApi": { useCatalogApi: () => api },
    "~/composables/catalog/useCatalogSearchAnalytics": { useCatalogSearchAnalytics: () => ({ captureSearch() {}, recordSearchResults() {} }) },
    "~/utils/routePaths": { getCatalogCategorySlugFromPath: (path) => /^\/catalog\/category\/([^/]+)/.exec(path)?.[1] || null, buildCatalogCategoryPath: (slug) => `/catalog/category/${slug}` },
    "~/utils/cmsCollectionSeo": {}, "~/utils/structuredData": {}, "~/utils/publicPageError": { publicPageError: () => ({ statusCode: 503 }) },
  };
  const stops = [];
  const unmountCallbacks = [];
  const globals = {
    setResponseStatus: code => { options.status = code; }, createError: require("h3").createError,
    ...vue, defineProps: () => ({ data: options.data }), useRoute: () => new Proxy({}, { get: (_, key) => router.currentRoute.value[key] }), useRouter: () => router,
    useRuntimeConfig: () => ({ public: {} }), useSiteSettings: () => ({}),
    watch: (...args) => { const stop = vue.watch(...args); stops.push(stop); return stop; },
    onMounted() {}, onBeforeUnmount: (callback) => unmountCallbacks.push(callback), useHead() {}, useSeoMeta() {},
  };
  const useSearchText = catalogSearchTextRuntime(globals.useRoute);
  mocks["~/composables/catalog/useCatalogSearchText"] = { useCatalogSearchText: useSearchText };
  t.after(() => stops.forEach((stop) => stop()));
  const { descriptor } = parse(readFileSync(new URL("../app/components/SmartComponents/ProductCatalog/ProductCatalog.vue", import.meta.url), "utf8"));
  const output = ts.transpileModule(descriptor.scriptSetup.content.replaceAll("import.meta.dev", "false").replaceAll("import.meta.client", String(Boolean(options.client))), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const controls = await new AsyncFunction("require", "exports", "useState", ...Object.keys(globals), `${output}\nreturn { invalidFilter, title, breadcrumbItems, handleRemoveSearch, handleRemoveActiveFilter, buildParamsFromControls, buildRouteQueryFromControls, buildRoutePathFromControls, selectedCategoryLabel, setSelectedCategorySlugs, selectedSort, handleMobileFilterApply, handleResetFilters, loadCategories, activeFilterChips, hasActiveMobileSheetControls, vehicleMakesResponse, vehicleMakesPending, vehicleMakesError, vehicleMakesRequest, handleDesktopVehicleMakeUpdate, handleDesktopVehicleModelUpdate, handleDesktopVehicleYearUpdate, handleDraftVehicleMakeUpdate, handleDraftVehicleModelUpdate, handleDraftVehicleYearUpdate, draftVehicle, loadVehicleOptionsForDraft, vehicleModelsResponse, vehicleYearsResponse, vehicleOptionsError, desktopFiltersDisabled, canRefineVehicle, productsResponse, linksToCategoryPages };`)(
    (name) => mocks[name] ?? catalogLocaleModules[name] ?? (name.endsWith(".vue") ? {} : require(name)), {}, (_key, initial) => vue.ref(initial()), ...Object.values(globals),
  );
  return { ...controls, requests, categoryRequests, router, useSearchText, unmount: () => unmountCallbacks.forEach((callback) => callback()) };
}

test("direct category links are offered on clean catalog routes only", async (t) => {
  for (const path of ["/catalog", "/catalog/category/lights", "/catalog/category/lights?page=2"]) {
    const c = await catalog(t, path);
    assert.equal(c.linksToCategoryPages.value, true, path);
  }
  for (const path of ["/catalog?q=mirror", "/catalog?categories=lights,mirrors", "/catalog/category/lights?make=subaru", "/catalog/category/lights?in_stock=true"]) {
    const c = await catalog(t, path);
    assert.equal(c.linksToCategoryPages.value, false, path);
  }
});

test("initial catalog request, pagination and sorting preserve all header filters", async (t) => {
  const c = await catalog(t, "/catalog?q=part&make=subaru&model=forester&year=2018&categories=lights,mirrors");
  assert.deepEqual(c.requests[0], { page: 1, page_size: 15, q: "part", make: "subaru", model: "forester", year: 2018, categories: "lights,mirrors" });
  assert.equal(c.selectedCategoryLabel.value, "ფარები, სარკეები");
  c.selectedSort.value = "price_asc";
  assert.deepEqual(c.buildRouteQueryFromControls(2), { q: "part", categories: "lights,mirrors", make: "subaru", model: "forester", year: "2018", ordering: "price_asc", page: "2" });
  assert.equal(c.buildRoutePathFromControls(), "/catalog");
});

for (const draft of ["", "სარკე"]) {
  test(`sidebar model change uses the header's ${draft ? "edited" : "cleared"} query`, async (t) => {
    const c = await catalog(t, "/catalog?q=წინა+გიტარა&make=subaru&model=legacy&page=3");
    const headerText = c.useSearchText();
    headerText.value = draft;
    // Typing alone remains unsubmitted; the next filter action applies it.
    assert.equal(c.router.currentRoute.value.query.q, "წინა გიტარა");
    assert.equal(c.buildParamsFromControls().q, "წინა გიტარა");
    await c.handleDesktopVehicleModelUpdate("forester");
    await vue.nextTick();
    assert.equal(c.router.currentRoute.value.query.q, draft || undefined);
    assert.equal(c.router.currentRoute.value.query.model, "forester");
    assert.equal(c.router.currentRoute.value.query.page, undefined);
    assert.equal(c.buildParamsFromControls().q, draft || undefined);
    assert.equal(headerText.value, draft);
  });
}

test("an incomplete one-character header draft is not sent by a sidebar filter", async (t) => {
  const c = await catalog(t, "/catalog?q=წინა+გიტარა&make=subaru&model=legacy");
  const headerText = c.useSearchText();
  headerText.value = "ფ";
  await c.handleDesktopVehicleModelUpdate("forester");
  await vue.nextTick();
  assert.equal(c.router.currentRoute.value.query.q, "წინა გიტარა");
  assert.equal(c.buildParamsFromControls().q, "წინა გიტარა");
  assert.equal(headerText.value, "ფ");
});

test("mobile filter apply also honors a cleared header query", async (t) => {
  const c = await catalog(t, "/catalog?q=წინა+გიტარა&make=subaru&model=legacy");
  const headerText = c.useSearchText();
  headerText.value = "";
  await c.handleMobileFilterApply({ selectedCategoryId: null, selectedCategorySlugs: [], minPrice: "", maxPrice: "", sort: "recommended", selectedBrand: "", selectedPlacement: "", selectedSide: "", inStock: false, onSale: false, vehicle: { make: "subaru", model: "forester", year: "", engine: "" } });
  await vue.nextTick();
  assert.equal(c.router.currentRoute.value.query.q, undefined);
  assert.equal(c.router.currentRoute.value.query.model, "forester");
  assert.equal(c.buildParamsFromControls().q, undefined);
  assert.equal(headerText.value, "");
});

test("each active category chip removes only its own filter", async (t) => {
  const c = await catalog(t, "/catalog?q=part&categories=1,mirrors&page=2");
  assert.deepEqual(c.activeFilterChips.value, [
    { key: "category:1", label: "ფარები" },
    { key: "category:mirrors", label: "სარკეები" },
  ]);

  await c.handleRemoveActiveFilter("category:1");
  assert.deepEqual(c.activeFilterChips.value, [{ key: "category:mirrors", label: "სარკეები" }]);
  assert.deepEqual(c.router.currentRoute.value.query, { q: "part", categories: "mirrors" });
  assert.equal(c.buildParamsFromControls().categories, "mirrors");

  await c.handleRemoveActiveFilter("category:mirrors");
  assert.deepEqual(c.activeFilterChips.value, []);
  assert.deepEqual(c.router.currentRoute.value.query, { q: "part" });
  assert.equal(c.buildParamsFromControls().categories, undefined);
});

test("a category page chip shows the category name alone and returns to the catalog", async (t) => {
  const c = await catalog(t, "/catalog/category/lights");
  assert.deepEqual(c.activeFilterChips.value, [{ key: "category", label: "ფარები" }]);
  await c.handleRemoveActiveFilter("category");
  assert.equal(c.router.currentRoute.value.path, "/catalog");
  assert.deepEqual(c.activeFilterChips.value, []);
});

test("mobile filter apply preserves category selections and reset clears them", async (t) => {
  const c = await catalog(t, "/catalog?categories=lights,mirrors");
  await c.handleMobileFilterApply({ selectedCategoryId: null, selectedCategorySlugs: ["lights", "mirrors"], minPrice: "10", maxPrice: "", sort: "price_asc", selectedBrand: "", selectedPlacement: "", selectedSide: "", inStock: true, onSale: false, vehicle: { make: "", model: "", year: "", engine: "" } });
  assert.equal(c.router.currentRoute.value.query.categories, "lights,mirrors");
  assert.equal(c.router.currentRoute.value.query.in_stock, "true");
  await c.handleResetFilters();
  assert.equal(c.router.currentRoute.value.query.categories, undefined);
});

test("API helpers carry the same category and vehicle conditions to products and suggestions", async () => {
  const endpoints = [];
  const source = readFileSync(new URL("../app/composables/catalog/useCatalogApi.ts", import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  const fetch = async (endpoint) => { endpoints.push(endpoint); return []; };
  const module = new Function("require", "exports", "apiFetch", `${output}\nreturn exports;`)(() => ({ apiFetchRaw: fetch, useCatalogVehicleMakes: () => ({ getVehicleMakes: () => fetch("/catalog/vehicles/makes/") }) }), exports, fetch);
  const api = module.useCatalogApi();
  const filters = { make: "subaru", model: "forester", year: 2018, categories: "lights,mirrors" };
  await api.getCatalogProductsRaw({ q: "17A 853 651", ...filters });
  await api.getCatalogProductSuggestions("17A 853 651", filters);
  const queries = endpoints.map((endpoint) => Object.fromEntries(new URL(endpoint, "https://example.test").searchParams));
  assert.deepEqual(queries[0], queries[1]);
  assert.deepEqual(queries[0], { q: "17A 853 651", make: "subaru", model: "forester", year: "2018", categories: "lights,mirrors" });
  await api.getCatalogCategoriesRaw();
  assert.equal(endpoints[2], "/catalog/categories/");
});


test("catalog category lists exclude empty categories on initial load and reload", async (t) => {
  const c = await catalog(t, "/catalog");
  await c.loadCategories();
  assert.deepEqual(c.categoryRequests, [false, false]);
});

test("client catalog products become ready while make options are still loading", async (t) => {
  let resolve;
  const pending = new Promise((yes) => { resolve = yes; });
  const c = await catalog(t, "/catalog", {}, { client: true, getVehicleMakes: () => pending });
  assert.equal(c.requests.length, 1);
  assert.equal(c.vehicleMakesPending.value, true);
  resolve([{ id: 1, name: "Toyota", slug: "toyota" }]);
  await c.vehicleMakesRequest;
  assert.equal(c.vehicleMakesPending.value, false);
  assert.equal(c.vehicleMakesResponse.value[0].slug, "toyota");
});

test("SSR waits for make options and returns a complete initial filter", async (t) => {
  let resolve, finished = false;
  const pending = new Promise((yes) => { resolve = yes; });
  const setup = catalog(t, "/catalog", {}, { getVehicleMakes: () => pending }).then((c) => { finished = true; return c; });
  for (let i = 0; i < 5; i++) await vue.nextTick();
  assert.equal(finished, false);
  resolve([{ id: 1, name: "Toyota", slug: "toyota" }]);
  const c = await setup;
  assert.equal(c.vehicleMakesResponse.value[0].slug, "toyota");
  assert.equal(c.vehicleMakesPending.value, false);
});

for (const fail of [false, true]) {
  test(`late make ${fail ? "failure" : "response"} cannot update a departed catalog`, async (t) => {
    let resolve, reject;
    const pending = new Promise((yes, no) => { resolve = yes; reject = no; });
    const c = await catalog(t, "/catalog", {}, { client: true, getVehicleMakes: () => pending });
    c.unmount();
    if (fail) reject(new Error("offline"));
    else resolve([{ id: 1, name: "Toyota", slug: "toyota" }]);
    await c.vehicleMakesRequest;
    assert.deepEqual(c.vehicleMakesResponse.value, []);
    assert.equal(c.vehicleMakesError.value, null);
  });
}

test("make loading failure does not prevent client catalog products from rendering", async (t) => {
  const c = await catalog(t, "/catalog", {}, { client: true, getVehicleMakes: async () => { throw new Error("offline"); } });
  await c.vehicleMakesRequest;
  assert.equal(c.requests.length, 1);
  assert.equal(c.vehicleMakesPending.value, false);
  assert.match(c.vehicleMakesError.value.message, /offline/);
});

for (const legacyValue of ["true", "false"]) {
  test(`obsolete has_image=${legacyValue} links cannot filter products or survive new listing links`, async (t) => {
    const c = await catalog(t, `/catalog?q=part&has_image=${legacyValue}&in_stock=true&on_sale=true`);
    assert.deepEqual(c.requests[0], { page: 1, page_size: 15, q: "part", in_stock: true, on_sale: true });
    assert.deepEqual(c.buildRouteQueryFromControls(2), { q: "part", in_stock: "true", on_sale: "true", page: "2" });
    assert.equal(c.activeFilterChips.value.some((chip) => chip.key === "has_image"), false);
  });
}


test("category-only searches mark mobile filters active, including multiple categories", async (t) => {
  const c = await catalog(t, "/catalog?categories=lights,mirrors");
  assert.equal(c.hasActiveMobileSheetControls.value, true);
  c.setSelectedCategorySlugs([]);
  assert.equal(c.hasActiveMobileSheetControls.value, false);
});


test("zero-result selected brands retain their real chip label for slug and ID links", async (t) => {
  for (const brand of ["tyc", "46"]) {
    const c = await catalog(t, `/catalog?brand=${brand}&side=left&on_sale=true`, {
      brands: [{ id: 46, slug: "tyc", name: "TYC", count: 0 }],
      sides: [{ value: "left", label: "მარცხენა", count: 0 }],
    });
    assert.equal(c.activeFilterChips.value.find((chip) => chip.key === "brand").value, "TYC");
    assert.equal(c.activeFilterChips.value.find((chip) => chip.key === "side").value, "მარცხენა");
  }
});

const flushCatalog = () => new Promise((resolve) => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

test("vehicle steps reuse models and years while products filter once per selection", async (t) => {
  const calls = [];
  const c = await catalog(t, "/catalog", {}, {
    getVehicleModels: async (make) => { calls.push(["models", make]); return []; },
    getVehicleYears: async (make, model) => { calls.push(["years", make, model]); return []; },
    getVehicleEngines: async (...args) => { calls.push(["engines", ...args]); return []; },
  });
  await c.handleDesktopVehicleMakeUpdate("subaru");
  await flushCatalog();
  await c.handleDesktopVehicleModelUpdate("ascent");
  await flushCatalog();
  await c.handleDesktopVehicleYearUpdate("2020");
  await flushCatalog();
  await c.handleDesktopVehicleYearUpdate("2021");
  await flushCatalog();
  await c.loadVehicleOptionsForDraft();
  assert.deepEqual(calls, [
    ["models", "subaru"], ["years", "subaru", undefined],
    ["years", "subaru", "ascent"],
    ["engines", "subaru", "ascent", 2020],
    ["engines", "subaru", "ascent", 2021],
  ]);
  assert.equal(c.requests.length, 5);
  assert.deepEqual(c.requests.at(-1), { page: 1, page_size: 15, make: "subaru", model: "ascent", year: 2021 });
  await c.handleDesktopVehicleMakeUpdate("toyota");
  await flushCatalog();
  assert.deepEqual(calls.slice(-2), [["models", "toyota"], ["years", "toyota", undefined]]);
  assert.deepEqual(c.requests.at(-1), { page: 1, page_size: 15, make: "toyota" });
});

test("desktop model and year can change during product loading and the last selection wins", async (t) => {
  const pending = [];
  const c = await catalog(t, "/catalog", {}, {
    getVehicleModels: async () => [{ slug: "forester", name: "Forester" }],
    getVehicleYears: async () => [{ year: 2020 }],
    getCatalogProductsRaw: () => {
      const request = deferred();
      pending.push(request);
      return request.promise;
    },
  });
  await c.handleDesktopVehicleMakeUpdate("subaru");
  await flushCatalog();
  assert.equal(c.desktopFiltersDisabled.value, true);
  assert.equal(c.canRefineVehicle.value, true);
  assert.equal(c.vehicleModelsResponse.value[0].slug, "forester");
  await c.handleDesktopVehicleModelUpdate("forester");
  await flushCatalog();
  assert.equal(c.canRefineVehicle.value, true);
  await c.handleDesktopVehicleYearUpdate("2020");
  await flushCatalog();
  assert.equal(pending.length, 3);
  assert.deepEqual(c.requests.at(-1), { page: 1, page_size: 15, make: "subaru", model: "forester", year: 2020 });
  const response = { count: 3, results: [], total_pages: 1, page_size: 15, facets: {} };
  pending[2].resolve(response);
  await flushCatalog();
  assert.equal(c.desktopFiltersDisabled.value, false);
  pending[1].resolve({ ...response, count: 20 });
  pending[0].reject(new Error("stale"));
  await flushCatalog();
  assert.equal(c.productsResponse.value.count, 3);
  assert.equal(c.router.currentRoute.value.query.year, "2020");
});

test("non-vehicle desktop filters stay disabled through product completion", async (t) => {
  const models = deferred(), years = deferred(), products = deferred();
  const c = await catalog(t, "/catalog", {}, {
    getVehicleModels: () => models.promise,
    getVehicleYears: () => years.promise,
    getCatalogProductsRaw: () => products.promise,
  });
  const transitions = [];
  const stop = vue.watch(c.desktopFiltersDisabled, (value) => transitions.push(value), { flush: "sync" });
  t.after(stop);
  const updating = c.handleDesktopVehicleMakeUpdate("subaru");
  assert.equal(c.desktopFiltersDisabled.value, true);
  assert.equal(c.canRefineVehicle.value, false);
  models.resolve([]);
  await flushCatalog();
  assert.equal(c.requests.length, 1);
  years.resolve([]);
  await updating;
  assert.equal(c.requests.length, 2);
  assert.equal(c.desktopFiltersDisabled.value, true);
  assert.deepEqual(transitions, [true]);
  products.resolve({ count: 0, results: [], total_pages: 1, page_size: 15, facets: {} });
  await flushCatalog();
  assert.deepEqual(transitions, [true, false]);
});

test("failed vehicle options remain retryable and product errors release desktop filters", async (t) => {
  let fail = true, modelCalls = 0;
  const c = await catalog(t, "/catalog", {}, {
    getVehicleModels: async () => { modelCalls++; if (fail) throw new Error("offline"); return []; },
    getCatalogProductsRaw: async () => { throw new Error("products offline"); },
  });
  await c.handleDesktopVehicleMakeUpdate("subaru");
  await flushCatalog();
  assert.equal(c.desktopFiltersDisabled.value, false);
  assert.match(c.vehicleOptionsError.value.message, /offline/);
  fail = false;
  await c.handleDesktopVehicleMakeUpdate("subaru");
  await flushCatalog();
  assert.equal(modelCalls, 2);
  assert.equal(c.vehicleOptionsError.value, null);
  assert.equal(c.desktopFiltersDisabled.value, false);
});

test("late vehicle responses cannot replace the latest draft or populate a departed catalog", async (t) => {
  const oldModels = deferred();
  const c = await catalog(t, "/catalog", {}, {
    getVehicleModels: async (make) => make === "subaru" ? oldModels.promise : [{ slug: "camry", name: "Camry" }],
    getVehicleYears: async (make) => [{ year: make === "subaru" ? 2019 : 2020 }],
  });
  const first = c.handleDraftVehicleMakeUpdate("subaru");
  await c.handleDraftVehicleMakeUpdate("toyota");
  oldModels.resolve([{ slug: "ascent", name: "Ascent" }]);
  await first;
  assert.equal(c.vehicleModelsResponse.value[0].slug, "camry");
  assert.equal(c.vehicleYearsResponse.value[0].year, 2020);

  const late = deferred();
  const departed = await catalog(t, "/catalog", {}, { getVehicleModels: () => late.promise });
  const loading = departed.handleDraftVehicleMakeUpdate("subaru");
  departed.unmount();
  late.resolve([{ slug: "ascent", name: "Ascent" }]);
  await loading;
  assert.deepEqual(departed.vehicleModelsResponse.value, []);
});


test("sidebar controls never turn an unsubmitted VIN into product q", async (t) => {
  const c = await catalog(t, "/catalog?q=კაპოტი&make=subaru&model=legacy");
  const text = c.useSearchText();
  for (const value of ["1HGCM82633A004352", "VIN: short"]) {
    text.value = value;
    const query = c.buildRouteQueryFromControls(1);
    assert.equal(query.q, "კაპოტი");
    assert.ok(!JSON.stringify(query).includes(value));
  }
});


test("VIN API helper uses POST body, abort signal and bounded no-retry request", async () => {
  const calls = [];
  const source = readFileSync(new URL("../app/composables/catalog/useCatalogApi.ts", import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  const fetch = async (...args) => { calls.push(args); return { status: "unrecognized" }; };
  const module = new Function("require", "exports", "apiFetch", `${output}\nreturn exports;`)(() => ({ apiFetchRaw: fetch, useCatalogVehicleMakes: () => ({}) }), exports, fetch);
  const controller = new AbortController();
  await module.useCatalogApi().decodeVehicleVin("1HGCM82633A004352", controller.signal);
  assert.deepEqual(calls, [["/catalog/vehicles/vin/", { method: "POST", body: { vin: "1HGCM82633A004352" }, signal: controller.signal, timeout: 12000, retry: 0 }]]);
});


test("decoded version survives catalog pagination, sorting, part query and same-car mobile refinement", async (t) => {
  const c = await catalog(t, "/catalog?make=vw&model=jetta&year=2017&variant=gli", {}, { variantLabel: "GLI" });
  assert.equal(c.requests[0].variant, "gli");
  assert.match(c.activeFilterChips.value.find((chip) => chip.key === "vehicle").value, /GLI/);
  c.useSearchText().value = "ბამპერი";
  c.selectedSort.value = "price_asc";
  const query = c.buildRouteQueryFromControls(2);
  assert.equal(query.variant, "gli");
  assert.equal(query.q, "ბამპერი");
  assert.equal(query.page, "2");
  await c.handleMobileFilterApply({ selectedCategoryId: null, minPrice: "", maxPrice: "", sort: "recommended", selectedBrand: "", selectedPlacement: "", selectedSide: "", inStock: true, onSale: false,
    vehicle: { make: "vw", model: "jetta", year: "2017", engine: "" } });
  assert.equal(c.router.currentRoute.value.query.variant, "gli");
  await c.handleDesktopVehicleYearUpdate("2018");
  await flushCatalog();
  assert.equal(c.router.currentRoute.value.query.variant, undefined);
  assert.equal(c.requests.at(-1).variant, undefined);
});

test("resetting the car clears VIN context and an unspecified trim is omitted from the vehicle label", async (t) => {
  const c = await catalog(t, "/catalog?make=vw&model=jetta&year=2017&variant=unspecified");
  assert.match(c.activeFilterChips.value.find((chip) => chip.key === "vehicle").value, /2017$/);
  await c.handleResetFilters();
  assert.equal(c.router.currentRoute.value.query.variant, undefined);
  assert.equal(c.requests.at(-1).variant, undefined);
});

for (const [field, expected] of [
  ["Year", { make: "subaru", model: "forester" }],
  ["Model", { make: "subaru" }],
  ["Make", {}],
]) {
  test(`desktop clearing ${field} applies once, resets dependencies, and keeps unrelated filters`, async (t) => {
    const c = await catalog(t, "/catalog?q=part&make=subaru&model=forester&year=2014&variant=touring&categories=lights&brand=tyc");
    await c[`handleDesktopVehicle${field}Update`]("");
    await flushCatalog();
    assert.deepEqual(c.requests.at(-1), { page: 1, page_size: 15, q: "part", categories: "lights", brand: "tyc", ...expected });
    assert.equal(c.requests.length, 2);
    assert.equal(c.router.currentRoute.value.query.variant, undefined);
  });

  test(`mobile clearing ${field} stays a draft until Apply`, async (t) => {
    const c = await catalog(t, "/catalog?q=part&make=subaru&model=forester&year=2014&variant=touring");
    const original = c.router.currentRoute.value.fullPath;
    await c[`handleDraftVehicle${field}Update`]("");
    await flushCatalog();
    assert.equal(c.router.currentRoute.value.fullPath, original);
    assert.equal(c.requests.length, 1);
    assert.deepEqual(c.draftVehicle.value, { make: expected.make || "", model: expected.model || "", year: "", engine: "" });
    await c.handleMobileFilterApply({ selectedCategoryId: null, selectedCategorySlugs: [], minPrice: "", maxPrice: "", sort: "recommended", selectedBrand: "", selectedPlacement: "", selectedSide: "", inStock: false, onSale: false, vehicle: c.draftVehicle.value });
    await flushCatalog();
    assert.deepEqual(c.requests.at(-1), { page: 1, page_size: 15, q: "part", ...expected });
    assert.equal(c.router.currentRoute.value.query.variant, undefined);
  });
}

test("removing the search chip clears the shared word only, resets pagination and Back restores it", async (t) => {
  const c = await catalog(t, "/catalog?q=კაპოტი&make=subaru&model=forester&year=2018&variant=sport&brand=tyc&in_stock=true&ordering=price_asc&page=3");
  const original = c.router.currentRoute.value.fullPath;
  const headerText = c.useSearchText();
  await c.handleRemoveSearch(); await vue.nextTick();
  assert.equal(c.router.currentRoute.value.query.q, undefined);
  assert.equal(headerText.value, "");
  assert.deepEqual(c.router.currentRoute.value.query, { make: "subaru", model: "forester", year: "2018", variant: "sport", brand: "tyc", in_stock: "true", ordering: "price_asc" });
  assert.equal(c.buildParamsFromControls().q, undefined);
  const returned = new Promise((resolve) => { const stop = c.router.afterEach(() => { stop(); resolve(); }); });
  c.router.back(); await returned; await vue.nextTick();
  assert.equal(c.router.currentRoute.value.fullPath, original);
  assert.equal(headerText.value, "კაპოტი");
});

test("removing the vehicle chip preserves the word, category and refinement filters", async (t) => {
  const c = await catalog(t, "/catalog?q=კაპოტი&make=subaru&model=forester&year=2018&variant=sport&categories=lights&brand=tyc&page=3");
  await c.handleRemoveActiveFilter("vehicle"); await vue.nextTick();
  assert.deepEqual(c.router.currentRoute.value.query, { q: "კაპოტი", categories: "lights", brand: "tyc" });
  assert.equal(c.useSearchText().value, "კაპოტი");
});


const modelData = { title: "Subaru Forester-ის ავტონაწილები", vehicle_model: {
  url: "/subaru-forester", make: { id: 1, name: "Subaru", slug: "subaru" },
  model: { id: 2, name: "Forester", slug: "forester" },
  breadcrumbs: [{ name: "მთავარი", url: "/" }, { name: "კატალოგი", url: "/catalog" },
    { name: "Subaru", url: "/vehicles/143-subaru" }, { name: "Subaru Forester", url: "/subaru-forester" }],
} };

test("model CMS page requests all years through the original catalog API without query defaults", async (t) => {
  const c = await catalog(t, "/subaru-forester", {}, { data: modelData });
  assert.deepEqual(c.requests[0], { page: 1, page_size: 15, make: "subaru", model: "forester" });
  assert.deepEqual(c.buildRouteQueryFromControls(1), {});
  assert.equal(c.buildRoutePathFromControls(), "/subaru-forester");
  assert.equal(c.title.value, modelData.title);
  assert.deepEqual(c.breadcrumbItems.value.map((b) => b.label), modelData.vehicle_model.breadcrumbs.map((b) => b.name));
});

test("model CMS page preserves its route with exact year, search, category, price, sort and pagination", async (t) => {
  const c = await catalog(t, "/subaru-forester?year=2008&q=mirror&category=lights&min_price=50", {}, { data: modelData });
  assert.deepEqual(c.requests[0], { page: 1, page_size: 15, make: "subaru", model: "forester", year: 2008, q: "mirror", category: "lights", min_price: 50 });
  c.selectedSort.value = "price_asc";
  assert.deepEqual(c.buildRouteQueryFromControls(2), { year: "2008", q: "mirror", category: "lights", min_price: "50", ordering: "price_asc", page: "2" });
  assert.equal(c.buildRoutePathFromControls(), "/subaru-forester");
  await c.handleDesktopVehicleYearUpdate("2020");
  await vue.nextTick();
  assert.equal(c.router.currentRoute.value.path, "/subaru-forester");
  assert.equal(c.buildParamsFromControls().year, 2020);
  const returned = new Promise((resolve) => { const stop = c.router.afterEach(() => { stop(); resolve(); }); });
  c.router.back(); await returned; await vue.nextTick();
  assert.equal(c.buildParamsFromControls().year, 2008);
});

test("changing model or removing vehicle leaves its model page with correct existing catalog filters", async (t) => {
  const c = await catalog(t, "/subaru-forester?q=mirror&categories=lights&year=2008", {}, { data: modelData });
  await c.handleDesktopVehicleModelUpdate("outback"); await vue.nextTick();
  assert.equal(c.router.currentRoute.value.path, "/catalog");
  assert.equal(c.buildParamsFromControls().model, "outback");
  assert.equal(c.buildParamsFromControls().year, undefined);
  assert.equal(c.router.currentRoute.value.query.q, "mirror");
  const other = await catalog(t, "/subaru-forester?q=mirror&categories=lights", {}, { data: modelData });
  await other.handleRemoveActiveFilter("vehicle"); await vue.nextTick();
  assert.equal(other.router.currentRoute.value.path, "/catalog");
  assert.equal(other.buildParamsFromControls().make, undefined);
  assert.equal(other.buildParamsFromControls().categories, "lights");
});

test("foreign vehicle query cannot turn a Forester SEO page into an Outback page", async (t) => {
  const c = await catalog(t, "/subaru-forester?make=toyota&model=outback", {}, { data: modelData });
  assert.equal(c.requests[0].make, "subaru");
  assert.equal(c.requests[0].model, "forester");
});


const partLanding = { title: "Subaru Forester 2010 — წინა ფარი", vehicle_model: {
  url: "/parts/subaru/forester/2010/headlight-0123456789ab",
  make: { id: 1, name: "Subaru", slug: "subaru" }, model: { id: 2, name: "Forester", slug: "forester" },
  year: 2010, part: "headlight-0123456789ab", part_name: "წინა ფარი", category: "lights",
  breadcrumbs: [{ name: "მთავარი", url: "/" }, { name: "Subaru Forester 2010 — წინა ფარი", url: "/parts/subaru/forester/2010/headlight-0123456789ab" }],
} };

test("derived part landing sends real default make/model/year/category/part and keeps pagination on its canonical path", async (t) => {
  const c = await catalog(t, partLanding.vehicle_model.url, {}, { data: partLanding });
  assert.deepEqual(c.requests[0], { page: 1, page_size: 15, make: "subaru", model: "forester", year: 2010, category: "lights", part: "headlight-0123456789ab" });
  assert.equal(c.title.value, partLanding.title);
  assert.equal(c.buildRoutePathFromControls(), partLanding.vehicle_model.url);
  assert.deepEqual(c.buildRouteQueryFromControls(2), { page: "2" });
  c.selectedSort.value = "price_asc";
  assert.deepEqual(c.buildRouteQueryFromControls(2), { ordering: "price_asc", page: "2" });
  assert.ok(c.activeFilterChips.value.some((chip) => chip.key === "part" && chip.value === "წინა ფარი"));
});

test("changing year or removing the part leaves the fixed SEO landing using the existing normal catalog filters", async (t) => {
  const c = await catalog(t, partLanding.vehicle_model.url, {}, { data: partLanding });
  await c.handleDesktopVehicleYearUpdate("2013");
  await vue.nextTick();
  assert.equal(c.router.currentRoute.value.path, "/catalog/category/lights");
  assert.equal(c.buildParamsFromControls().year, 2013);
  assert.equal(c.buildParamsFromControls().part, partLanding.vehicle_model.part);
  const other = await catalog(t, partLanding.vehicle_model.url, {}, { data: partLanding });
  await other.handleRemoveActiveFilter("part");
  await vue.nextTick();
  assert.equal(other.router.currentRoute.value.path, "/catalog/category/lights");
  assert.equal(other.buildParamsFromControls().part, undefined);
  assert.equal(other.buildParamsFromControls().year, 2010);
});

test("SSR rejects malformed search and reversed price ranges before fetching", async (t) => {
  for (const [query, field] of [["q=ა", "q"], ["q=" + "ა".repeat(256), "q"], ["min_price=50&max_price=12", "max_price"]]) {
    const options = {};
    const c = await catalog(t, "/catalog?" + query, {}, options);
    assert.equal(c.requests.length, 0);
    assert.equal(c.invalidFilter.value, field);
    assert.equal(options.status, 400);
  }
});
test("field validation stays recoverable, unrelated API failures still surface", async (t) => {
  const options = { listError: { statusCode: 500, cause: { response: { status: 400, _data: { categories: "Unknown" } } } } };
  const c = await catalog(t, "/catalog?categories=obsolete", {}, options);
  assert.equal(c.invalidFilter.value, "categories");
  assert.equal(options.status, 400);
  await c.router.push("/catalog");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.invalidFilter.value, "");
  assert.ok(c.productsResponse.value);
  for (const listError of [{ statusCode: 400, data: { detail: "proxy" } }, { statusCode: 502, data: { q: "error" } }]) {
    await assert.rejects(catalog(t, "/catalog?q=mirror", {}, { listError }), { statusCode: 503 });
  }
});
