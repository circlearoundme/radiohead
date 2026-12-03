import { describe, expect, it } from "vitest";
import { formatValidVatId, normalizeVatId } from "./vat";

describe("normalizeVatId", () => {
  it("uppercases and strips spaces", () => {
    expect(normalizeVatId(" lt 123456787 ")).toBe("LT123456787");
  });

  it("rejects malformed ids", () => {
    expect(normalizeVatId("123")).toBeNull();
    expect(normalizeVatId("LT")).toBeNull();
    expect(normalizeVatId("lt1!23456789")).toBeNull();
  });
});

describe("formatValidVatId", () => {
  it("accepts a generic EU format", () => {
    expect(formatValidVatId("DE123456789")).toBe(true);
  });

  it("validates the Lithuanian checksum", () => {
    expect(formatValidVatId("LT123456787")).toBe(true);
    expect(formatValidVatId("LT123456788")).toBe(false);
    expect(formatValidVatId("LT123456789")).toBe(false);
  });
});
