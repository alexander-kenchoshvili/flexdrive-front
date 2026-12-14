import type { CatalogVehicleMake } from "~/types/catalog";
import { apiFetchRaw } from "~/composables/apiFetch";

type MakeWithOptions = CatalogVehicleMake & {
  // Optional while the backend still serves the original flat make list.
  models?: Array<{ id: number; name: string; slug: string; sort_order: number; years: number[] }>;
};

const MAKES_CACHE_TTL_MS = 5 * 60 * 1000;
const pendingRequests = new WeakMap<object, Promise<MakeWithOptions[]>>();

export const useCatalogVehicleMakes = () => {
  const nuxtApp = useNuxtApp();
  const cache = useState<{
    items: MakeWithOptions[];
    expiresAt: number;
  } | null>("catalog-vehicle-makes-v2", () => null);

  const getVehicleMakes = (): Promise<MakeWithOptions[]> => {
    if (cache.value && cache.value.expiresAt > Date.now()) {
      return Promise.resolve(cache.value.items);
    }

    const pending = pendingRequests.get(nuxtApp);
    if (pending) return pending;

    const request = apiFetchRaw<MakeWithOptions[]>("/catalog/vehicles/makes/?include_options=true")
      .then((items) => {
        cache.value = { items, expiresAt: Date.now() + MAKES_CACHE_TTL_MS };
        return items;
      })
      .finally(() => pendingRequests.delete(nuxtApp));

    pendingRequests.set(nuxtApp, request);
    return request;
  };

  return { getVehicleMakes };
};
