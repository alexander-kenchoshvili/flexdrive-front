import { createError, defineEventHandler, getRequestHeader, getRequestURL, proxyRequest } from "h3";
import { isProductRequestId } from "../../../app/utils/productRequestDiagnostics";
import { guardEnabled, preventStorefrontCaching } from "../../utils/storefrontAccess";

const API_PREFIX = "/api";

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const upstreamBase = String(config.apiBaseUrl || "").trim();

  if (!upstreamBase) {
    throw createError({
      statusCode: 500,
      statusMessage: "Missing upstream API base URL.",
    });
  }

  const requestUrl = getRequestURL(event);
  const upstreamRoot = upstreamBase.endsWith("/") ? upstreamBase : `${upstreamBase}/`;
  const upstreamPath = requestUrl.pathname.startsWith(API_PREFIX)
    ? requestUrl.pathname.slice(API_PREFIX.length)
    : requestUrl.pathname;
  const normalizedPath = upstreamPath.replace(/^\/+/, "");
  const target = new URL(normalizedPath, upstreamRoot);
  target.search = requestUrl.search;

  const requestId = getRequestHeader(event, "x-flexdrive-request-id");
  const trackProduct = event.method === "GET" && /^catalog\/products\/[^/]+\/?$/.test(normalizedPath)
    && isProductRequestId(requestId);
  return proxyRequest(event, target.toString(), {
    onResponse: (_event, response) => {
      if (trackProduct && !response.ok) {
        console.warn("product_detail upstream_status=%d request_id=%s", response.status, requestId);
      }
      // Streaming proxies finish before Nitro's normal beforeResponse hook.
      if (guardEnabled(config.storefrontAccessGuardEnabled)) preventStorefrontCaching(event);
    },
    // Keep cookies on the frontend host so preview/staging domains work without shared subdomains.
    cookieDomainRewrite: "",
    // OAuth redirects must reach the browser. If the server follows them, Google pages render under our /api URL.
    fetchOptions: {
      redirect: "manual",
    },
  }).catch((error: unknown) => {
    if (trackProduct) console.warn("product_detail proxy_error request_id=%s", requestId);
    throw error;
  });
});
