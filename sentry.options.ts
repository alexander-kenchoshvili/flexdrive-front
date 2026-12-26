import type { ErrorEvent, EventHint } from "@sentry/nuxt";
import { productErrorTags } from "./app/utils/productRequestDiagnostics";

export const storefrontSentryDsn =
  "https://8776f2fa76ccec0f07c0cc8389c82f45@o4512634650820608.ingest.de.sentry.io/4512634667401296";

const errorOnly = (event: ErrorEvent, hint: EventHint): ErrorEvent | null => {
  const exceptions = event.exception?.values;
  if (!exceptions?.length) return null;

  return {
    type: event.type,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: event.environment,
    release: event.release,
    sdk: event.sdk,
    tags: productErrorTags(hint.originalException),
    exception: {
      values: exceptions.map((exception) => ({
        type: exception.type || "Error",
        mechanism: {
          type: exception.mechanism?.type ?? "generic",
          handled: exception.mechanism?.handled ?? true,
        },
        stacktrace: {
          frames: exception.stacktrace?.frames?.map((frame) => ({
            filename: frame.filename?.split(/[?#]/, 1)[0],
            function: frame.function,
            lineno: frame.lineno,
            colno: frame.colno,
            in_app: frame.in_app,
          })),
        },
      })),
    },
  };
};

export const storefrontErrorOptions = {
  environment: "production",
  maxBreadcrumbs: 0,
  sendDefaultPii: false,
  sendClientReports: false,
  beforeSend: errorOnly,
};
