const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isProductRequestId = (value: unknown): value is string =>
  typeof value === "string" && requestIdPattern.test(value);

const failureTypes = ["parse", "http", "timeout", "aborted", "network", "empty", "unknown"] as const;
type Failure = (typeof failureTypes)[number];
type Diagnostic = {
  operation: "product_detail" | "product_list" | "catalog_category";
  failure: Failure;
  requestId?: string;
  status?: number;
  details?: ProductDetails;
};

type RequestError = {
  message?: string;
  name?: string;
  code?: string;
  response?: { status?: number };
  statusCode?: number;
  status?: number;
  cause?: unknown;
};

const isHttpStatus = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 400 && value <= 599;

export const productRequestDiagnostics = (error: unknown, requestId?: string, operation: Diagnostic["operation"] = "product_detail"): Diagnostic => {
  const result: Diagnostic = { operation, failure: "unknown", requestId };
  if (!error) return { ...result, failure: "empty" };
  let current = error as RequestError | undefined;
  // Nuxt wraps the fetch exception in an error with a synthetic 500 status.
  for (let depth = 0; current && depth < 5; depth++) {
    const status = current.response?.status ?? current.statusCode ?? current.status;
    if (isHttpStatus(status) && (current.response || !current.cause)) {
      return { ...result, failure: "http", status };
    }
    if (current.name === "SyntaxError" && /json|unexpected token/i.test(current.message || "")) {
      return { ...result, failure: "parse" };
    }
    if (current.name === "TimeoutError" || current.code === "ETIMEDOUT" ||
      current.code === "UND_ERR_CONNECT_TIMEOUT") {
      return { ...result, failure: "timeout" };
    }
    if (current.name === "AbortError" || current.code === "ABORT_ERR") {
      return { ...result, failure: "aborted" };
    }
    if (/failed to fetch|networkerror|load failed|fetch failed/i.test(current.message || "") ||
      current.name === "FetchError" || current.code === "ECONNRESET" ||
      current.code === "ENOTFOUND" || current.code === "ECONNREFUSED") {
      result.failure = "network";
    }
    current = current.cause as RequestError | undefined;
  }
  return result;
};

export const productErrorTags = (error: unknown) => {
  const diagnostic = (error as { cause?: Diagnostic } | undefined)?.cause;
  if ((diagnostic?.operation !== "product_detail" && diagnostic?.operation !== "product_list" && diagnostic?.operation !== "catalog_category") ||
    !failureTypes.includes(diagnostic.failure)) {
    return undefined;
  }
  const tags: Record<string, string> = {
    operation: diagnostic.operation,
    failure: diagnostic.failure,
  };
  const details = diagnostic.details;
  if (details?.sku && /^FD-\d{2}-\d{4,8}$/.test(details.sku)) tags.product_sku = details.sku;
  if (details?.stage && stages.includes(details.stage)) tags.request_stage = details.stage;
  if (isProductRequestId(diagnostic.requestId)) tags.product_request_id = diagnostic.requestId;
  if (diagnostic.failure === "http" && isHttpStatus(diagnostic.status)) {
    tags.http_status = String(diagnostic.status);
  }
  return tags;
};

const stages = ["prepare", "fetch", "response", "network_error", "failed"] as const;
type Stage = typeof stages[number];
type Step = { stage: Stage; time: number; status?: number };
const listKeys = ["q", "min_price", "max_price", "categories", "category", "make", "model",
  "year", "engine", "variant", "placement", "side", "brand", "ordering", "part", "in_stock",
  "on_sale", "is_new", "is_featured", "page", "page_size", "locale"];

type ProductDetails = {
  parameters?: string[];
  responseFields?: string[];
  stage: Stage;
  sku?: string;
  slug?: string;
  duration_ms: number;
  steps: Step[];
  causes: string[];
};

