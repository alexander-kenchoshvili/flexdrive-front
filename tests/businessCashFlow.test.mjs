import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse, compileScript } = require("@vue/compiler-sfc");
const read = (path) => readFileSync(new URL("../app/" + path, import.meta.url), "utf8");
const evaluate = (source, mocks = {}, globals = {}) => {
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", ...Object.keys(globals), code)(
    (name) => mocks[name] ?? require(name), exports, ...Object.values(globals),
  );
  return exports;
};
const dates = evaluate(read("utils/businessReport.ts"));
const component = (name) => compileScript(parse(read("components/business/" + name + ".vue")).descriptor,
  { id: name, inlineTemplate: true }).content;
const cashSource = component("BusinessCashFlow");
const reportSource = component("BusinessReport");
const renderer = vue.createRenderer({
  createElement: (type) => ({ type, props: {}, children: [], addEventListener() {} }), createText: (text) => ({ text }), createComment: () => ({}),
  setText: (node, text) => { node.text = text; }, setElementText: (node, text) => { node.text = text; node.children = []; },
  patchProp: (node, key, _old, value) => { node.props[key] = value; },
  insert(node, parent, anchor) {
    node.parent = parent;
    parent.children.splice(anchor ? parent.children.indexOf(anchor) : parent.children.length, 0, node);
  },
  remove(node) { if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1); },
  parentNode: (node) => node.parent, nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1],
});
const text = (node) => [node.text || "", ...(node.children || []).map(text)].join(" ");
const find = (node, predicate) => predicate(node) ? node : (node.children || []).map((child) => find(child, predicate)).find(Boolean);
const mount = (t, section = "finance") => {
  const root = { children: [] }, calls = [], shop = [], route = vue.reactive({ path: "/business/" + section, query: {} });
  const resource = (requests) => ({
    report: vue.shallowRef(null), loading: vue.ref(false), errorMessage: vue.ref(""),
    load(query) { requests.push({ ...query }); },
  });
  const bank = resource(calls), store = resource(shop);
  const globals = {
    ref: vue.ref, computed: vue.computed, watch: vue.watch, onMounted: vue.onMounted,
    useRoute: () => route, useBusinessReport: () => store,
    navigateTo: ({ query }) => { route.query = query; },
  };
  const cash = evaluate(cashSource, {
    "~/utils/businessReport": dates,
    "~/composables/useBusinessResource": { useBusinessResource(path) {
      assert.equal(path, "/business/cash-flow/");
      return bank;
    } },
  }, globals);
  const page = evaluate(reportSource, {
    "./BusinessCashFlow.vue": cash, "./BusinessCourierFinance.vue": { default: {} },
    "~/utils/businessReport": dates, "~/utils/businessInsights": {},
    "~/utils/businessRouting": { BUSINESS_SECTIONS: [{ key: section, label: section, title: section }] },
  }, globals).default;
  const app = renderer.createApp(page, { section });
  for (const name of ["NuxtLink", "BaseButton", "BusinessOverview", "LazyBusinessChart"]) {
    app.component(name, { setup: () => () => vue.h("span") });
  }
  app.mount(root);
  t.after(() => app.unmount());
  const button = (label) => find(root, (node) => node.type === "button" && (node.props["aria-label"] === label || text(node).includes(label)));
  return { root, calls, shop, bank, button };
};
const ready = {
  status: "ready", currency: "GEL", currencies: ["GEL", "USD"], fetched_at: "2025-10-10T12:00:00Z",
  opening: "100.00", closing: "240.00",
  incoming: { total: "150.00", groups: [{ label: "პირდაპირი ჩარიცხვები", total: "150.00",
    rows: [{ date: "2025-10-10", label: "საბანკო ჩარიცხვა", amount: "150.00" }] }] },
  outgoing: { total: "10.00", groups: [{ label: "საბანკო მომსახურება", total: "10.00",
    rows: [{ date: "2025-10-10", label: "ბარათის მომსახურება", amount: "10.00" }] }] },
};

test("finance defaults to cash totals and mounts transaction rows only on expansion", async (t) => {
  const { root, bank, button } = mount(t);
  bank.report.value = ready;
  await vue.nextTick();
  const toggle = button("მაღაზიის გაყიდვები");
  assert.equal(toggle.props["aria-expanded"], false);
  for (const label of ["საწყისი ნაშთი", "საბოლოო ნაშთი", "პირდაპირი ჩარიცხვები", "საბანკო მომსახურება", "240", "+150", "−10"]) {
    assert.ok(text(root).includes(label), label);
  }
  const fees = find(root, (node) => node.type === "details" && text(node).includes("საბანკო მომსახურება"));
  assert.doesNotMatch(text(root), /ბარათის მომსახურება/);
  fees.props.onToggle({ currentTarget: { open: true } });
  await vue.nextTick();
  assert.match(text(root), /10\.10\.2025.*ბარათის მომსახურება/);
  assert.doesNotMatch(text(root), /საბანკო ჩარიცხვა/);
  toggle.props.onClick();
  await vue.nextTick();
  assert.equal(toggle.props["aria-expanded"], true);
});

test("one period and refresh drive both reports while currency only affects cash", async (t) => {
  const { calls, bank, shop, button } = mount(t);
  assert.deepEqual(calls, [{ ...dates.businessPreset("month"), currency: "GEL" }]);
  bank.report.value = ready;
  await vue.nextTick();
  button("წინა თვე").props.onClick();
  await vue.nextTick();
  assert.deepEqual(calls[1], { ...dates.businessPreset("previous"), currency: "GEL" });
  assert.deepEqual(shop[1], dates.businessPreset("previous"));
  button("არჩეული პერიოდის განახლება").props.onClick();
  await vue.nextTick();
  assert.deepEqual(calls[2], calls[1]);
  button("USD").props.onClick();
  await vue.nextTick();
  assert.deepEqual(calls[3], { ...shop[2], currency: "USD" });
  assert.equal(shop.length, 3);
});

test("a missing statement never reports zero or hides the original shop report", async (t) => {
  const { root, bank, button } = mount(t);
  for (const status of ["disconnected", "restricted", "unavailable", "busy"]) {
    bank.report.value = { status };
    await vue.nextTick();
    assert.equal(button("მაღაზიის გაყიდვები").props["aria-expanded"], true);
    assert.doesNotMatch(text(root), /საწყისი ნაშთი|საბოლოო ნაშთი|₾/);
  }
});

test("other business reports never request bank data", (t) => {
  const { calls, root } = mount(t, "sales");
  assert.deepEqual(calls, []);
  assert.doesNotMatch(text(root), /bank-flow-title|მაღაზიის გაყიდვები/);
});
