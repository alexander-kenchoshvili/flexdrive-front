import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const h3 = require("h3");
const execute = (path, globals = {}, mocks = {}, server = true) => {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
    .replaceAll("import.meta.server", String(server));
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  return new Function("require", "exports", ...Object.keys(globals), `${outputText}\nreturn exports;`)(
    (name) => mocks[name] ?? require(name), {}, ...Object.values(globals),
  );
};
const pages = execute("app/utils/canonicalPages.ts");
const aliases = ["catalog", "blogs", "about-us", "contact"];
let server, port;
before(async () => {
  const app = h3.createApp();
  app.use(execute("server/middleware/canonical-domain.ts", {}, {
    "../../app/utils/canonicalPages": pages,
  }).default);
  app.use(h3.defineEventHandler((event) => ({ path: event.path, method: event.method })));
  server = createServer(h3.toNodeListener(app));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});
after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});
const visit = (path, method = "GET", host = "flexdrive.ge", headers = {}) => new Promise((resolve, reject) => {
  const req = request({ hostname: "127.0.0.1", port, path, method, headers: { host, ...headers } }, (res) => {
    let body = "";
    res.on("data", (chunk) => { body += chunk; });
    res.on("end", () => resolve({ status: res.statusCode, location: res.headers.location, body }));
  });
  req.on("error", reject);
  req.end();
});

test("four aliases redirect GET/HEAD once, preserve exact encoded query and end at a 200 route", async () => {
  const query = "?q=%E1%83%A4%E1%83%90%E1%83%A0%E1%83%98&page=2&make=Subaru&tag=a&tag=b&return=%2Fcatalog%2F";
  for (const page of aliases) {
    for (const method of ["GET", "HEAD"]) {
      const response = await visit(`/${page}/${query}`, method);
      assert.equal(response.status, 308);
      assert.equal(response.location, `https://flexdrive.ge/${page}${query}`);
      const target = new URL(response.location);
      const final = await visit(target.pathname + target.search, method);
      assert.equal(final.status, 200);
      assert.equal(final.location, undefined);
      if (method === "HEAD") assert.equal(response.body, "");
    }
  }
});

test("nested product/category/article, private, API, static and unknown routes are not redirected", async () => {
  for (const path of ["/", "/catalog/category/ganateba/", "/catalog/part-fd-01-0001/",
    "/blogs/122-article/", "/catalog/invented/deeper/", "/catalog//", "/contact/invented/",
    "/cart/", "/checkout/", "/profile/orders/", "/auth/google/callback/", "/business/",
    "/api/catalog/products/", "/api/payment/callback/", "/images/brand/logo.svg", "/robots.txt", "/sitemap.xml"]) {
    const response = await visit(`${path}?page=2`);
    assert.equal(response.status, 200, path);
    assert.equal(response.location, undefined, path);
  }
  for (const page of aliases) {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const response = await visit(`/${page}/`, method);
      assert.equal(response.location, undefined, `${method} /${page}/`);
    }
  }
});

test("www normalization stays single-hop; local/preview/spoofed hosts keep original paths", async () => {
  for (const page of aliases) {
    const response = await visit(`/${page}/?page=2`, "GET", "www.flexdrive.ge");
    assert.equal(response.status, 308);
    assert.equal(response.location, `https://flexdrive.ge/${page}?page=2`);
  }
  const nested = await visit("/catalog/category/ganateba/?page=2", "GET", "www.flexdrive.ge");
  assert.equal(nested.location, "https://flexdrive.ge/catalog/category/ganateba/?page=2");
  for (const host of ["localhost:3000", "flexdrive-front.vercel.app", "flexdrive.ge.evil.test", "www.flexdrive.ge.evil.test"]) {
    const response = await visit("/catalog/", "GET", host, { "x-forwarded-host": "flexdrive.ge" });
    assert.equal(response.location, undefined);
  }
  const spoofed = await visit("/contact/", "GET", "flexdrive.ge", { "x-forwarded-host": "evil.test" });
  assert.equal(spoofed.location, "https://flexdrive.ge/contact");
});

test("client middleware preserves query arrays and hash and does not affect other paths or SSR", () => {
  for (const isServer of [false, true]) {
    const redirects = [];
    const middleware = execute("app/middleware/01.canonical-pages.global.ts", {
      defineNuxtRouteMiddleware: (fn) => fn,
      navigateTo: (target, options) => { redirects.push({ target, options }); return "redirected"; },
    }, { "~/utils/canonicalPages": pages }, isServer).default;
    const query = { page: "2", q: "ფარი", make: ["Subaru", "Toyota"] };
    for (const page of aliases) {
      const path = `/${page}`;
      const result = middleware({ path: `${path}/`, query, hash: "#products" });
      if (!isServer) {
        assert.equal(result, "redirected");
        assert.deepEqual(redirects.at(-1), { target: { path, query, hash: "#products" }, options: { replace: true } });
      }
      assert.equal(middleware({ path, query, hash: "#products" }), undefined);
    }
    for (const path of ["/catalog/category/sarkeebi/", "/catalog/part/", "/blogs/122-title/", "/checkout/", "/auth/google/callback/"]) {
      assert.equal(middleware({ path, query, hash: "" }), undefined);
    }
    assert.equal(redirects.length, isServer ? 0 : 4);
  }
});

test("navigation links normalize only exact reviewed local aliases, retaining queries and fragments", () => {
  for (const page of aliases) {
    assert.equal(pages.canonicalPublicPageLink(`/${page}/?page=2#products`), `/${page}?page=2#products`);
    assert.equal(pages.canonicalPublicPageLink(`/${page}/`), `/${page}`);
    assert.equal(pages.canonicalPublicPageLink(`/${page}`), `/${page}`);
  }
  for (const link of ["https://other.test/catalog/", "https://flexdrive.ge/catalog/", "//evil.test/catalog/",
    "mailto:support@flexdrive.ge", "/catalog/category/sarkeebi/", "/catalog/part/", "/api/catalog/", "/checkout/", "/catalog//", "/catalog/?return=/contact/"]) {
    const expected = link === "/catalog/?return=/contact/" ? "/catalog?return=/contact/" : link;
    assert.equal(pages.canonicalPublicPageLink(link), expected);
  }
});
