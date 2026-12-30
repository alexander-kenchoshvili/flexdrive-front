import type { ErrorEvent } from "@sentry/nuxt";

type Exception = NonNullable<NonNullable<ErrorEvent["exception"]>["values"]>[number];
type Frame = NonNullable<NonNullable<Exception["stacktrace"]>["frames"]>[number];

// Do not retain the instance, route parameters, or props. Nuxt can report the error later.
const vueErrors = new WeakMap<object, Record<string, string>>();
const sections = new Set([
  "catalog", "vehicles", "parts", "blog", "cart", "wishlist", "profile", "business",
  "checkout", "order-status", "login", "register", "activate", "confirm-email",
  "reset-password", "forgot-password", "resend-activation", "contact", "api",
]);

function page(url?: string) {
  if (!url || !/^(?:https?:\/\/|\/)/.test(url)) return "unknown";
  try {
    const path = new URL(url, "https://flexdrive.ge").pathname.replace(/^\/(en|ru|ka)(?=\/|$)/, "");
    const [, section, sub] = path.split("/");
    if (!section) return "home";
    if (section === "buy-now" && sub === "checkout") return "buy-now/checkout";
    if (section === "checkout" && sub && ["credo", "payment", "success"].includes(sub)) return section + "/" + sub;
    if (section === "catalog" && sub) return "catalog/detail";
    return sections.has(section) ? section : "other";
  } catch {
    return "unknown";
  }
}

export function noteVueError(error: unknown, name: unknown, path: string) {
  if (!error || typeof error !== "object") return;
  const tags: Record<string, string> = { page: page(path) };
  if (typeof name === "string" && /^[A-Za-z_][A-Za-z_-]{0,79}$/.test(name)) tags.vue_component = name;
  vueErrors.set(error, tags);
}

const vueStages = [
  "setup function", "render function", "watcher getter", "watcher callback",
  "watcher cleanup function", "native event handler", "component event handler",
  "vnode hook", "directive hook", "transition hook", "app errorHandler",
  "app warnHandler", "ref function", "async component loader", "scheduler flush", "component update",
];

export function diagnosticTags(event: ErrorEvent, error: unknown) {
  const client = typeof window !== "undefined";
  const tags: Record<string, string> = {
    runtime: client ? "browser" : "server",
    page: page(event.request?.url || (client ? window.location.pathname : undefined)),
    ...(error && typeof error === "object" ? vueErrors.get(error) : undefined),
  };
  const info = event.contexts?.nuxt?.info;
  if (typeof info === "string") {
    const code = info.match(/^https:\/\/vuejs\.org\/error-reference\/#runtime-([a-z0-9]{1,4})$/)?.[1];
    if (code) tags.vue_stage = vueStages[Number(code)] ?? "runtime-" + code;
    else if (vueStages.includes(info)) tags.vue_stage = info;
  }
  return tags;
}

// Read the failed import before the message is normalized. Stack frames
// identify the caller, not necessarily the asset that failed to download.
const moduleFailure = /dynamically imported module|loading chunk|importing a module script|module load failed/i;
const moduleAsset = /(?:^|[\s("'=])(?:https:\/\/flexdrive\.ge)?(\/_nuxt\/[\w.-]{1,128}\.m?js)(?=$|[\s?#)"'])/;

export function failedModuleUrl(exceptions: Exception[], original: unknown) {
  let current = original;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const { message, request, name, cause } = current as Record<string, unknown>;
    const text = typeof message === "string" ? message.slice(0, 2048) : "";
    if (name === "ChunkLoadError" || moduleFailure.test(text)) {
      const path = (typeof request === "string" && request.match(moduleAsset)?.[1]) || text.match(moduleAsset)?.[1];
      if (path) return "https://flexdrive.ge" + path;
    }
    current = cause;
  }
  for (const exception of exceptions) {
    const text = exception.value?.slice(0, 2048);
    if (!text || !moduleFailure.test(text)) continue;
    const path = text.match(moduleAsset)?.[1];
    if (path) return "https://flexdrive.ge" + path;
  }
}

// Match known engine messages, but never forward arbitrary text, property names or URLs.
const reasons: [RegExp, string][] = [
  [/cannot read propert(?:y|ies) (?:of null|.* of null)|null is not an object/i, "Cannot read property of null"],
  [/cannot read propert(?:y|ies) (?:of undefined|.* of undefined)|undefined is not an object/i, "Cannot read property of undefined"],
  [/cannot set propert/i, "Cannot set property"],
  [/is not a function/i, "Value is not a function"],
  [/is not iterable/i, "Value is not iterable"],
  [/is not defined/i, "Undefined identifier"],
  [moduleFailure, "Module load failed"],
  [/failed to fetch|networkerror|network request failed|load failed/i, "Network request failed"],
  [/maximum call stack/i, "Maximum call stack exceeded"],
  [/invalid json|unexpected token.*json|unexpected end of json/i, "Invalid JSON"],
  [/timed? ?out/i, "Request timed out"],
];

function safeFile(raw?: string) {
  const file = raw?.split(/[?#]/, 1)[0]?.replaceAll("\\", "/");
  if (!file) return;
  if (/^(?:https:\/\/flexdrive\.ge)?\/_nuxt\/[\w.-]{1,128}\.m?js$/.test(file)) return file;
  return file.match(/(?:^|\/)((?:app\/(?:components|pages|plugins|utils|composables)|server\/chunks|chunks)\/[\w/.[\]-]{1,180}\.(?:vue|m?[jt]s))$/)?.[1];
}

function safeFrame(frame: Frame): Frame[] {
  const filename = safeFile(frame.filename ?? frame.abs_path);
  if (!filename) return [];
  return [{
    filename,
    function: frame.function && /^[a-zA-Z_$][a-zA-Z_$.\d]{0,70}$/.test(frame.function) ? frame.function : undefined,
    lineno: frame.lineno, colno: frame.colno, in_app: frame.in_app,
  }];
}

function fallbackFrames(error: unknown) {
  if (!(error instanceof Error) || typeof error.stack !== "string") return [];
  return error.stack.slice(0, 16000).split("\n").slice(0, 51).flatMap((line) => {
    const match = line.match(/(?:^\s*at (?:.*? \()?|@)([^\s()]+):(\d{1,9}):(\d{1,9})\)?$/);
    return match ? safeFrame({ filename: match[1], lineno: Number(match[2]), colno: Number(match[3]) }) : [];
  }).reverse();
}

export function safeException(exception: Exception, original: unknown): Exception {
  const type = exception.type && /^(?:Error|TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|AggregateError|FetchError|AbortError|TimeoutError|NuxtError|DOMException)$/.test(exception.type)
    ? exception.type : "Error";
  const text = (exception.value || (original instanceof Error ? original.message : "")).slice(0, 512);
  const value = reasons.find(([pattern]) => pattern.test(text))?.[1] ?? "Unclassified " + type;
  const frames = exception.stacktrace?.frames?.slice(-50).flatMap(safeFrame) ?? [];
  if (!frames.length) frames.push(...fallbackFrames(original));
  const mechanism = exception.mechanism?.type;
  return {
    type, value,
    mechanism: {
      type: mechanism && /^(?:auto\.[a-z.-]{1,70}|generic|onerror|onunhandledrejection)$/.test(mechanism) ? mechanism : "generic",
      handled: exception.mechanism?.handled ?? true,
    },
    ...(frames.length ? { stacktrace: { frames } } : {}),
  };
}
