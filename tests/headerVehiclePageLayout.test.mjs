import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse } = require("@vue/compiler-sfc");

function layout(path) {
  const route = vue.reactive({ path });
  const source = readFileSync(new URL("../app/components/LAYOUTS/Header.vue", import.meta.url), "utf8");
  const { descriptor } = parse(source);
  // Execute the actual route policy before unrelated account/cart/menu setup.
  const prefix = descriptor.scriptSetup.content.split("const menuStore =")[0];
  const output = ts.transpileModule(prefix, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const policy = new Function("computed", "useRoute", "exports", `${output}\nreturn { isSearchOnlyHeader, collapseMobileSearch };`)(vue.computed, () => route, {});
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
    ["/", false, false], ["/catalog", true, false], ["/catalog/category/lights", true, false],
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
