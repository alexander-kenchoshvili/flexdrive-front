// Only these reviewed public page aliases are normalized. Nested routes,
// private paths, API endpoints and external links are deliberately excluded.
const PAGE_ALIASES = new Map([
  ["/catalog/", "/catalog"],
  ["/blogs/", "/blogs"],
  ["/about-us/", "/about-us"],
  ["/contact/", "/contact"],
]);

export const canonicalPublicPagePath = (path: string) => PAGE_ALIASES.get(path) || path;

export const canonicalPublicPageLink = (link: string) => {
  const suffixIndex = link.search(/[?#]/);
  const path = suffixIndex < 0 ? link : link.slice(0, suffixIndex);
  const suffix = suffixIndex < 0 ? "" : link.slice(suffixIndex);
  return `${canonicalPublicPagePath(path)}${suffix}`;
};
