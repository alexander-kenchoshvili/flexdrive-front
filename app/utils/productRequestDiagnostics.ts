const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isProductRequestId = (value: unknown): value is string =>
  typeof value === "string" && requestIdPattern.test(value);

const failureTypes = ["http", "timeout", "aborted", "network", "empty", "unknown"] as const;
type Failure = (typeof failureTypes)[number];
type Diagnostic = {
  operation: "product_detail" | "product_list";
  failure: Failure;
  requestId?: string;
  status?: number;
};

type RequestError = {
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
  if (operation === "product_list" && !error) return { ...result, failure: "empty" };
  let current = error as RequestError | undefined;
  // Nuxt wraps the fetch exception in an error with a synthetic 500 status.
  for (let depth = 0; current && depth < 5; depth++) {
    const status = current.response?.status ?? current.statusCode ?? current.status;
    if (isHttpStatus(status) && (current.response || !current.cause)) {
      return { ...result, failure: "http", status };
    }
    if (current.name === "TimeoutError" || current.code === "ETIMEDOUT" ||
      current.code === "UND_ERR_CONNECT_TIMEOUT") {
      return { ...result, failure: "timeout" };
    }
    if (current.name === "AbortError" || current.code === "ABORT_ERR") {
      return { ...result, failure: "aborted" };
    }
    if (current.name === "FetchError" || current.code === "ECONNRESET" ||
      current.code === "ENOTFOUND" || current.code === "ECONNREFUSED") {
      result.failure = "network";
    }
    current = current.cause as RequestError | undefined;
  }
  return result;
};

export const productErrorTags = (error: unknown) => {
  const diagnostic = (error as { cause?: Diagnostic } | undefined)?.cause;
  if ((diagnostic?.operation !== "product_detail" && diagnostic?.operation !== "product_list") ||
    !failureTypes.includes(diagnostic.failure)) {
    return undefined;
  }
  const tags: Record<string, string> = {
    operation: diagnostic.operation,
    failure: diagnostic.failure,
  };
  if (isProductRequestId(diagnostic.requestId)) tags.product_request_id = diagnostic.requestId;
  if (diagnostic.failure === "http" && isHttpStatus(diagnostic.status)) {
    tags.http_status = String(diagnostic.status);
  }
  return tags;
};
