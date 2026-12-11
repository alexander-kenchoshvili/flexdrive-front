export function heroDestination(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return "/catalog";
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.startsWith("//") || decoded.includes("\\") || Array.from(decoded).some((c) => c.charCodeAt(0) < 33)) return "/catalog";
    return value;
  } catch {
    return "/catalog";
  }
}
