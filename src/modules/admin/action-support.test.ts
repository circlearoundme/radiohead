import { beforeEach, describe, expect, it, vi } from "vitest";

// The three things every admin action depends on, mocked so the guard can be
// tested without a session or a database.
const mocks = vi.hoisted(() => ({
  isSignedInAdmin: vi.fn(),
  supabaseServiceClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/modules/auth/admin", () => ({ isSignedInAdmin: mocks.isSignedInAdmin }));
vi.mock("@/lib/supabase/service", () => ({
  supabaseServiceClient: mocks.supabaseServiceClient,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  productIdBySlug,
  revalidateCatalog,
  revalidateOrder,
  withAdmin,
} from "./action-support";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("withAdmin", () => {
  it("refuses a caller who is not an admin, and never reaches the database", async () => {
    mocks.isSignedInAdmin.mockResolvedValue(null);
    const handler = vi.fn();

    await expect(withAdmin(handler)).resolves.toEqual({ error: "Not authorized." });

    expect(handler).not.toHaveBeenCalled();
    // The order matters: no service-role client is built for a caller who has
    // not been authorized.
    expect(mocks.supabaseServiceClient).not.toHaveBeenCalled();
  });

  it("reports a missing database instead of running the action", async () => {
    mocks.isSignedInAdmin.mockResolvedValue({ id: "admin-1" });
    mocks.supabaseServiceClient.mockResolvedValue(null);
    const handler = vi.fn();

    await expect(withAdmin(handler)).resolves.toEqual({
      error: "Database is not configured.",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("hands the body the client and the actor's id, and returns its outcome", async () => {
    const supabase = { from: vi.fn() };
    mocks.isSignedInAdmin.mockResolvedValue({ id: "admin-1" });
    mocks.supabaseServiceClient.mockResolvedValue(supabase);
    const handler = vi.fn().mockResolvedValue({ hostedUrl: "https://stripe.test/in_1" });

    await expect(withAdmin(handler)).resolves.toEqual({
      hostedUrl: "https://stripe.test/in_1",
    });
    expect(handler).toHaveBeenCalledWith({ supabase, actor: "admin-1" });
  });
});

function supabaseReturning(data: { id: string } | null) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    maybeSingle: async () => ({ data }),
  };
  return { from: () => builder } as never;
}

describe("productIdBySlug", () => {
  it("returns the id of the product with that slug", async () => {
    await expect(
      productIdBySlug(supabaseReturning({ id: "product-1" }), "flyers"),
    ).resolves.toBe("product-1");
  });

  it("returns null when the slug is unknown, so the caller can refuse", async () => {
    await expect(
      productIdBySlug(supabaseReturning(null), "nope"),
    ).resolves.toBeNull();
  });
});

describe("revalidation helpers", () => {
  it("marks every page that renders a product's catalog data", () => {
    revalidateCatalog("flyers");

    expect(mocks.revalidatePath.mock.calls.map(([path]) => path)).toEqual([
      "/admin/products",
      "/admin/products/flyers",
      "/order",
      "/order/flyers",
      "/products/flyers/order",
      "/",
    ]);
  });

  it("marks the desk, the capacity queue and both buyer routes for an order", () => {
    revalidateOrder("order-1");

    expect(mocks.revalidatePath.mock.calls.map(([path]) => path)).toEqual([
      "/admin",
      "/admin/capacity",
      "/admin/orders/order-1",
      "/orders/order-1",
      "/account",
    ]);
  });
});
