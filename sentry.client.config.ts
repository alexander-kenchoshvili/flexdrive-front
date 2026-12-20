import * as Sentry from "@sentry/nuxt";
import { isProductionTrackingHost } from "./app/utils/trackingHost";
import { storefrontErrorOptions, storefrontSentryDsn } from "./sentry.options";

if (import.meta.env.PROD && isProductionTrackingHost(window.location.hostname)) {
  Sentry.init({
    ...storefrontErrorOptions,
    dsn: storefrontSentryDsn,
    integrations: (integrations) => integrations.filter(({ name }) => name !== "BrowserSession"),
  });
}
