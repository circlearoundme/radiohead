import { afterEach, describe, expect, it } from "vitest";
import { clientKeyFromRequest } from "./rate-limit";

const original = process.env.VERCEL;

function key(headers: Record<string, string>): string {
  return clientKeyFromRequest(new Request("https://printhub.example/api/price", { headers }));
}

afterEach(() => {
  if (original === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = original;
});

describe("clientKeyFromRequest off the platform", () => {
  it("ignores the headers a client can set for itself", () => {
    delete process.env.VERCEL;
    const forged = key({
      "x-vercel-forwarded-for": "1.1.1.1",
      "x-real-ip": "2.2.2.2",
    });
    expect(forged).toBe("unknown");
  });

  it("uses the hop our own proxy appended, not the caller's", () => {
    delete process.env.VERCEL;
    expect(key({ "x-forwarded-for": "9.9.9.9, 203.0.113.7" })).toBe("203.0.113.7");
  });
});

describe("clientKeyFromRequest on Vercel", () => {
  it("trusts the platform header when the platform is known to set it", () => {
    process.env.VERCEL = "1";
    expect(key({ "x-vercel-forwarded-for": "203.0.113.7, 10.0.0.1" })).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then to the forwarded chain", () => {
    process.env.VERCEL = "1";
    expect(key({ "x-real-ip": "203.0.113.9" })).toBe("203.0.113.9");
    expect(key({ "x-forwarded-for": "9.9.9.9, 203.0.113.7" })).toBe("203.0.113.7");
  });
});
