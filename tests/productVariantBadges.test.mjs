import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import * as homeCopy from "./helpers/homeCopy.mjs";

const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse, compileScript } = require("@vue/compiler-sfc");
const { createRouter, createMemoryHistory, RouterLink } = require("vue-router");
const { renderToString } = require("vue/server-renderer");
const stub = vue.defineComponent({ render: () => null });

function component(path, mocks = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { descriptor } = parse(source, { filename: path });
  const compiled = compileScript(descriptor, { id: path, inlineTemplate: true });
  const { outputText } = ts.transpileModule(compiled.content, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  return new Function("require", "exports", "computed", outputText)(
    (name) => name === "~/utils/homeCopy" ? homeCopy : mocks[name] ?? catalogLocaleModules[name] ?? (name.endsWith(".vue") ? { default: stub } : require(name)), exports, vue.computed,
  ) ?? exports.default;
}

const badge = component("../app/components/catalog/ProductCompatibilityBadge.vue");
const card = component("../app/components/SmartComponents/ProductCatalog/parts/ProductCard.vue", {
  "~/components/common/BasePicture.vue": {
    default: vue.defineComponent({
      props: ["data", "lazy", "fetchpriority"],
      setup: (props) => () => vue.h("img", {
        src: props.data.desktop, loading: props.lazy ? "lazy" : "eager", fetchpriority: props.fetchpriority,
      }),
    }),
  },
  "~/components/catalog/ProductCompatibilityBadge.vue": { default: badge },
  "~/composables/catalog/useCatalogPlaceholderMedia": { useCatalogPlaceholderMedia: () => ({ cardPlaceholderImage: {} }) },
});
const context = { make: "subaru", model: "forester", year: "2023", variant: "wilderness" };
const product = { id: 1, slug: "bumper", name: "ბამპერი", price: 100 };

async function renderCard(compatibility, vinContext, item = product) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: stub }],
  });
  const app = vue.createSSRApp({ render: () => vue.h(card, { product: { ...item, compatibility }, vinContext }) });
  app.use(router).component("NuxtLink", RouterLink);
  await router.push("/catalog");
  return renderToString(app);
}

test("catalog card renders the backend assessment in green, blue, or orange", async () => {
  const cases = [
    ["mentioned", "text-success", "მოდელი, წელი და კომპლექტაციის აღნიშვნა ემთხვევა"],
    ["unverified", "dark:text-blue-300", "მოდელი და წელი ემთხვევა"],
    ["different", "dark:text-orange-300", "განსხვავებული კომპლექტაციაა მითითებული"],
  ];
  for (const [status, color, label] of cases) {
    const html = await renderCard({ matched: true, match_type: "vehicle_year", variant: { status } }, context);
    assert.ok(html.includes(label), status);
    assert.ok(html.includes(color), color);
    assert.match(html, /href="\/catalog\/bumper\?make=subaru&amp;model=forester&amp;year=2023&amp;variant=wilderness"/);
    assert.doesNotMatch(html, /100%-ით თავსებადია|ზუსტად ერგება/);
  }
});

test("manual searches and universal products have no personalized vehicle badge", async () => {
  const manual = await renderCard({ matched: true, match_type: "vehicle_year", variant: { status: "unverified" } });
  assert.match(manual, /href="\/catalog\/bumper"/);
  assert.doesNotMatch(manual, /მოდელი და წელი ემთხვევა/);
  const universal = await renderCard({ matched: true, match_type: "universal" }, context);
  assert.doesNotMatch(universal, /მოდელი და წელი ემთხვევა|კომპლექტაციაა მითითებული/);
});

test("catalog cards render API vehicle data separately and still accept older list responses", async () => {
  const mirror = {
    ...product, slug: "mirror", name: "მარცხენა სარკე", brand: "TYC",
    subtitle: "მარცხენა სარკე - Subaru Crosstrek - 2018-2023",
    card: { description: "მარცხენა სარკე", fitment: "Subaru Crosstrek · 2018", additional_models: 1 },
  };
  const html = await renderCard(null, undefined, mirror);
  assert.match(html, /მარცხენა სარკე<\/a><\/h3>.*product-card-subtitle[^>]*>მარცხენა სარკე<\/p>.*Subaru Crosstrek · 2018.*\+ კიდევ 1 მოდელი.*ბრენდი: TYC/);
  assert.match(html, /href="\/catalog\/mirror"[^>]*>\s*\+ კიდევ 1 მოდელი/);
  assert.doesNotMatch(html, /2018-2023/);

  const legacy = await renderCard(null, undefined, { ...mirror, card: undefined });
  assert.match(legacy, /product-card-subtitle[^>]*>მარცხენა სარკე - Subaru Crosstrek - 2018-2023/);
  assert.doesNotMatch(legacy, /Subaru Crosstrek · 2018/);
});

test("the first catalog image gets priority after changing the product order", async () => {
  const grid = component("../app/components/SmartComponents/ProductCatalog/parts/ProductGrid.vue", {
    "./ProductCard.vue": { default: card },
  });
  const items = [
    { ...product, image: { desktop: "/first.webp" } },
    { ...product, id: 2, slug: "mirror", image: { desktop: "/second.webp" } },
  ];
  for (const products of [items, [...items].reverse()]) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/:pathMatch(.*)*", component: stub }],
    });
    await router.push("/catalog");
    const app = vue.createSSRApp({ render: () => vue.h(grid, { products }) });
    app.use(router).component("NuxtLink", RouterLink);
    const html = await renderToString(app);
    const [first, second] = html.match(/<img\b[^>]*>/g);
    assert.ok(first.includes(products[0].image.desktop));
    assert.match(first, /loading="eager" fetchpriority="high"/);
    assert.ok(second.includes(products[1].image.desktop));
    assert.match(second, /loading="lazy" fetchpriority="auto"/);
  }
  assert.match(await renderCard(null, undefined, items[0]), /loading="lazy" fetchpriority="auto"/);
});
