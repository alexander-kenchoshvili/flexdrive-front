import { catalogLocaleModules } from "./helpers/catalogLocale.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const vue = require("vue");
const ts = require("typescript");
const { parse } = require("@vue/compiler-sfc");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const run = (source, globals = {}, mocks = {}, client = true, extra = "return exports;") => {
  const output = ts.transpileModule(source.replaceAll("import.meta.client", String(client)), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function("require", "exports", ...Object.keys(globals), `${output}\n${extra}`)(
    (name) => mocks[name] ?? catalogLocaleModules[name] ?? require(name), {}, ...Object.values(globals),
  );
};
const entry = (name) => ({ conf: { componentName: name, unicId: name }, data: {} });

function runtime(t, { client = true, hydrating = false } = {}) {
  const scroll = run(read("app/utils/pageScrollCoordinator.ts"), {}, {}, client);
  const options = run(read("app/router.options.ts"), {}, { "~/utils/pageScrollCoordinator": scroll }, client).default;
  const state = { components: vue.ref({ make: entry("VehicleMakeInner") }), isComponentsLoad: vue.ref(true) };
  const router = { currentRoute: vue.ref({ fullPath: "/vehicles/147-toyota" }) };
  const nuxt = { isHydrating: hydrating };
  const frames = new Map(), observers = [], stops = [], unmounts = [];
  let frameId = 0;
  const globals = {
    useGlobalStore: () => state, useRouter: () => router, useNuxtApp: () => nuxt,
    useRoute: () => router.currentRoute.value,
    useLoadingIndicator: () => ({ start() {}, finish() {} }),
    requestAnimationFrame: (callback) => { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame: (id) => frames.delete(id),
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; observers.push(this); }
      observe() {} disconnect() {}
    },
  };
  const { descriptor } = parse(read("app/components/ComponentsLoader.vue"));
  const controls = run(descriptor.scriptSetup.content, globals, {
    pinia: { storeToRefs: (s) => s },
    "~/utils/pageScrollCoordinator": scroll,
    "~/utils/russianHeroPreview": { heroPreviewLocale: () => undefined },
    vue: { ...vue, defineAsyncComponent: () => ({}),
      watch: (...args) => { const stop = vue.watch(...args); stops.push(stop); return stop; },
      onBeforeUnmount: (callback) => unmounts.push(callback),
    },
  }, client, "return { contentVisible, renderVersion, contentRef, loaderRef, handleComponentMounted, releaseHeightWhenContentIsReady };");
  t.after(() => { unmounts.forEach((f) => f()); stops.forEach((f) => f()); });
  const tick = async () => { for (let i = 0; i < 8; i++) await vue.nextTick(); };
  const paint = async () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach((f) => f()); await tick(); };
  const home = async () => {
    nuxt.isHydrating = false;
    state.isComponentsLoad.value = false;
    await tick();
    scroll.markPagePending("/");
    router.currentRoute.value = { fullPath: "/" };
    state.components.value = { hero: entry("HeroSection"), brands: entry("VehicleBrandSwiper") };
    state.isComponentsLoad.value = true;
    await tick();
    controls.loaderRef.value = { offsetHeight: 700 };
    controls.contentRef.value = { offsetHeight: 0 };
  };
  return { ...controls, state, router, options, frames, observers, tick, paint, home,
    unmount: () => unmounts.forEach((f) => f()) };
}

test("Back restores saved brand-section position before the replacement homepage is revealed", async (t) => {
  const c = runtime(t, { hydrating: true });
  assert.equal(c.contentVisible.value, true);
  await c.home();
  const applied = [];
  const saved = { left: 0, top: 2400 };
  const restoration = c.options.scrollBehavior({ fullPath: "/", path: "/", hash: "" },
    { fullPath: "/vehicles/147-toyota", path: "/vehicles/147-toyota" }, saved)
    .then((position) => applied.push(position));
  assert.equal(c.contentVisible.value, false);
  c.handleComponentMounted("HeroSection", c.renderVersion.value);
  await c.tick();
  assert.deepEqual(applied, []);
  c.handleComponentMounted("VehicleBrandSwiper", c.renderVersion.value);
  await c.tick();
  assert.deepEqual(applied, []); // Mounted sections still need actual layout height.
  c.contentRef.value.offsetHeight = 3600;
  c.observers.at(-1).callback();
  await restoration;
  assert.deepEqual(applied, [saved]);
  assert.equal(c.contentVisible.value, false);
  await c.paint();
  assert.equal(c.contentVisible.value, true);
});

test("initial server render and initial hydration remain visible", (t) => {
  assert.equal(runtime(t, { client: false }).contentVisible.value, true);
  assert.equal(runtime(t, { hydrating: true }).contentVisible.value, true);
  assert.equal(runtime(t).contentVisible.value, false);
});

test("navigation away and disposal cancel a pending reveal", async (t) => {
  for (const dispose of [false, true]) {
    const c = runtime(t);
    c.contentRef.value = { offsetHeight: 800 };
    c.handleComponentMounted("VehicleMakeInner", c.renderVersion.value);
    await c.tick();
    assert.equal(c.frames.size, 1);
    if (dispose) c.unmount();
    else { c.state.isComponentsLoad.value = false; await c.tick(); }
    await c.paint();
    assert.equal(c.contentVisible.value, false);
    assert.equal(c.frames.size, 0);
  }
});

test("existing catalog query navigation still preserves position and new pages use ready-aware top", async (t) => {
  const c = runtime(t);
  assert.equal(c.options.scrollBehavior({ path: "/catalog" }, { path: "/catalog" }, null), false);
  assert.equal(c.options.scrollBehavior({ path: "/catalog/category/lights" }, { path: "/catalog" }, null), false);
  c.contentRef.value = { offsetHeight: 800 };
  const target = { fullPath: "/vehicles/147-toyota", path: "/vehicles/147-toyota", hash: "" };
  const position = c.options.scrollBehavior(target, { path: "/" }, null);
  c.handleComponentMounted("VehicleMakeInner", c.renderVersion.value);
  assert.deepEqual(await position, { left: 0, top: 0, behavior: "auto" });
  assert.equal(c.contentVisible.value, false);
  await c.paint();
  assert.equal(c.contentVisible.value, true);
});


test("content mounted before route commit waits for the committed route scroll too", async (t) => {
  const c = runtime(t);
  c.contentRef.value = { offsetHeight: 3600 };
  c.handleComponentMounted("VehicleMakeInner", c.renderVersion.value);
  await c.tick();
  c.router.currentRoute.value = { fullPath: "/" };
  const restoration = c.options.scrollBehavior({ fullPath: "/", path: "/", hash: "" },
    { path: "/vehicles/147-toyota" }, { left: 0, top: 2400 });
  await c.paint();
  assert.deepEqual(await restoration, { left: 0, top: 2400 });
  assert.equal(c.contentVisible.value, false);
  await c.paint();
  assert.equal(c.contentVisible.value, true);
});

test("checkout language changes preserve the current scroll position", (t) => {
  const { options } = runtime(t);
  for (const path of ["/checkout", "/buy-now/checkout"]) {
    assert.equal(options.scrollBehavior({ path: `/en${path}` }, { path }, null), false);
    assert.equal(options.scrollBehavior({ path: `/ru${path}` }, { path: `/en${path}` }, null), false);
  }
});
