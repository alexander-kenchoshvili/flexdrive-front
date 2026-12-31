// Tracking belongs to the canonical storefront, never local or preview hosts.
export function internalTraffic() {
  try { return window.localStorage.getItem("flexdrive-internal-traffic") === "1"; }
  catch { return false; }
}

export const isProductionTrackingHost = (hostname: string) =>
  hostname.toLowerCase() === "flexdrive.ge";
