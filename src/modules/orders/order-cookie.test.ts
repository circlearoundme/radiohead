import { describe, expect, it } from "vitest";
import { orderCookieName, tokenParamTarget } from "./order-cookie";

const orderId = "3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f601";

function target(path: string) {
  return tokenParamTarget(new URL(`https://printhub.example${path}`));
}

describe("orderCookieName", () => {
  it("derives a cookie name that is legal and per-order", () => {
    expect(orderCookieName(orderId)).toBe("ot_3f1c2b4a5d6e4f708a91b2c3d4e5f601");
  });
});

describe("tokenParamTarget", () => {
  it("finds the order in the tracking page path", () => {
    const found = target(`/orders/${orderId}?t=secret`);
    expect(found?.orderId).toBe(orderId);
    expect(found?.token).toBe("secret");
    expect(found?.clean.toString()).toBe(`https://printhub.example/orders/${orderId}`);
  });

  it("finds the order in Stripe's return URL, which carries it as a parameter", () => {
    const found = target(`/payment/success?order=${orderId}&t=secret`);
    expect(found?.orderId).toBe(orderId);
    expect(found?.clean.toString()).toBe(
      `https://printhub.example/payment/success?order=${orderId}`,
    );
  });

  it("keeps the other parameters a page needs", () => {
    const found = target(`/orders/${orderId}?checkout=canceled&t=secret&paid=1`);
    expect(found?.clean.searchParams.get("checkout")).toBe("canceled");
    expect(found?.clean.searchParams.get("paid")).toBe("1");
    expect(found?.clean.searchParams.has("t")).toBe(false);
  });

  it("matches through the crawler-facing locale prefix", () => {
    const found = target(`/lt/orders/${orderId}?t=secret`);
    expect(found?.orderId).toBe(orderId);
    expect(found?.clean.toString()).toBe(`https://printhub.example/lt/orders/${orderId}`);
  });

  it("ignores a request with no token", () => {
    expect(target(`/orders/${orderId}`)).toBeNull();
  });

  it("ignores a token on a path that is not an order, and a junk id", () => {
    expect(target("/order?t=secret")).toBeNull();
    expect(target("/orders/demo?t=secret")).toBeNull();
    expect(target("/payment/success?t=secret")).toBeNull();
  });
});
