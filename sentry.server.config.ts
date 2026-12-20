import * as Sentry from "@sentry/nuxt";
import { storefrontErrorOptions, storefrontSentryDsn } from "./sentry.options";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const siteUrl = env?.NUXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
if (env?.NODE_ENV === "production"
  && siteUrl === "https://flexdrive.ge"
  && (env.NUXT_PUBLIC_SITE_ENV ?? "production") === "production") {
  Sentry.init({ ...storefrontErrorOptions, dsn: storefrontSentryDsn });
}
