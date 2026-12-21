import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";

const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse } = require("@vue/compiler-sfc");
const { createMemoryHistory, createRouter, isNavigationFailure, NavigationFailureType } = require("vue-router");
const { uiLocaleFromPath } = catalogLocaleModules["~/utils/uiLocale"];
const app = new URL("../app/", import.meta.url);
const read = (path) => readFileSync(new URL(path, app), "utf8");
const { descriptor } = parse(read("components/LAYOUTS/HomeLanguageSwitcher.vue"));
const { outputText } = ts.transpileModule(descriptor.scriptSetup.content.replaceAll("import.meta.dev", "false"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const page = { render: () => null };
const aliasedRoutes = readdirSync(new URL("pages/", app), { recursive: true })
  .filter((file) => file.endsWith(".vue"))
  .flatMap((file) => {
    const source = read(`pages/${file.replaceAll("\\", "/")}`);
    const match = /alias:\s*(\["\/en\/[^\n]+?\])/.exec(source);
    if (!match) return [];
    const alias = JSON.parse(match[1]);
    const path = alias[0].slice(3);
    assert.deepEqual(alias, [`/en${path}`, `/ru${path}`]);
    return [{ path, alias, component: page }];
  });

function setup(availability = null) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [...aliasedRoutes, { path: "/:slug(.*)*", component: page }],
  });
  const route = {
    get path() { return router.currentRoute.value.path; },
    get query() { return router.currentRoute.value.query; },
    get hash() { return router.currentRoute.value.hash; },
  };
  const globals = {
    ...vue,
    useRoute: () => route,
    useState: () => vue.ref(availability),
    useRuntimeConfig: () => ({ public: { storefrontLocales: "en,ru" } }),
    useGlobalStore: () => ({ components: {} }),
    defineProps: () => ({ get locale() { return uiLocaleFromPath(route.path); } }),
  };
  const controls = new Function("require", "exports", ...Object.keys(globals),
    `${outputText}\nreturn { available, languages, languageTarget };`)(
    (name) => catalogLocaleModules[name] ?? require(name), {}, ...Object.values(globals),
  );
  const target = (locale) => controls.languageTarget(controls.languages.find(({ code }) => code === locale));
  return { router, target, available: controls.available };
}

test("all localized page aliases switch in both directions with the same query and anchor", async () => {
  assert(aliasedRoutes.some(({ path }) => path === "/catalog/:slug"));
  assert(aliasedRoutes.some(({ path }) => path === "/checkout"));
  assert(aliasedRoutes.some(({ path }) => path === "/buy-now/checkout"));

  for (const { path } of aliasedRoutes) {
    const source = path.replace(/:\w+/g, "sample");
    const query = { return_to: "/catalog", demo: ["one", "two"] };
    const hash = "#details";
    const { router, target, available } = setup({ path: source, locales: ["en", "ru"] });
    await router.push({ path: source, query, hash });
    assert.equal(target("ka").force, false, source);
    assert(isNavigationFailure(
      await router.push({ path: `/en${source}`, query, hash }), NavigationFailureType.duplicated,
    ), source);

    for (const locale of ["en", "ru", "ka"]) {
      assert(available.value.some(({ code }) => code === locale), source);
      assert.equal(await router.push(target(locale)), undefined, source);
      assert.equal(router.currentRoute.value.path, locale === "ka" ? source : `/${locale}${source}`);
      assert.deepEqual(router.currentRoute.value.query, query);
      assert.equal(router.currentRoute.value.hash, hash);
      assert.equal(target(locale).force, false);
    }
  }
});

test("a product keeps its language choices during its own locale change only", async () => {
  const { router, available, target } = setup({ path: "/catalog/first", locales: ["en"] });
  await router.push("/catalog/first");
  const codes = () => available.value.map(({ code }) => code);
  assert.deepEqual(codes(), ["ka", "en"]);
  await router.push(target("en"));
  assert.deepEqual(codes(), ["ka", "en"]);
  await router.push("/catalog/another");
  assert.deepEqual(codes(), ["ka"]);
});

test("catalog and blog language switches retain the expected filter state", async () => {
  const { router, target } = setup();
  await router.push("/catalog?make=subaru&page=2");
  await router.push(target("en"));
  assert.equal(router.currentRoute.value.fullPath, "/en/catalog?make=subaru&page=2");
  await router.push("/blogs?page=2#articles");
  await router.push(target("ru"));
  assert.equal(router.currentRoute.value.fullPath, "/ru/blogs#articles");
});

test("cart checkout and Buy Now checkout each retain one page identity across locales", () => {
  const readKey = (file) => /definePageMeta\(\{\s*key: "([^"]+)"/.exec(read(file))?.[1];
  const cartKey = readKey("pages/checkout/index.vue");
  const buyNowKey = readKey("pages/buy-now/checkout.vue");
  assert(cartKey);
  assert(buyNowKey);
  assert.notEqual(cartKey, buyNowKey);
});

