import type { ErrorEvent, EventHint } from "@sentry/nuxt";
import { diagnosticTags, failedModuleUrl, safeException } from "./app/utils/storefrontDiagnostics";
import { productErrorTags, productEventDetails } from "./app/utils/productRequestDiagnostics";

export const storefrontSentryDsn =
  "https://8776f2fa76ccec0f07c0cc8389c82f45@o4512634650820608.ingest.de.sentry.io/4512634667401296";

const errorOnly = (event: ErrorEvent, hint: EventHint): ErrorEvent | null => {
  const exceptions = event.exception?.values;
  if (!exceptions?.length) return null;

  const request = productEventDetails(hint.originalException);
  const moduleUrl = failedModuleUrl(exceptions, hint.originalException);
  const values = exceptions.map((exception, index) =>
    safeException(exception, index === exceptions.length - 1 ? hint.originalException : undefined));
  if (request) values[values.length - 1]!.value = request.title;
  return {
    ...(request ? { extra: request.extra, breadcrumbs: request.breadcrumbs } : {}),
    ...(moduleUrl ? { extra: { ...request?.extra, failed_module_url: moduleUrl } } : {}),
    debug_meta: event.debug_meta,
    type: event.type,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: event.environment,
    release: event.release,
    sdk: event.sdk,
    tags: { ...productErrorTags(hint.originalException), ...diagnosticTags(event, hint.originalException) },
    exception: { values },
  };
};

export const storefrontErrorOptions = {
  environment: "production",
  maxBreadcrumbs: 0,
  sendDefaultPii: false,
  sendClientReports: false,
  beforeSend: errorOnly,
};
