import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { socialImageRuntime } from "./helpers/socialImage.mjs";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = process.env.FLEXDRIVE_FRONTEND_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(root, "package.json"));
const vue = require("vue");
const { createRouter, createMemoryHistory, RouterLink } = require("vue-router");
const { renderToString } = require("vue/server-renderer");
const { parse, compileScript } = require("@vue/compiler-sfc");
const ts = require("typescript");
const { createHead, renderSSRHead } = await import(pathToFileURL(require.resolve("@unhead/vue/server")));
const headApi = await import(pathToFileURL(require.resolve("@unhead/vue")));
const source = (path) => readFileSync(resolve(root, path), "utf8");
const stub = vue.defineComponent({ render: () => null });
function execute(code, globals = {}, mocks = {}) {
  const exports = {};
  const compiled = ts.transpileModule(code.replaceAll("import.meta.server", "true").replaceAll("import.meta.client", "false").replaceAll("import.meta.dev", "false"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function("require", "exports", "useState", ...Object.keys(globals), `${compiled}\nreturn exports;`)(
    (name) => {
      try { return mocks[name] ?? catalogLocaleModules[name] ?? (name.endsWith(".vue") ? { default: stub } : name.endsWith(".css") ? {} : require(name)); }
      catch (error) { throw new Error(`Could not load ${name}: ${error.message}`, { cause: error }); }
    },
    exports, (_key, initial) => vue.ref(initial()), ...Object.values(globals),
  );
}
function component(path, globals = {}, mocks = {}) {
  return execute(compileScript(parse(source(path), { filename: path }).descriptor, {
    id: "product-content-test", inlineTemplate: true,
  }).content, { ...vue, ...globals }, mocks).default;
}
const helpers = execute(source("app/composables/helpers.ts"));
const structured = execute(source("app/utils/structuredData.ts"));
const publicErrors = execute(source("app/utils/publicPageError.ts"), {}, { "~/utils/httpError": execute(source("app/utils/httpError.ts")) });
const diagnostics = execute(source("app/utils/productRequestDiagnostics.ts"));
const storefront = execute(source("app/utils/storefrontDiagnostics.ts"));
const sentry = execute(source("sentry.options.ts"), {}, {
  "./app/utils/productRequestDiagnostics": diagnostics,
  "./app/utils/storefrontDiagnostics": storefront,
});

test("Sentry keeps the failed Nuxt asset only, even for wrapped or stackless imports", () => {
  const url = "https://flexdrive.ge/_nuxt/BxP42SqA.js";
  const send = (value, originalException) => sentry.storefrontErrorOptions.beforeSend({
    exception: { values: [{ type: "TypeError", value }] },
  }, { originalException });
  for (const event of [
    send("Failed to fetch dynamically imported module: " + url + "?token=PRIVATE"),
    send("error loading dynamically imported module: /_nuxt/BxP42SqA.js#PRIVATE"),
    send("Wrapper", { cause: new TypeError("Importing a module script failed: " + url) }),
    send("Loading chunk 42 failed", { name: "ChunkLoadError", request: url }),
  ]) {
    assert.equal(event.extra.failed_module_url, url);
    assert.doesNotMatch(JSON.stringify(event), /PRIVATE/);
  }
  for (const value of ["Module load failed", "Failed to fetch " + url,
    "Loading chunk failed: https://other.example/_nuxt/other.js",
    "Loading chunk failed: /_nuxt/style.css", "Loading chunk failed: /_nuxt/a.js.html"]) {
    assert.equal(send(value).extra, undefined);
  }
});

test("Vue diagnostics keep only the component, stage and page group without a stack", () => {
  const error = new TypeError("Cannot read properties of null (reading 'PRIVATE')");
  error.stack = undefined;
  storefront.noteVueError(error, "ProductCard", "/ru/checkout/credo/PRIVATE?token=PRIVATE");
  const event = {
    contexts: { nuxt: { info: "https://vuejs.org/error-reference/#runtime-1", propsData: "PRIVATE" } },
    request: { url: "https://flexdrive.ge/profile/orders/PRIVATE" },
    exception: { values: [{ type: "TypeError", mechanism: { type: "auto.function.nuxt.vue-error", handled: false } }] },
  };
  const result = sentry.storefrontErrorOptions.beforeSend(event, { originalException: error });
  assert.equal(result.tags.page, "checkout/credo");
  assert.equal(result.tags.vue_component, "ProductCard");
  assert.equal(result.tags.vue_stage, "render function");
  assert.equal(result.exception.values[0].value, "Cannot read property of null");
  assert.equal(result.exception.values[0].mechanism.handled, false);
  assert.equal("stacktrace" in result.exception.values[0], false);
  assert.equal(JSON.stringify(result).includes("PRIVATE"), false);
  const other = sentry.storefrontErrorOptions.beforeSend(event, {});
  assert.equal(other.tags.page, "profile");
  assert.equal(other.tags.vue_component, undefined);
});

test("only safe stack locations survive, with a fallback for missing SDK frames", () => {
  const error = new Error("PRIVATE");
  error.stack = "Error: PRIVATE\n    at f (https://flexdrive.ge/_nuxt/Test_23.js?PRIVATE:3:41)";
  const file = "https://flexdrive.ge/_nuxt/Test_23.js";
  for (const frames of [undefined, [], [
    { filename: "https://private.example/PRIVATE.js" },
    { filename: file + "?PRIVATE", lineno: 3, colno: 41, vars: { token: "PRIVATE" } },
  ]]) {
    const result = sentry.storefrontErrorOptions.beforeSend({
      exception: { values: [{ value: "PRIVATE", stacktrace: { frames } }] },
      request: { url: "https://flexdrive.ge/en/catalog/PRIVATE?q=PRIVATE" },
      breadcrumbs: [{ message: "PRIVATE" }], extra: { token: "PRIVATE" },
    }, { originalException: error });
    assert.equal(result.tags.page, "catalog/detail");
    const trace = result.exception.values[0].stacktrace.frames;
    assert.equal(trace.length, 1);
    assert.equal(trace[0].filename, file);
    assert.equal(trace[0].lineno, 3);
    assert.equal(trace[0].colno, 41);
    assert.equal(JSON.stringify(result).includes("PRIVATE"), false);
  }
});

test("product load failures preserve only validated diagnostics in Sentry", () => {
  const id = "a1b2c3d4-1234-4abc-8def-123456789abc";
  const event = { user: { email: "PRIVATE" }, request: { url: "PRIVATE" }, exception: {
    values: [{ type: "Error", value: "PRIVATE" }],
  } };
  for (const [cause, failure, status] of [
    [{ response: { status: 502 } }, "http", "502"],
    [{ name: "FetchError", cause: { name: "AbortError" } }, "aborted"],
    [{ name: "FetchError", cause: { name: "TimeoutError" } }, "timeout"],
    [{ name: "FetchError", cause: { name: "TypeError" } }, "network"],
  ]) {
    const diagnostic = diagnostics.productRequestDiagnostics({ statusCode: 500, cause }, id);
    const result = sentry.storefrontErrorOptions.beforeSend(event, { originalException: { cause: diagnostic } });
    assert.deepEqual(result.tags, {
      runtime: "server", page: "unknown",
      operation: "product_detail", product_request_id: id, failure, ...(status ? { http_status: status } : {}),
    });
    assert.equal(JSON.stringify(result).includes("PRIVATE"), false);
  }
  assert.deepEqual(diagnostics.productErrorTags({ cause: {
    operation: "product_detail", failure: "http", requestId: "PRIVATE", status: "PRIVATE",
  } }), { operation: "product_detail", failure: "http" });
});

const schemaImages = execute(source("app/utils/productSchemaImage.ts"));
const indexing = execute(source("app/utils/seoIndexing.ts"));
const paths = execute(source("app/utils/routePaths.ts"), {}, { "~/utils/seoIndexing": indexing });
test("code buttons copy the exact trimmed value, signal success or rejection and reset", async () => {
  const writes = [];
  let reset;
  const button = component("app/components/catalog/ProductCodeCopy.vue", {
    navigator: { clipboard: { writeText: async (text) => {
      writes.push(text);
      if (text === "000-13") throw new Error("denied");
    } } },
    setTimeout: (fn) => { reset = fn; },
  });
  const renderer = vue.createRenderer({
    createElement: tag => ({ tag, children: [] }),
    createText: text => ({ text }), createComment: () => ({}),
    insert: (node, parent) => { node.parent = parent; parent.children.push(node); },
    patchProp: (node, key, old, value) => { node[key] = value; },
    setElementText: (node, text) => { node.text = text; },
    remove: node => { node.parent.children.splice(node.parent.children.indexOf(node), 1); }, parentNode: node => node.parent, nextSibling: () => null,
  });
  for (const [kind, code, locale, label, feedback] of [
    ["SKU", " FD-04-0755 ", "en", "Copy SKU", "Copied"],
    ["OEM", "53112-48420", "ru", "Скопировать OEM", "Скопировано"],
    ["OEM", "000-13", undefined, "OEM-ის კოპირება", "კოპირება ვერ მოხერხდა"],
  ]) {
    const root = { children: [] };
    const app = renderer.createApp(button, { kind, code, locale });
    app.mount(root);
    const el = root.children[0];
    assert.equal(el["aria-label"], label);
    await el.onClick();
    await vue.nextTick();
    assert.equal(el.title, feedback);
    reset();
    await vue.nextTick();
    assert.equal(el.title, label);
    app.unmount();
  }
  assert.deepEqual(writes, ["FD-04-0755", "53112-48420", "000-13"]);
});

const codeCopy = component("app/components/catalog/ProductCodeCopy.vue");
const fitmentsComponent = component("app/components/catalog/ProductFitments.vue", {}, { "~/composables/helpers": helpers });
const fitment = (overrides = {}) => ({
  id: 1, make: { id: 1, name: "Subaru", slug: "subaru" }, model: { id: 1, name: "Forester", slug: "forester" },
  engine: null, year_from: 2012, year_to: 2018, notes: "", ...overrides,
});
const htmlFitments = (props) => renderToString(vue.createSSRApp({ render: () => vue.h(fitmentsComponent, props) }));

test("all real model/year/engine rows and public notes render in initial visible HTML without combining gaps", async () => {
  const html = await htmlFitments({ fitments: [
    fitment({ engine: { id: 1, name: "2.0 ბენზინი", slug: "20-petrol" }, notes: "მხოლოდ facelift ვერსია" }),
    fitment({ id: 2, year_from: 2021, year_to: 2024 }),
    fitment({ id: 3, model: { id: 2, name: "XV", slug: "xv" }, year_from: 2015, year_to: 2015 }),
  ] });
  assert.match(html, /თავსებადობა/);
  for (const expected of ["Subaru Forester", "2012–2018", "2021–2024", "2.0 ბენზინი", "მხოლოდ facelift ვერსია", "Subaru XV", "2015"]) assert.ok(html.includes(expected), expected);
  assert.doesNotMatch(html, /2012–2024|ყველა ძრავი|display:\s*none|<details/);
  assert.equal((html.match(/<tr\b/g) || []).length, 4);
});

test("missing fitments omit the section and universal state never invents model/year compatibility", async () => {
  for (const props of [{}, { fitments: null }, { fitments: [] }]) assert.doesNotMatch(await htmlFitments(props), /<section|მანქანასთან შესაბამისობა/);
  const html = await htmlFitments({ universal: true, fitments: [fitment()] });
  assert.match(html, /უნივერსალური ნაწილი/);
  assert.doesNotMatch(html, /Forester|2012|ყველა მანქანა/);
});

test("fitment text is escaped and complete lists are not cut down to the first model", async () => {
  const entries = Array.from({ length: 31 }, (_, index) => fitment({ id: index + 1, notes: `ვარიანტი ${index + 1}` }));
  entries[0].notes = '<img src=x onerror="alert(1)"> & ქართული';
  const html = await htmlFitments({ fitments: entries });
  assert.equal((html.match(/<tr\b/g) || []).length, 32);
  assert.ok(html.includes("ვარიანტი 31"));
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
});

async function page(overrides = {}, initialTab, query = {}, usePreloadedProduct = false) {
  const head = createHead({ disableDefaults: true });
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: "/catalog/:slug", alias: "/en/catalog/:slug", component: stub }, { path: "/:pathMatch(.*)*", component: stub },
  ] });
  await router.push({ path: usePreloadedProduct ? "/en/catalog/mirror-fd-02-0001" : "/catalog/mirror-fd-02-0001", query });
  const product = {
    id: 1, slug: "mirror-fd-02-0001", name: "სარკის ხუფი", sku: "FD-02-0001", manufacturer_part_number: "91059-SG000",
    short_description: "Subaru Forester", description: "მარჯვენა სარკის ხუფი", price: "120.50", old_price: null,
    price_available: true, purchasable: true, in_stock: true, stock_qty: 3, is_new: false, is_universal_fitment: false,
    category: { id: 2, name: "სარკეები", slug: "sarkeebi" }, brand: { id: 1, name: "TYG", slug: "tyg" },
    images: [], related_products: [], specs: [{ key: "OEM", value: "91059-SG000", sort_order: 0 }],
    fitments: [fitment()], seo: { title: "სარკის ხუფი", description: "Subaru Forester 2012–2018", noindex: false },
    ...overrides,
  };
  const prepared = vue.ref(usePreloadedProduct ? { fullPath: router.currentRoute.value.fullPath, product } : null);
  const requests = [];
  const globals = {
    ref: (initial) => vue.ref(initial === "specs" && initialTab ? initialTab : initial),
    useRoute: () => router.currentRoute.value, useRuntimeConfig: () => ({ public: { siteUrl: "https://flexdrive.ge" } }),
    useGlobalStore: () => ({ setCurrentMenu() {} }), useSiteSettings: () => ({ settings: vue.ref({ site_name: "FlexDrive" }) }),
    useCartStore: () => ({ items: [], itemCount: 0, totalPrice: 0 }), useEcommerceAnalytics: () => ({ trackAddToCart() {}, trackViewItem() {} }),
    definePageMeta() {}, createError: (data) => Object.assign(new Error(data.statusMessage), data),
    useHead: (input) => headApi.useHead(input, { head }), useSeoMeta: (input) => headApi.useSeoMeta(input, { head }),
  };
  const picture = component("app/components/common/BasePicture.vue", globals, {
    "~/composables/media/useCloudinaryImage": execute(source("app/composables/media/useCloudinaryImage.ts")),
  });
  const mocks = {
    "~/components/common/BasePicture.vue": { default: picture },
    "~/composables/useSocialImage": socialImageRuntime(globals),
    pinia: { storeToRefs: (store) => store }, "swiper/css": {}, "swiper/vue": { Swiper: stub, SwiperSlide: stub },
    "~/components/catalog/ProductCodeCopy.vue": { default: codeCopy },
    "~/components/catalog/ProductFitments.vue": { default: fitmentsComponent },
    "~/components/catalog/ProductCompatibilityBadge.vue": {
      default: component("app/components/catalog/ProductCompatibilityBadge.vue"),
    },
    "~/utils/productRequestDiagnostics": diagnostics, "~/utils/publicPageError": publicErrors, "~/utils/productSchemaImage": schemaImages,
    "~/composables/helpers": helpers, "~/utils/structuredData": structured, "~/utils/routePaths": paths,
    "~/composables/useIndexingPolicy": { useIndexingPolicy: () => ({ robots: vue.ref("noindex, nofollow") }) },
    "~/stores/useBuyNowStore": { useBuyNowStore: () => ({}) }, "~/composables/commerce/errorUtils": {},
    "~/composables/catalog/useCatalogPlaceholderMedia": execute(source("app/composables/catalog/useCatalogPlaceholderMedia.ts")),
    "~/composables/catalog/useProductGalleryPreload": execute(source("app/composables/catalog/useProductGalleryPreload.ts"), {}, { "../media/useCloudinaryImage": execute(source("app/composables/media/useCloudinaryImage.ts")) }),
    "~/composables/catalog/useProductZoomPreload": execute(source("app/composables/catalog/useProductZoomPreload.ts"), {}, { "../media/useCloudinaryImage": execute(source("app/composables/media/useCloudinaryImage.ts")) }),
    "~/composables/catalog/useCatalogApi": {
      usePreparedCatalogProduct: () => prepared,
      useCatalogApi: () => ({ getCatalogProduct: async (slug, context) => {
        requests.push({ slug, context }); return { data: vue.ref(product), error: vue.ref(null) };
      } }),
    },
  };
  const detail = component("app/pages/catalog/[slug].vue", globals, mocks);
  const app = vue.createSSRApp({ render: () => vue.h(detail) });
  app.use(router).component("NuxtLink", RouterLink);
  const html = await renderToString(app);
  const { headTags } = await renderSSRHead(head);
  const productSchema = [...headTags.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
    .map((match) => JSON.parse(match[1])).find((schema) => schema["@type"] === "Product");
  assert.equal(requests.length, usePreloadedProduct ? 0 : 1);
  assert.equal(prepared.value, null);
  return { html, headTags, productSchema, request: requests[0] };
}