function technicalCauses(error: unknown) {
  const causes: string[] = [];
  let current = error as RequestError | undefined;
  for (let i = 0; current && i < 5; i++, current = current.cause as RequestError | undefined) {
    const name = typeof current.name === "string" && /^[A-Za-z]{1,32}Error$/.test(current.name) ? current.name : "Error";
    const code = typeof current.code === "string" && /^(?:E|UND_|ERR_|ABORT_)[A-Z_]{2,45}$/.test(current.code)
      ? current.code : "";
    const message = typeof current.message === "string" ? current.message : typeof current === "string" ? String(current) : "";
    const text = message.slice(0, 1000)
      .replace(/(?:https?:\/\/|\/(?:api\/)?catalog\/)\S+/gi, "[endpoint]")
      .replace(/\S+@\S+|\b[A-Za-z0-9_-]{26,}\b|\d{7,}/g, "[redacted]")
      .replace(/\b(?:bearer\s+|(?:cookie|authorization|password|token|secret|vin)\s*[:=]).*/ig, "[redacted]")
      .replace(/[\r\n]+/g, " ").slice(0, 240);
    causes.push([name, code, text].filter(Boolean).join(" "));
  }
  return causes;
}

// One trace per load, never shared across SSR users or concurrent navigations.
export function createProductTrace(slug?: string, params?: object) {
  const parameters = params ? listKeys.filter(key => Object.hasOwn(params, key)) : undefined;
  let responseFields: string[] | undefined;
  const start = Date.now();
  const steps: Step[] = [];
  const mark = (stage: Stage, status?: number) => {
    steps.push({ stage, time: Date.now(), status });
    if (steps.length > 10) steps.shift();
  };
  mark("prepare");
  let failure: Diagnostic | undefined;
  let causes: string[] = [];
  const hooks = {
    onRequest: () => mark("fetch"),
    onResponse: ({ response }: { response: { status: number; _data?: unknown } }) => {
      mark("response", response.status);
      const body = response._data;
      responseFields = parameters && response.status >= 400 && body && typeof body === "object"
        ? [...listKeys, "detail", "non_field_errors"].filter(key => Object.hasOwn(body, key)) : undefined;
    },
    onRequestError: () => mark("network_error"),
  };
  return {
    hooks,
    rejectedField: () => steps.at(-1)?.status === 400
      ? responseFields?.find(key => parameters?.includes(key)) : undefined,
    failed(error: unknown) {
      // Capture the original failure before useAsyncData wraps it.
      try {
        failure = productRequestDiagnostics(error);
        causes = technicalCauses(error);
      } catch { /* Never replace the original exception. */ }
    },
    diagnostic(error: unknown, requestId?: string, operation: Diagnostic["operation"] = "product_detail"): Diagnostic {
      const base = productRequestDiagnostics(error, requestId, operation);
      const stage = steps[steps.length - 1]!.stage;
      const product = slug && /^[\p{L}\d_-]{1,180}$/u.test(slug) ? slug : undefined;
      mark("failed");
      return {
        ...base,
        ...(failure && failure.failure !== "unknown" ? { failure: failure.failure, status: failure.status } : {}),
        details: {
          sku: product?.match(/fd-\d{2}-\d{4,8}$/i)?.[0].toUpperCase(),
          parameters, responseFields, slug: product, stage, duration_ms: Date.now() - start, steps: [...steps],
          causes: causes.length ? causes : technicalCauses(error),
        },
      };
    },
  };
}
export type ProductTrace = ReturnType<typeof createProductTrace>;

export function productEventDetails(error: unknown) {
  const diagnostic = (error as { cause?: Diagnostic } | undefined)?.cause;
  const details = diagnostic?.details;
  if (!details || !productErrorTags(error) || !Array.isArray(details.steps) || !Array.isArray(details.causes)) return;
  const last = details.steps[details.steps.length - 2];
  const reason = diagnostic.failure === "http" ? "HTTP " + diagnostic.status : diagnostic.failure;
  return {
    title: [diagnostic.operation, details.stage, reason, details.causes.at(-1)].filter(Boolean).join(" · "),
    extra: { product_request: {
      ...(diagnostic.operation === "product_list" ? {
        parameters: details.parameters, response_fields: details.responseFields,
      } : {}),
      ...(diagnostic.operation === "catalog_category" ? { category: details.slug } : { product: details.slug }),
      duration_ms: details.duration_ms, causes: details.causes,
      response_status: last?.status, attempts: details.steps.filter(step => step.stage === "fetch").length,
    } },
    breadcrumbs: details.steps.map(step => ({
      category: diagnostic.operation, timestamp: step.time / 1000, message: step.stage,
      ...(step.status ? { data: { status: step.status } } : {}),
    })),
  };
}
