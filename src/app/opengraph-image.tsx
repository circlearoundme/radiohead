import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "PrintHub — printing, simply handled";

// Branded share card in the site's design system: paper background, ink
// typography, accent square. Rendered by Next at request time.
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px 90px",
          backgroundColor: "#faf9f5",
          color: "#14120e",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 28,
              height: 28,
              backgroundColor: "#ff6a00",
              display: "flex",
            }}
          />
          <div
            style={{
              fontSize: 40,
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            PrintHub
          </div>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 28,
            fontSize: 76,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.05,
            maxWidth: 950,
          }}
        >
          Printing, simply handled.
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 26,
            fontSize: 30,
            color: "#5f5b52",
            maxWidth: 850,
            lineHeight: 1.35,
          }}
        >
          Configure print products, get an instant quote, upload your PDF, and
          track the order from received to ready.
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 48,
            fontSize: 24,
            color: "#b34a00",
          }}
        >
          Configure a product, get an instant price, upload your PDF.
        </div>
      </div>
    ),
    size,
  );
}