test("the product page renders its prepared data without a second product request", async () => {
  const { html, productSchema } = await page({ name: "Prepared product content", available_locales: ["en"] }, undefined, {}, true);
  assert.match(html, /Prepared product content/);
  assert.equal(productSchema.name, "Prepared product content");
});

test("product detail requests VIN context and renders the same assessment without changing its canonical URL", async () => {
  const context = { make: "subaru", model: "forester", year: "2023", variant: "wilderness" };
  const compatibility = { matched: true, match_type: "vehicle_year", variant: { status: "different", labels: ["Sport"] } };
  const selected = await page({ compatibility }, "description", context);
  assert.deepEqual(selected.request, { slug: "mirror-fd-02-0001", context });
  assert.match(selected.html, /განსხვავებული კომპლექტაციაა მითითებული/);
  assert.equal(selected.productSchema.url, "https://flexdrive.ge/catalog/mirror-fd-02-0001");
  const manual = await page({ compatibility }, "description", { make: "subaru", model: "forester", year: "2023" });
  assert.equal(manual.request.context, undefined);
  assert.doesNotMatch(manual.html, /განსხვავებული კომპლექტაციაა მითითებული/);
});

test("default product view opens specifications above delivery and preserves SEO metadata", async () => {
  const { html, headTags, productSchema } = await page();
  assert.doesNotMatch(html, /OEM \/ ნაწილის ნომერი:/);
  assert.match(html, /91059-SG000/);
  assert.equal(html.match(/aria-label="SKU-ის კოპირება"/g)?.length, 1);
  assert.equal(html.match(/aria-label="OEM-ის კოპირება"/g)?.length, 1);
  assert.match(html, /product-fitments-title/);
  assert.match(html, /Subaru Forester/);
  assert.match(headTags, /2012–2018/);
  assert.doesNotMatch(html, /მარჯვენა სარკის ხუფი/);
  assert.match(html, /<span[^>]*>\s*OEM\s*<\/span>/);
  assert.match(html, /<button[^>]*bg-accent-primary[^>]*>\s*მახასიათებლები\s*<\/button>\s*<button[^>]*>\s*აღწერა\s*<\/button>/);
  assert.ok(html.indexOf('id="product-fitments-title"') < html.indexOf('href="/delivery"'));
  assert.match(html, /id="product-fitments-title"[\s\S]+href="\/delivery"[\s\S]+href="\/returns"/);
  const description = await page({}, "description");
  assert.match(description.html, /მარჯვენა სარკის ხუფი/);
  assert.doesNotMatch(description.html, /product-fitments-title/);
  assert.equal(productSchema.mpn, "91059-SG000");
  assert.match(html, /<button[^>]*aria-label="რაოდენობის შემცირება"/);
  assert.match(html, /<button[^>]*aria-label="რაოდენობის გაზრდა"/);
  assert.equal(productSchema.sku, "FD-02-0001");
  assert.equal(productSchema.offers.price, "120.50");
  assert.equal(productSchema.offers.priceCurrency, "GEL");
  assert.equal(productSchema.offers.availability, "https://schema.org/InStock");
  assert.equal(productSchema.url, "https://flexdrive.ge/catalog/mirror-fd-02-0001");
  assert.match(headTags, /name="robots" content="noindex, nofollow"/);
});

