// Share only anonymous navigation and the generic catalog CMS layout.
// Never share HTML, cookies, product results, prices or vehicle-specific data.
const shell = new Map<string, { expires: number; body: Promise<string> }>();
const sharedPaths = ["/pages/menu/", "/pages/footer/", "/pages/site-settings/"];

function readShell(baseURL: string, path: string) {
  const key = baseURL + path;
  const cached = shell.get(key);
  if (cached && cached.expires > Date.now()) return cached.body.then(JSON.parse);
  const layout = path === "/pages/getCurrentContent/";
  const body = $fetch<unknown>(path, {
    baseURL, credentials: "omit", timeout: 6000, retry: 0,
    ...(layout ? { method: "POST" as const, body: { slug: "catalog" } } : {}),
  }).then((data) => {
    if (layout && !(data as { secondary?: unknown } | null)?.secondary) throw new Error("Missing catalog layout");
    if (!data || typeof data !== "object") throw new Error("Invalid public shell response");
    return JSON.stringify(data);
  });
  shell.set(key, { expires: Date.now() + 30_000, body });
  void body.catch(() => {
    if (shell.get(key)?.body === body) shell.delete(key);
  });
  // Each Pinia instance gets its own copy, including concurrent requests.
  return body.then(JSON.parse);
}

export default defineNuxtPlugin(() => {
  const event = useRequestEvent();
  if (!event || event.method !== "GET") return;
  const path = event.path.split("?")[0] || "";
  const home = /^\/(?:en\/?|ru\/?)?$/.test(path);
  const listing = /^\/(?:(?:en|ru)\/)?catalog(?:\/category\/[^/]+)?\/?$/.test(path);
  if (!home && !listing && !/^\/(?:(?:en|ru)\/)?catalog\/[^/]+\/?$/.test(path)) return;
  const { cookie, authorization } = useRequestHeaders(["cookie", "authorization"]);
  if (authorization || event.context.storefrontPreviewOnly ||
      /(?:^|;\s*)(?:fd_preview_access|access_token|refresh_token|sessionid)=/.test(cookie || "")) return;

  const baseURL = useApiBaseUrl();
  const reads = new Map<string, Promise<unknown>>();
  const start = (path: string, request: Promise<unknown>) => {
    // Speculative reads can be unused. A failure falls back to the normal
    // loader and its error handling; never turn it into an empty page.
    reads.set(path, request.catch(() => undefined));
  };
  for (const path of sharedPaths) start(path, readShell(baseURL, path));
  if (!home) {
    if (listing) start("layout:catalog", readShell(baseURL, "/pages/getCurrentContent/"));
    event.context.homeReads = reads;
    return;
  }
  for (const path of ["/catalog/categories/", "/pages/blog/posts/?placement=home&page=1"]) {
    start(path, $fetch<unknown>(path, { baseURL, credentials: "omit" }));
  }
  const main = "/pages/getCurrentContent/";
  start(main, $fetch<unknown>(main, { baseURL, method: "POST", body: { slug: "main" }, credentials: "omit" }));
  event.context.homeReads = reads;
});
