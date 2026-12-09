import * as Sentry from "@sentry/nextjs";
import { scrubEvent } from "./sentry-common";

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NODE_ENV,
    sampleRate: 1,
    tracesSampleRate: 0.1,
    // Sentry v11 replaced sendDefaultPii with explicit data collection:
    // no cookies, no headers, no request bodies, no query params, no user.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: scrubEvent,
  });
}