test("missing OEM and fitments produce no invented number, compatibility section or metadata", async () => {
  const { html, productSchema } = await page({ manufacturer_part_number: "   ", fitments: [], specs: [] });
  assert.doesNotMatch(html, /aria-label="OEM-ის კოპირება"/);
  assert.doesNotMatch(html, /OEM \/ ნაწილის ნომერი:|მანქანასთან შესაბამისობა/);
  assert.equal("mpn" in productSchema, false);
  assert.equal(productSchema.sku, "FD-02-0001");
});

test("part number stays out of the visible header and retains its safely serialized exact value in JSON-LD", async () => {
  const number = '00-A</script><img src=x onerror="alert(1)"> & ქართული';
  const { html, headTags, productSchema } = await page({ manufacturer_part_number: number, specs: [] });
  assert.doesNotMatch(html, /00-A|OEM \/ ნაწილის ნომერი:/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.equal(productSchema.mpn, number);
  assert.doesNotMatch(headTags, /<img src=x/);
});

test("compact fitments omit duplicate model/year notes but retain engine restrictions", async () => {
  const html = await htmlFitments({ fitments: [
    fitment({ notes: "Forester - 2012-2018" }),
    fitment({ id: 2, notes: "Subaru Forester 12–18", engine: { id: 2, name: "2.0", slug: "2-0" } }),
    fitment({ id: 3, notes: "მხოლოდ facelift ვერსია" }),
    fitment({ id: 4, notes: "Forester 2012/2018" }),
  ] });
  assert.match(html, /<table/);
  assert.doesNotMatch(html, /Forester - 2012-2018|Subaru Forester 12–18/);
  assert.match(html, /ძრავი: 2.0/);
  assert.match(html, /მხოლოდ facelift ვერსია/);
  assert.match(html, /Forester 2012\/2018/);
  assert.equal((html.match(/2012–2018/g) || []).length, 4);
});

test("specifications contain one compact compatibility table instead of repeated vehicle/generation rows", async () => {
  const { html, productSchema } = await page({
    specs: [
      { key: "OEM", value: "91059-SG000", sort_order: 0 },
      { key: "მწარმოებელი", value: "JPN Parts", sort_order: 1 },
      { key: "მანქანა", value: "legacy joined vehicles", sort_order: 2 },
      { key: "თაობა", value: "legacy joined generations", sort_order: 3 },
    ],
    fitments: [fitment(), fitment({ id: 2, model: { id: 2, name: "Crosstrek", slug: "crosstrek" }, year_from: 2018, year_to: 2023 })],
  }, "specs");
  assert.equal((html.match(/id="product-fitments-title"/g) || []).length, 1);
  for (const text of ["JPN Parts", "91059-SG000", "Subaru Forester", "2012–2018", "Subaru Crosstrek", "2018–2023"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /legacy joined vehicles|legacy joined generations|მანქანასთან შესაბამისობა/);
  assert.equal(productSchema.mpn, "91059-SG000");
});

test("legacy vehicle specs remain available when structured fitments are missing", async () => {
  const { html } = await page({ fitments: [], specs: [
    { key: "მანქანა", value: "Legacy vehicle", sort_order: 0 },
    { key: "თაობა", value: "Legacy generation", sort_order: 1 },
  ] }, "specs");
  assert.match(html, /Legacy vehicle/);
  assert.match(html, /Legacy generation/);
  assert.doesNotMatch(html, /product-fitments-title/);
});

test("product SSR registers only the main gallery mobile image as a high priority preload", async () => {
  const images = [
    { id: 1, alt_text: "Photo one", image: { mobile: "/main-mobile.webp", desktop: "/main-desktop.webp" } },
    { id: 2, alt_text: "Photo two", image: { mobile: "/second-mobile.webp", desktop: "/second-desktop.webp" } },
  ];
  const { html, headTags } = await page({ images });
  const links = headTags.match(/<link\b[^>]*rel="preload"[^>]*>/g) || [];
  assert.equal(links.length, 1);
  assert.match(links[0], /href="\/main-mobile\.webp"/);
  assert.match(links[0], /media="\(max-width: 767px\)"/);
  assert.match(links[0], /fetchpriority="high"/);
  assert.match(html, /<source srcset="\/main-mobile\.webp" media="\(max-width: 767px\)">/);
  assert.match(html, /<img[^>]*src="\/main-desktop\.webp"[^>]*loading="eager"[^>]*fetchpriority="high"/);
  assert.match(html, /<img[^>]*src="\/second-desktop\.webp"[^>]*loading="lazy"[^>]*fetchpriority="auto"/);
});

test("real ofetch failures reach the Sentry browser transport with per-request evidence", async () => {
  const sdk = require("@sentry/browser");
  const { createFetch } = require("ofetch");
  const { createError } = await import("h3");
  const sent = [];
  const client = sdk.init({
    ...sentry.storefrontErrorOptions, dsn: "https://test@example.invalid/1",
    defaultIntegrations: false, autoSessionTracking: false,
    transport: () => ({
      send: async ([, items]) => {
        for (const [header, data] of items) if (header.type === "event") sent.push(data);
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  });
  const id = "a1b2c3d4-1234-4abc-8def-123456789abc";
  try {
    client.captureException(new TypeError("Failed to fetch dynamically imported module: https://flexdrive.ge/_nuxt/demo.js?token=PRIVATE"));
    await client.flush(2000);
    const moduleEvent = sent.pop();
    assert.equal(moduleEvent.extra.failed_module_url, "https://flexdrive.ge/_nuxt/demo.js");
    assert.equal(moduleEvent.exception.values.at(-1).value, "Module load failed");
    assert.doesNotMatch(JSON.stringify(moduleEvent), /PRIVATE/);
    for (const [failure, response, reason] of [
      ["http", () => new Response("bad gateway", { status: 502 }), /HTTP 502/],
      ["network", () => { throw new TypeError("Failed to fetch"); }, /Failed to fetch/],
      ["timeout", () => { throw new DOMException("Too slow", "TimeoutError"); }, /Too slow/],
      ["aborted", () => { throw new DOMException("Cancelled", "AbortError"); }, /Cancelled/],
      ["parse", () => { throw new SyntaxError("Unexpected token in JSON"); }, /Unexpected token/],
      ["network", () => { throw new Error("Catalog adapter exploded"); }, /adapter exploded/],
      ["empty", () => new Response(null, { status: 204 }), /empty/],
    ]) {
      const trace = diagnostics.createProductTrace("lamp-fd-01-0001");
      const api = execute(source("app/composables/apiFetch.ts"), {
        $fetch: createFetch({ fetch: response }),
      }, {
        "#app": { useAsyncData: async (_, handler) => {
          try { await handler(); return null; } catch { return new Error("Wrapped error"); }
        } },
        "./secureFetch": { buildSecureFetchOptions: async (_, options) => options },
        "./useTokenRefreshHandler": {}, "./useAuth": {}, "~/utils/authRouting": {}, ohash: { hash: () => "test" },
      });
      const error = await api.apiFetch("/catalog/products/lamp-fd-01-0001/?vin=PRIVATE", { retry: 0 }, trace);
      const wrapped = createError({ statusCode: 503, message: "Temporary", cause: trace.diagnostic(error, id) });
      const before = sent.length;
      sdk.captureException(wrapped);
      await client.flush(2000);
      assert.equal(sent.length, before + 1);
      const event = sent.at(-1);
      assert.equal(event.tags.product_sku, "FD-01-0001");
      assert.equal(event.tags.product_request_id, id);
      assert.equal(event.tags.failure, failure);
      assert.match(event.exception.values.at(-1).value, reason);
      assert.equal(event.extra.product_request.attempts, 1);
      assert.ok(event.extra.product_request.duration_ms >= 0);
      assert.equal(event.breadcrumbs.at(-1).message, "failed");
      assert.doesNotMatch(JSON.stringify(event), /PRIVATE/);
    }
  } finally {
    await client.close();
  }
});

test("unknown original errors, retries and debug IDs survive a wrapped Nuxt exception", () => {
  const trace = diagnostics.createProductTrace("lamp-fd-01-0002");
  trace.hooks.onRequest();
  trace.hooks.onResponse({ response: { status: 504 } });
  trace.hooks.onRequest();
  trace.failed(new Error("Product adapter missing price token=PRIVATE"));
  const error = { cause: trace.diagnostic(new Error("Nuxt wrapper"), undefined) };
  const debug_meta = { images: [{ type: "sourcemap", debug_id: "a1b2c3d4-1234-4abc-8def-123456789abc", code_file: "/_nuxt/test.js" }] };
  const event = sentry.storefrontErrorOptions.beforeSend({
    debug_meta, exception: { values: [{ value: "Generic failure" }] },
  }, { originalException: error });
  assert.deepEqual(event.debug_meta, debug_meta);
  assert.match(event.exception.values[0].value, /Product adapter missing price/);
  assert.equal(event.extra.product_request.attempts, 2);
  assert.equal(event.breadcrumbs[2].data.status, 504);
  assert.equal(event.extra.product_request.response_status, undefined);
  assert.doesNotMatch(JSON.stringify(event), /PRIVATE/);
});

test("catalog diagnostics retain validation keys before Nuxt wraps errors and omit values", () => {
  const trace = diagnostics.createProductTrace(undefined, { q: "PRIVATE", make: "PRIVATE", PRIVATE: "x" });
  trace.hooks.onRequest();
  trace.hooks.onResponse({ response: { status: 400, _data: { make: "PRIVATE", PRIVATE: "x" } } });
  trace.failed({ response: { status: 400 } });
  assert.equal(trace.rejectedField(), "make");
  const error = { cause: trace.diagnostic({}, undefined, "product_list") };
  const event = sentry.storefrontErrorOptions.beforeSend({
    exception: { values: [{ value: "Generic failure" }] },
  }, { originalException: error });
  assert.deepEqual(event.extra.product_request.parameters, ["q", "make"]);
  assert.deepEqual(event.extra.product_request.response_fields, ["make"]);
  assert.doesNotMatch(JSON.stringify(event), /PRIVATE/);
});

test("Sentry identifies category API failures without losing the gateway status", () => {
  const trace = diagnostics.createProductTrace("lights");
  trace.hooks.onRequest();
  trace.hooks.onResponse({ response: { status: 504 } });
  trace.failed({ response: { status: 504 } });
  const originalException = { cause: trace.diagnostic(new Error("wrapper"), undefined, "catalog_category") };
  const event = sentry.storefrontErrorOptions.beforeSend({ exception: { values: [{ value: "error" }] } }, { originalException });
  assert.equal(event.tags.operation, "catalog_category");
  assert.equal(event.extra.product_request.category, "lights");
  assert.equal(event.tags.http_status, "504");
});
