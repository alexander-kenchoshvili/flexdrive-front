import { DEFAULT_SOCIAL_IMAGE } from "./app/utils/socialImage";

// https://nuxt.com/docs/api/configuration/nuxt-config
const env =
  ((globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env as Record<string, string | undefined>) || {};

const parseBoolean = (value: string | undefined, fallback: boolean) => {
  if (value == null) return fallback;

  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
};

const isProduction = env.NODE_ENV === "production";
const uploadMaps = isProduction && Boolean(env.SENTRY_AUTH_TOKEN?.trim());
const devHost = env.NUXT_DEV_HOST || "localhost";
const devPort = Number(env.NUXT_DEV_PORT || "3000");
const devUseHttps = parseBoolean(env.NUXT_DEV_USE_HTTPS, true);
const devProtocol = devUseHttps ? "https" : "http";
const localBackendApiUrl = `${devProtocol}://localhost:8000/api`;
const publicApiUrl = env.NUXT_BASE_API_URL || "/api";
const internalApiUrl = env.NUXT_INTERNAL_API_URL || localBackendApiUrl;
const publicSiteUrl =
  env.NUXT_PUBLIC_SITE_URL || `${devProtocol}://localhost:${devPort}`;
const allowIndexing = parseBoolean(env.NUXT_PUBLIC_ALLOW_INDEXING, false);
const shouldTrustLocalTls =
  !isProduction &&
  /^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(internalApiUrl);
const themeInitScript =
  "(function(){try{var d=document.documentElement;var m=document.cookie.match(/(?:^|;\\s*)theme=(light|dark)(?:;|$)/);var t=m?m[1]:null;if(!t&&window.localStorage){var s=window.localStorage.getItem('theme');if(s==='light'||s==='dark'){t=s;}}if(!t&&window.matchMedia){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}if(t==='dark'){d.classList.add('dark');}else{d.classList.remove('dark');}}catch(e){}})();";

export default defineNuxtConfig({
  devServer: {
    host: devHost,
    port: devPort,
    ...(devUseHttps
      ? {
          https: {
            key: "./certs/localhost-key.pem",
            cert: "./certs/localhost.pem",
          },
        }
      : {}),
  },
  hooks: {
    "modules:done"() {
      if (shouldTrustLocalTls) {
        env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
      }
    },
  },
  future: {
    compatibilityVersion: 4,
  },
  compatibilityDate: "2025-05-15",
  modules: [
    "@vueuse/nuxt",
    "@pinia/nuxt",
    "@nuxtjs/tailwindcss",
    "@nuxt/eslint",
    "@sentry/nuxt/module",
  ],
  ...(uploadMaps ? { sourcemap: { client: "hidden" as const, server: "hidden" as const } } : {}),
  sentry: {
    telemetry: false,
    org: "flexdrive",
    project: "javascript-nuxt",
    sourcemaps: { upload: uploadMaps, injectDebugIds: uploadMaps, delete: true },
  },
  css: ["~/assets/css/main.css", "~/assets/css/design-system.css"],
  routeRules: {
    "/en/checkout/payment/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/checkout/credo/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/checkout/payment/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/checkout/credo/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/order-status": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/order-status": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/login": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/register": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/forgot-password": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/resend-activation": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/profile": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/profile/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/reset-password/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/activate/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/confirm-email/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/login": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/register": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/forgot-password": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/resend-activation": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/profile": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/profile/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/reset-password/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/activate/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/confirm-email/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/cart": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/wishlist": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/wishlist": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/cart": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/checkout": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/buy-now/checkout": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/buy-now/checkout": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/en/checkout/success/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/checkout/success/**": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/ru/checkout": { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } },
    "/business": { ssr: false, prerender: false, headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" } },
    "/business/**": { ssr: false, prerender: false, headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" } },
    "/api/business/**": { headers: { "cache-control": "private, no-store" } },
  },

  imports: {
    dirs: ["stores"],
  },

  components: [
    {
      path: "~/components",
      pathPrefix: false,
    },
  ],
  runtimeConfig: {
    apiBaseUrl: internalApiUrl,
    storefrontAccessGuardEnabled: false,
    public: {
      NUXT_BASE_API_URL: publicApiUrl,
      siteUrl: publicSiteUrl,
      siteEnv: env.NUXT_PUBLIC_SITE_ENV || env.NODE_ENV || "development",
      disableProductImageContextMenu: true,
      allowIndexing,
      storefrontLocales: "",
      siteName: env.NUXT_PUBLIC_SITE_NAME || "FlexDrive",
      defaultSeoTitle:
        env.NUXT_PUBLIC_DEFAULT_SEO_TITLE ||
        "FlexDrive - ავტონაწილების ონლაინ მაღაზია",
      defaultSeoDescription:
        env.NUXT_PUBLIC_DEFAULT_SEO_DESCRIPTION ||
        "შეიძინე ხარისხიანი ავტონაწილები FlexDrive-ზე. მოძებნე ნაწილი OEM-ით, SKU-ით ან კატეგორიით და შეუკვეთე ონლაინ მარტივად.",
      defaultSeoImage: env.NUXT_PUBLIC_DEFAULT_SEO_IMAGE || DEFAULT_SOCIAL_IMAGE.path,
      recaptchaSiteKey: env.NUXT_PUBLIC_RECAPTCHA_SITE_KEY,
      googleClientId: env.NUXT_PUBLIC_GOOGLE_CLIENT_ID,
      gtmId: env.NUXT_PUBLIC_GTM_ID || "",
    },
  },

  devtools: { enabled: !isProduction },
  app: {
    head: {
      htmlAttrs: {
        lang: "ka",
      },
      link: [
        { rel: "icon", href: "/favicon.ico", sizes: "any" },
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      ],
      script: [
        {
          id: "theme-init",
          //@ts-ignore
          children: themeInitScript,
        },
      ],
    },
  },
});
