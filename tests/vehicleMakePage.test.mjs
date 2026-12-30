import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
const require = createRequire(import.meta.url);
const vue = require("vue"), ts = require("typescript");
const { parse, compileScript } = require("@vue/compiler-sfc");
const { renderToString } = require("@vue/server-renderer");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const execute = (source, globals = {}, mocks = {}) => {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  return new Function("require", "exports", ...Object.keys(globals), `${outputText}\nreturn exports;`)(
    (name) => name === "./categorySeoCopy.json"
      ? { __esModule: true, default: require("../app/utils/categorySeoCopy.json") }
      : mocks[name] ?? catalogLocaleModules[name] ?? require(name), {}, ...Object.values(globals));
};
const utils = execute(read("app/utils/vehiclePages.ts"));
const structured = execute(read("app/utils/structuredData.ts"));
const heads = [];
function component(path, mocks = {}) {
  const { descriptor } = parse(read(path));
  return execute(compileScript(descriptor, { id: path, inlineTemplate: true }).content, {
    ...vue, useRuntimeConfig: () => ({ public: { siteUrl: "https://example.test" } }),
    useHead: (value) => heads.push(value),
  }, {
    "~/utils/vehiclePages": utils,
    "~/composables/helpers": { sanitizeText: (v) => v?.trim() || "" },
    "~/utils/contentSanitizer": { sanitizeSvg: (v) => v },
    "~/utils/structuredData": structured,
    ...mocks,
  }).default;
}
const breadcrumbs = component("app/components/common/AppBreadcrumbs.vue");
const modelCard = component("app/components/SmartComponents/VehicleMakeInner/parts/VehicleModelCard.vue");
const page = component("app/components/SmartComponents/VehicleMakeInner/VehicleMakeInner.vue", {
  "~/components/common/AppBreadcrumbs.vue": { default: breadcrumbs },
  "./parts/VehicleModelCard.vue": { default: modelCard },
});
const brandCard = component("app/components/SmartComponents/VehicleBrandSwiper/parts/VehicleBrandCard.vue");
const model = { id: 22, name: "Forester", slug: "forester", years: [2025, 2023, 2021], product_count: 7, image_url: null, url: "/subaru-forester" };
const make = { id: 1, name: "Subaru", slug: "subaru" };
const href = (to) => typeof to === "string" ? to : `${to.path}?${new URLSearchParams(to.query)}`;
async function render(c, props) {
  const app = vue.createSSRApp(c, props);
  app.component("NuxtLink", { props: ["to"], setup: (p, { slots }) => () => vue.h("a", { href: href(p.to) }, slots.default?.()) });
  return renderToString(app);
}

test("only published matching landing URLs replace existing catalog brand links", () => {
  assert.equal(utils.vehicleBrandDestination("subaru", { url: "/vehicles/143-subaru", make_slug: "subaru" }), "/vehicles/143-subaru");
  for (const page of [null, { url: "/vehicles/143-subaru", make_slug: "toyota" }, { url: "https://other.test", make_slug: "subaru" }, { url: "javascript:alert(1)", make_slug: "subaru" }]) {
    assert.deepEqual(utils.vehicleBrandDestination("subaru", page), { path: "/catalog", query: { make: "subaru" } });
  }
});

test("compact model card SSR has one crawlable model URL and no year controls", async () => {
  const html = await render(modelCard, { model, make });
  assert.doesNotMatch(html, /<img\b|<select\b|<button\b|year_from|year_to/);
  assert.match(html, /class="vehicle-model-photo/);
  assert.match(html, /ყველა წელი/);
  assert.match(html, /Subaru Forester/);
  assert.match(html, /href="\/subaru-forester"/);
  assert.equal((html.match(/<a\b/g) || []).length, 1);
});

test("models without a published SEO page retain a safe all-years catalog fallback", async () => {
  for (const url of [null, "https://other.test", "//other.test", "javascript:alert(1)"]) {
    const html = await render(modelCard, { model: { ...model, url }, make });
    assert.match(html, /href="\/catalog\?make=subaru&amp;model=forester"/);
  }
});

test("uploaded model image has a stable slot and descriptive alt text", async () => {
  const html = await render(modelCard, { model: { ...model, image_url: "/media/model.webp" }, make });
  assert.match(html, /src="\/media\/model.webp"/);
  assert.match(html, /alt="Subaru Forester"/);
  assert.match(html, /width="960" height="640" loading="lazy"/);
});

test("actual page SSR includes models and matching visible/schema breadcrumbs", async () => {
  heads.length = 0;
  const vehicle = { make, url: "/vehicles/143-subaru", models: [model], product_count: 7, breadcrumbs: [
    { name: "მთავარი", url: "/" }, { name: "კატალოგი", url: "/catalog" }, { name: "Subaru", url: "/vehicles/143-subaru" },
  ] };
  const html = await render(page, { data: { vehicle } });
  assert.match(html, /Subaru — ავტონაწილები/);
  assert.match(html, /Forester/);
  assert.match(html, /href="\/catalog"/);
  const schema = JSON.parse(heads[0]().script[0].textContent);
  assert.deepEqual(schema.itemListElement.map((item) => item.name), vehicle.breadcrumbs.map((item) => item.name));
  assert.equal(schema.itemListElement.at(-1).item, "https://example.test/vehicles/143-subaru");
});

test("existing brand card renders landing for Subaru and unchanged catalog fallback for other makes", async () => {
  const brand = { id: 1, title: "Subaru", slug: "subaru", iconSvg: "", description: "Parts", position: 1 };
  const landing = await render(brandCard, { brand: { ...brand, vehiclePage: { url: "/vehicles/143-subaru", make_slug: "subaru" } } });
  assert.match(landing, /href="\/vehicles\/143-subaru"/);
  const fallback = await render(brandCard, { brand: { ...brand, slug: "toyota", title: "Toyota" } });
  assert.match(fallback, /href="\/catalog\?make=toyota"/);
});

test("model collection SEO keeps its own canonical and noindexes filtered variants", () => {
  const policy = execute(read("app/utils/cmsCollectionSeo.ts"), {}, {
    "~/utils/routePaths": { getCatalogCategorySlugFromPath: () => null },
    "~/utils/seoIndexing": { sourceSeoPath: (p) => p, normalizeSeoPath: (p) => p.replace(/\/+$/, "") },
  }).resolveCmsCollectionSeoPolicy;
  assert.deepEqual(policy("/subaru-forester", {}, true), { canonicalPath: "/subaru-forester", robots: "index, follow" });
  assert.deepEqual(policy("/subaru-forester", { page: "2" }, true), { canonicalPath: "/subaru-forester?page=2", robots: "index, follow" });
  for (const query of [{ year: "2008" }, { q: "mirror" }, { category: "lights", page: "2" }]) {
    assert.deepEqual(policy("/subaru-forester", query, true), { canonicalPath: "/subaru-forester", robots: "noindex, follow" });
  }
  assert.equal(policy("/about", {}, false), null);
});
