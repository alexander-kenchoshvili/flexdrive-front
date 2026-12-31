// Never persist referral URLs, search terms or click IDs.
const storageKey = "fd_visit_v1";
const idle = 30 * 60 * 1000;
type Visit = { visitor: string; visit: string; source: string; last: number };

export function channel(href: string, referrer: string) {
  const url = new URL(href);
  const medium = url.searchParams.get("utm_medium")?.toLowerCase() || "";
  const source = url.searchParams.get("utm_source")?.toLowerCase() || "";
  let host = "";
  try { host = new URL(referrer).hostname; } catch { /* No referring site */ }
  const paid = /^(cpc|ppc|paid|paid[-_ ]?social|ads?|cpm|paid[-_ ]?search)$/.test(medium);
  if (url.searchParams.has("gclid") || url.searchParams.has("wbraid") || url.searchParams.has("gbraid")) return "google_ads";
  if (source === "google") return paid ? "google_ads" : "google";
  if (/^(facebook|fb|meta)$/.test(source)) return paid ? "facebook_ads" : "facebook";
  if (/^(instagram|ig)$/.test(source)) return paid ? "instagram_ads" : "instagram";
  if (source) return "other";
  if (/(^|\.)google\.(com|ge|[a-z]{2}|co\.[a-z]{2})$/.test(host)) return "google";
  if (/(^|\.)facebook\.com$/.test(host)) return "facebook";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (host && host !== url.hostname) return "other";
  return host ? "unknown" : "direct";
}

export function visitContext(): Visit | undefined {
  try {
    const now = Date.now();
    const prior: Visit | null = JSON.parse(localStorage.getItem(storageKey) || "null");
    const fresh = !prior || now - prior.last >= idle || prior.last > now;
    const next = {
      visitor: prior?.visitor || crypto.randomUUID(),
      visit: fresh ? crypto.randomUUID() : prior.visit,
      source: fresh ? channel(location.href, document.referrer) : prior.source,
      last: now,
    };
    localStorage.setItem(storageKey, JSON.stringify(next));
    return next;
  } catch { return undefined; }
}

export function clearVisit() {
  try { localStorage.removeItem(storageKey); } catch { /* Storage blocked */ }
}

export function pathType(path: string) {
  if (/^\/(?:(?:en|ru)\/)?buy-now\/checkout\/?$/.test(path)) return "buy_now";
  if (/^\/(?:(?:en|ru)\/)?checkout\/?$/.test(path)) return "cart";
  return "other";
}

export function checkoutHeader(internal: boolean, analytics: boolean, marketing: boolean) {
  if (internal) return "internal";
  if (!analytics) return "";
  const ctx = visitContext();
  if (!ctx) return "";
  let client = "", session = "";
  try {
    if (marketing) {
      client = document.cookie.match(/(?:^|;\s*)_ga=GA\d+\.\d+\.(\d+\.\d+)(?:;|$)/)?.[1] || "";
      const sessions = document.cookie.split(/;\s*/).filter(item => item.startsWith("_ga_"));
      if (sessions.length === 1) session = sessions[0]?.match(/=GS\d+\.\d+\.s?(\d+)/)?.[1] || "";
    }
  } catch { /* No Google cookies */ }
  return [ctx.visitor, ctx.source, client, session, pathType(location.pathname)].join("|");
}
