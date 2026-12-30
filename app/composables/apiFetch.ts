import type { ProductTrace } from "~/utils/productRequestDiagnostics";
import { useAsyncData } from "#app";
import { hash } from "ohash";
import { useTokenRefreshHandler } from "./useTokenRefreshHandler";
import { useAuth } from "./useAuth";
import { buildSecureFetchOptions } from "./secureFetch";
import { buildLoginRedirectLocation } from "~/utils/authRouting";

const fetchWithAuth = async <T>(
  url: string,
  options: Record<string, any> = {},
): Promise<T> => {
  try {
    return (await $fetch<T>(
      url,
      await buildSecureFetchOptions(url, options),
    )) as T;
  } catch (error: any) {
    const failedRequestUrl = String(error?.request?.url || error?.response?.url || url);

    if (
      //@ts-ignore
      process.client &&
      error.response?.status === 401 &&
      !failedRequestUrl.includes("token/refresh")
    ) {
      const { handle401Error } = useTokenRefreshHandler();
      const success = await handle401Error();

      if (success) {
        return (await $fetch<T>(
          url,
          await buildSecureFetchOptions(url, options),
        )) as T;
      }

      const { logout } = useAuth();
      const currentPath = useRouter().currentRoute.value.fullPath;
      await logout({
        redirectTo: buildLoginRedirectLocation(currentPath),
      });
    }

    throw error;
  }
};

const performApiFetch = async <T>(url: string, options: Record<string, any>, trace?: ProductTrace) => {
  if (import.meta.server && !trace) {
    const reads: Map<string, Promise<unknown>> | undefined = useRequestEvent()?.context.homeReads;
    const matches = url === "/pages/getCurrentContent/"
      ? options.method === "POST" && Object.keys(options).length === 2 &&
        options.body?.slug === "main" && Object.keys(options.body).length === 1
      : Object.keys(options).length === 0;
    if (matches && reads?.has(url)) {
      const pending = reads.get(url);
      reads.delete(url);
      // Capture Nuxt context before yielding so a retry can resolve config.
      const app = useNuxtApp();
      const result = await pending;
      if (result !== undefined) return result as T;
      return app.runWithContext(() => fetchWithAuth<T>(url, options));
    }
  }
  if (!trace) return fetchWithAuth<T>(url, options);
  try {
    return await fetchWithAuth<T>(url, { ...options, ...trace.hooks });
  } catch (error) {
    trace.failed(error);
    throw error;
  }
};

export const apiFetchRaw = <T>(url: string, options: Record<string, any> = {}, trace?: ProductTrace) => {
  return performApiFetch<T>(url, options, trace);
};

export const apiFetch = <T>(url: string, options: Record<string, any> = {}, trace?: ProductTrace) => {
  // Preserve the request identity without URL-shaped keys in the SSR payload.
  const key = `api-data:${hash(`${url}-${JSON.stringify(options.body)}`)}`;
  return useAsyncData<T, unknown, T, never[], null>(
    key,
    () => performApiFetch<T>(url, options, trace),
    {
      default: () => null,
    },
  );
};
