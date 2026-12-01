import { describe, expect, it } from "vitest";
import { matchesMagicBytes } from "./magic";

describe("matchesMagicBytes", () => {
  it("accepts real PDF magic bytes", () => {
    expect(
      matchesMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), "pdf"),
    ).toBe(true);
  });

  it("rejects a text file claiming to be a PDF", () => {
    expect(
      matchesMagicBytes(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]), "pdf"),
    ).toBe(false);
  });

  it("accepts both TIFF byte orders", () => {
    expect(matchesMagicBytes(new Uint8Array([0x49, 0x49, 0x2a, 0x00]), "tif")).toBe(true);
    expect(matchesMagicBytes(new Uint8Array([0x4d, 0x4d, 0x00, 0x2a]), "tif")).toBe(true);
  });

  it("accepts PNG and JPEG headers", () => {
    expect(
      matchesMagicBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        "png",
      ),
    ).toBe(true);
    expect(matchesMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "jpg")).toBe(true);
  });

  it("returns null for extensions without a known signature", () => {
    expect(matchesMagicBytes(new Uint8Array([0x00]), "eps")).toBeNull();
  });
});
