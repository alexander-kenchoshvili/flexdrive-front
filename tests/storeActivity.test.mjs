import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(readFileSync(new URL("../app/utils/storeActivity.ts", import.meta.url), "utf8"),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
function browser() {
  const storage = new Map();
  let now = 1;
  const location = new URL("https://flexdrive.ge/en/buy-now/checkout?utm_medium=paid_social&utm_source=fb");
  const document = { referrer: "", cookie: "_ga=GA1.1.123.456; _ga_ABC=GS2.1.s888$o3" };
  const api = {};
  new Function("exports", "localStorage", "document", "location", "Date", "crypto", outputText)(
    api, { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) },
    document, location, { now: () => now }, { randomUUID });
  return { api, location, advance: () => { now += 1800000; } };
}
test("store activity preserves a visit, rotates on inactivity and forgets on revocation", () => {
  const { api, location, advance } = browser();
  const a = api.visitContext();
  assert.equal(a.source, "facebook_ads");
  location.search = "";
  assert.deepEqual(api.visitContext(), a);
  advance();
  const b = api.visitContext();
  assert.notEqual(a.visit, b.visit);
  assert.equal(a.visitor, b.visitor);
  assert.equal(b.source, "direct");
  api.clearVisit();
  assert.notEqual(a.visitor, api.visitContext().visitor);
});
test("checkout sends only consented identifiers and excludes internal browsers", () => {
  const { api } = browser();
  assert.equal(api.checkoutHeader(true, true, true), "internal");
  assert.equal(api.checkoutHeader(false, false, true), "");
  assert.ok(api.checkoutHeader(false, true, false).endsWith("|facebook_ads|||buy_now"));
  assert.ok(api.checkoutHeader(false, true, true).endsWith("|facebook_ads|123.456|888|buy_now"));
  assert.equal(api.pathType("/ru/checkout/"), "cart");
  assert.equal(api.channel("https://flexdrive.ge/?fbclid=123", "https://m.facebook.com"), "facebook");
  assert.equal(api.channel("https://flexdrive.ge/", "https://www.google.ge"), "google");
  assert.equal(api.channel("https://flexdrive.ge/?gclid=ad", ""), "google_ads");
});

test("chart preserves history, never sums sources or replaces a measured zero with GA4", () => {
  const code = ts.transpileModule(readFileSync(new URL("../app/utils/audienceDays.ts", import.meta.url), "utf8"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  const api = {};
  new Function("exports", code.outputText)(api);
  const history = ["2026-12-30", "2026-12-31", "2027-01-01"].map(date => ({ date, sessions: 50, users: 45 }));
  const local = [{ day: "2026-12-31", visitors: 7, sessions: 10 }, { day: "2027-01-01", visitors: 0, sessions: 0 }];
  const expected = [{ date: "2026-12-31", users: 7, sessions: 10 }, { date: "2027-01-01", users: 0, sessions: 0 }];
  assert.deepEqual(api.audienceDays(local, history), [history[0], ...expected]);
  assert.deepEqual(api.audienceDays([], history), history);
  assert.deepEqual(api.audienceDays(local), expected);
});
