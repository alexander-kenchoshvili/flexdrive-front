import { defineEventHandler, getRequestHeader, getRequestURL, sendRedirect } from "h3";
import { canonicalPublicPagePath } from "../../app/utils/canonicalPages";

// Keep the www alias and four reviewed public page aliases on one canonical URL.
// Preview/local hosts and non-read requests retain their existing behavior.
export default defineEventHandler((event) => {
  if (event.method !== "GET" && event.method !== "HEAD") return;

  const host = getRequestHeader(event, "host") || "";
  const isWww = /^www\.flexdrive\.ge(?::(?:80|443))?$/i.test(host);
  const isMain = /^flexdrive\.ge(?::(?:80|443))?$/i.test(host);
  if (!isWww && !isMain) return;

  const url = getRequestURL(event, {
    xForwardedHost: false,
    xForwardedProto: false,
  });
  const path = canonicalPublicPagePath(url.pathname);
  if (!isWww && path === url.pathname) return;

  return sendRedirect(event, `https://flexdrive.ge${path}${url.search}`, 308);
});
