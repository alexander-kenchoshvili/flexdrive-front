import { canonicalPublicPagePath } from "~/utils/canonicalPages";

export default defineNuxtRouteMiddleware((to) => {
  // Direct GET/HEAD requests are handled by the server middleware. Here we only
  // normalize client navigation, before the CMS loader, preserving query/hash.
  if (import.meta.server) return;

  const path = canonicalPublicPagePath(to.path);
  if (path === to.path) return;

  return navigateTo(
    { path, query: to.query, hash: to.hash },
    { replace: true },
  );
});
