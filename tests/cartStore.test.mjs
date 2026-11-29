import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const vue = require("vue");
const pinia = require("pinia");
const source = readFileSync(new URL("../app/stores/useCartStore.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const empty = () => ({ id: null, item_count: 0, subtotal: "0.00", total: "0.00",
  has_price_changes: false, price_change_count: 0, price_change_message: null, items: [] });
const cart = (count = 1) => ({ ...empty(), id: 12, item_count: count, subtotal: `${count * 10}.00`, total: `${count * 10}.00`,
  items: [{ id: 31, product_id: 7, quantity: count, stock_qty: 20 }] });
const deferred = () => { let resolve; let reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); await vue.nextTick(); };
function store(api = {}) {
  pinia.setActivePinia(pinia.createPinia());
  const exports = {};
  new Function("require", "exports", code)((name) => name.includes("useCommerceApi") ? {
    useCommerceApi: () => ({ getCart: async () => empty(), ...api }),
  } : require(name), exports);
  return exports.useCartStore();
}

test("virtual empty cart initializes the badge and empty UI without a fabricated persisted ID", async () => {
  let loads = 0;
  const state = store({ getCart: async () => { loads++; return empty(); } });
  await state.ensureCartLoaded(); await state.ensureCartLoaded();
  assert.equal(loads, 1); assert.equal(state.cart.id, null);
  assert.equal(state.itemCount, 0); assert.equal(state.lineItemCount, 0); assert.equal(state.total, "0.00");
  assert.equal(state.initialized, true); assert.equal(state.isEmpty, true); assert.equal(state.error, null);
});

test("rapid first additions are serialized so the second uses the cookie established by the first", async () => {
  const first = deferred(); const calls = []; let cookie = false;
  const state = store({ addCartItem: async (payload) => {
    calls.push(payload);
    if (calls.length === 1) { await first.promise; cookie = true; return cart(1); }
    assert.equal(cookie, true); return cart(2);
  } });
  const one = state.addItem(7); const two = state.addItem(8); await flush();
  assert.equal(calls.length, 1); assert.equal(state.mutating, true);
  first.resolve(); await one; await two;
  assert.equal(calls.length, 2); assert.equal(state.cart.id, 12); assert.equal(state.itemCount, 2);
  assert.equal(state.mutating, false);
});

test("an initial read completes before first addition and cannot overwrite its result", async () => {
  const read = deferred(); let adds = 0;
  const state = store({ getCart: () => read.promise, addCartItem: async () => { adds++; return cart(); } });
  const loading = state.ensureCartLoaded(); const adding = state.addItem(7); await flush();
  assert.equal(adds, 0);
  read.resolve(empty()); await loading; await adding;
  assert.equal(adds, 1); assert.equal(state.cart.id, 12); assert.equal(state.itemCount, 1);
});

test("a failed first addition does not block a later valid addition", async () => {
  let adds = 0;
  const state = store({ addCartItem: async () => {
    if (++adds === 1) throw { data: { quantity: "Requested quantity exceeds stock." } };
    return cart();
  } });
  const one = state.addItem(7).catch((error) => error);
  const two = state.addItem(8); await one; await two;
  assert.equal(adds, 2); assert.equal(state.cart.id, 12); assert.equal(state.error, null);
});

test("account reset cancels queued old-account mutations and ignores their late result", async () => {
  const first = deferred(); let adds = 0;
  const state = store({ addCartItem: async () => { adds++; return first.promise; } });
  const one = state.addItem(7).catch((error) => error);
  const two = state.addItem(8).catch((error) => error); await flush();
  assert.equal(adds, 1); state.reset(); first.resolve(cart());
  await one; await two;
  assert.equal(adds, 1); assert.equal(state.cart, null); assert.equal(state.initialized, false);
  assert.equal(state.error, null); assert.equal(state.mutating, false);
});

test("late load from before logout cannot replace a new account's virtual empty cart", async () => {
  const old = deferred(); let loads = 0;
  const state = store({ getCart: () => ++loads === 1 ? old.promise : Promise.resolve(empty()) });
  const one = state.ensureCartLoaded(); state.reset();
  await state.ensureCartLoaded(); old.resolve(cart(4)); await one;
  assert.equal(state.cart.id, null); assert.equal(state.itemCount, 0); assert.equal(state.isEmpty, true);
});

test("update, delete and price confirmation reuse the existing cart and keep normal empty state", async () => {
  const calls = [];
  const state = store({
    getCart: async () => cart(),
    updateCartItem: async (id, payload) => { calls.push(["update", id, payload.quantity]); return cart(payload.quantity); },
    confirmCartPrices: async () => { calls.push(["confirm"]); return cart(2); },
    deleteCartItem: async (id) => { calls.push(["delete", id]); return { ...empty(), id: 12 }; },
  });
  await state.ensureCartLoaded(); await state.setQuantity(31, 2); await state.confirmPrices(); await state.removeItem(31);
  assert.deepEqual(calls, [["update", 31, 2], ["confirm"], ["delete", 31]]);
  assert.equal(state.cart.id, 12); assert.equal(state.isEmpty, true);
});
