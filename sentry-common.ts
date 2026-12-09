import type { ErrorEvent } from "@sentry/nextjs";

// Order pages carry the per-order access token in `?t=`, and requests carry
// the session cookie and (for cron/API calls) shared secrets in headers.
// None of that belongs in an error tracker.
const SECRET_HEADER = /cookie|authorization|x-admin-token/i;
const ACCESS_TOKEN_QUERY = /([?&]t=)[^&\s]*/g;

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const request = event.request;
  if (request) {
    delete request.cookies;
    if (request.headers) {
      for (const key of Object.keys(request.headers)) {
        if (SECRET_HEADER.test(key)) delete request.headers[key];
      }
    }
    if (request.url) request.url = request.url.replace(ACCESS_TOKEN_QUERY, "$1[redacted]");
    if (request.query_string) {
      request.query_string = String(request.query_string).replace(
        /(^|&)t=[^&]*/g,
        "$1t=[redacted]",
      );
    }
  }
  return event;
}
