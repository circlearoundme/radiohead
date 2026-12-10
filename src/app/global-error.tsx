"use client";

// Last resort: this file replaces the root layout when *it* fails, so it cannot
// use the dictionary provider, the fonts or the stylesheet. Everything is
// inline and English on purpose -- a page that needs the app to work in order
// to apologise for the app not working is not a fallback.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf7f2",
          color: "#14120e",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          padding: "2.5rem",
        }}
      >
        <main style={{ maxWidth: "34rem" }}>
          <p style={{ fontSize: ".7rem", letterSpacing: ".14em", textTransform: "uppercase", color: "#c2410c" }}>
            Error
          </p>
          <h1 style={{ fontSize: "2rem", lineHeight: 1.1, margin: ".75rem 0 0" }}>
            PrintHub could not load.
          </h1>
          <p style={{ marginTop: "1rem", color: "#57534e", lineHeight: 1.6 }}>
            The page failed before it could render. Your order and your files are
            untouched. Reload, and if it happens again write to info@printhub.lt.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1.75rem",
              minHeight: "2.75rem",
              padding: "0 1.25rem",
              border: "1px solid #14120e",
              background: "#14120e",
              color: "#faf7f2",
              fontSize: ".875rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload
          </button>
          {error.digest && (
            <p style={{ marginTop: "2rem", fontSize: ".7rem", color: "#78716c" }}>
              Reference: {error.digest}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
