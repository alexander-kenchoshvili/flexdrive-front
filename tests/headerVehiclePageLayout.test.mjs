import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { headerCopy } from "./helpers/headerCopy.mjs";
const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse, compileTemplate } = require("@vue/compiler-sfc");
const { renderToString } = require("vue/server-renderer");
const clientOnly = vue.defineComponent({ setup: (_, { slots }) => () => slots.fallback?.() });

function layout(path) {
  const route = vue.reactive({ path });
  const source = readFileSync(new URL("../app/components/LAYOUTS/Header.vue", import.meta.url), "utf8");
  const { descriptor } = parse(source);
  // Execute the actual route policy before unrelated account/cart/menu setup.
  const prefix = descriptor.scriptSetup.content.split("const menuStore =")[0];
  const output = ts.transpileModule(prefix, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const locale = (path) => ({ "/en": "en", "/ru": "ru" })[path];
  const mocks = {
    "#components": { ClientOnly: clientOnly },
    "~/utils/headerCopy": { headerCopy },
    "~/utils/russianHeroPreview": { heroPreviewLocale: locale, isHeroPreview: (path) => Boolean(locale(path)) },
  };
  const policy = new Function("computed", "useRoute", "require", "exports",
    `${output}\nreturn { isSearchOnlyHeader, collapseMobileSearch, searchContent };`)(
    vue.computed, () => route, (name) => mocks[name] ?? catalogLocaleModules[name] ?? require(name), {},
  );
  return { route, ...policy };
}

test("all existing make pages show search without the duplicated vehicle filter strip", () => {
  const makes = ["subaru", "volkswagen", "audi", "honda", "toyota", "ford", "lexus", "mitsubishi", "mazda", "bmw", "mercedes", "tesla"];
  for (const [index, make] of makes.entries()) {
    const c = layout(`/vehicles/${143 + index}-${make}`);
    assert.equal(c.isSearchOnlyHeader.value, true, make);
    assert.equal(c.collapseMobileSearch.value, false, make);
  }
});

test("home, catalog, product and unrelated pages retain their existing header behavior", () => {
  for (const [path, searchOnly, collapsed] of [
    ["/", false, false], ["/en", false, false], ["/ru", false, false], ["/catalog", true, false], ["/catalog/category/lights", true, false],
    ["/catalog/123-mirror", false, true], ["/blogs", false, true],
    ["/subaru-forester", false, true], ["/vehicles", false, true], ["/vehicles/0-toyota", false, true],
  ]) {
    const c = layout(path);
    assert.equal(c.isSearchOnlyHeader.value, searchOnly, path);
    assert.equal(c.collapseMobileSearch.value, collapsed, path);
  }
});

test("Back and forward route changes immediately restore the matching header layout", () => {
  const c = layout("/");
  for (const [path, expected] of [["/vehicles/147-toyota", true], ["/", false], ["/catalog", true], ["/blogs", false]]) {
    c.route.path = path;
    assert.equal(c.isSearchOnlyHeader.value, expected, path);
  }
});

test("the homepage, catalog and categories render header search on the server without replacing it on navigation", async () => {
  const home = layout("/");
  const catalog = layout("/catalog");
  const category = layout("/catalog/category/tsina-farebi");
  const other = layout("/catalog/product-example");
  const slots = {
    default: () => vue.h("form", { role: "search" }, [vue.h("input", { name: "q" })]),
    fallback: () => vue.h("div", { "aria-hidden": "true" }),
  };
  const render = (wrapper) => renderToString(vue.createSSRApp({ render: () => vue.h(wrapper, null, slots) }));
  assert.match(await render(home.searchContent), /<form role="search"><input name="q"><\/form>/);
  for (const page of [catalog, category]) {
    assert.match(await render(page.searchContent), /<form role="search">/);
  }
  assert.doesNotMatch(await render(other.searchContent), /<form/);
  const instance = home.searchContent;
  home.route.path = "/catalog";
  assert.equal(home.searchContent, instance);

  const path = new URL("../app/components/LAYOUTS/Header.vue", import.meta.url);
  const { descriptor } = parse(readFileSync(path, "utf8"));
  const result = compileTemplate({ source: descriptor.template.content, filename: "Header.vue", id: "header-ssr" });
  assert.deepEqual(result.errors, []);
  assert.match(result.code, /resolveDynamicComponent\(_ctx\.searchContent\)/);
});
