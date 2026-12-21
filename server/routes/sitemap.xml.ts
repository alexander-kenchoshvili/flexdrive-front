import { createError, defineEventHandler, setHeader } from "h3";
import { enabledStorefrontLocales } from "../../app/utils/uiLocale";
import { isForcedNoindexPath, localizedCanonical } from "../../app/utils/seoIndexing";
import { canIndexRequest } from "../utils/seoPolicy";

type SitemapEntry = {
  loc: string;
  lastmod?: string | null;
  locales?: string[];
};

type SitemapEntriesResponse = {
  entries: SitemapEntry[];
};

const normalizeUrl = (value: string) => value.replace(/\/+$/, "");

const normalizePath = (value: string) => {
  const parts = String(value || "").split("?");
  const rawPath = parts[0] || "/";
  const rawQuery = parts[1];
  const normalizedPath =
    `/${rawPath.replace(/^\/+/, "")}`.replace(/\/+$/, "") || "/";
  return rawQuery ? `${normalizedPath}?${rawQuery}` : normalizedPath;
};

const resolveEntryUrl = (siteUrl: string, loc: string) => {
  const rawLoc = String(loc || "").trim();
  if (!rawLoc) return null;

  // Sitemap entries must be canonical paths, never searches, pagination or URLs
  // with an authority hidden in a protocol-relative/malformed value.
  if (rawLoc.startsWith("//") || /[\\\s]/.test(rawLoc)) return null;
  const site = new URL(siteUrl);

  if (/^https?:\/\//i.test(rawLoc)) {
    const entryUrl = new URL(rawLoc);
    if (entryUrl.origin !== site.origin || entryUrl.username || entryUrl.password || entryUrl.search || entryUrl.hash) {
      return null;
    }

    const normalizedPath = normalizePath(
      `${entryUrl.pathname}${entryUrl.search || ""}`,
    );
    return `${site.origin}${normalizedPath}`;
  }

  if (!rawLoc.startsWith("/") || rawLoc.includes("?") || rawLoc.includes("#")) return null;
  const parsed = new URL(rawLoc, site.origin);
  return `${site.origin}${normalizePath(parsed.pathname)}`;
};

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const buildSitemapXml = (entries: Array<{ loc: string; lastmod?: string | null }>) => {
  const urls = entries
    .map(({ loc, lastmod }) => {
      const lastmodTag = lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : "";
      return `<url><loc>${escapeXml(loc)}</loc>${lastmodTag}</url>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
};

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const allowIndexing = canIndexRequest(event, config);
  const siteUrl = normalizeUrl(String(config.public.siteUrl || ""));

  setHeader(event, "content-type", "application/xml; charset=utf-8");

  if (!allowIndexing || !siteUrl) {
    return buildSitemapXml([]);
  }

  let payload: SitemapEntriesResponse;

  try {
    payload = await $fetch<SitemapEntriesResponse>("/pages/sitemap/", {
      baseURL: String(config.apiBaseUrl || ""),
    });
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: "Failed to generate sitemap",
      cause: error,
    });
  }

  if (!payload || !Array.isArray(payload.entries)) {
    throw createError({ statusCode: 502, statusMessage: "Invalid sitemap data" });
  }

  const enabled = enabledStorefrontLocales(config.public.storefrontLocales, false);
  const seen = new Set<string>();
  const entries = payload.entries.flatMap((entry) => {
      let absoluteUrl: string | null;
      try { absoluteUrl = resolveEntryUrl(siteUrl, entry.loc); } catch { return []; }
      if (!absoluteUrl) return [];

      const url = new URL(absoluteUrl);
      const normalizedPath = `${url.pathname}${url.search}`;

      if (isForcedNoindexPath(normalizedPath)) {
        return [];
      }

      const lastmod = entry.lastmod && Number.isFinite(Date.parse(entry.lastmod))
        ? new Date(entry.lastmod).toISOString() : null;
      const supported = enabled.filter((locale) => entry.locales?.includes(locale));
      return [absoluteUrl, ...supported.map((locale) => localizedCanonical(siteUrl, absoluteUrl, locale))]
        .filter((loc) => {
          if (seen.has(loc)) return false;
          seen.add(loc);
          return true;
        })
        .map((loc) => ({ loc, lastmod }));
    });

  return buildSitemapXml(entries);
});
