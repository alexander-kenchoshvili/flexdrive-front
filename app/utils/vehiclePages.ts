import type { VehiclePageLink } from "~/types/page";

export const vehicleBrandDestination = (
  make: string,
  page?: VehiclePageLink | null,
) => {
  if (page?.make_slug === make && /^\/vehicles\/[1-9]\d*-[a-z0-9-]+$/.test(page.url)) {
    return page.url;
  }
  return { path: "/catalog", query: { make } };
};
