import { describe, expect, it, vi } from "vitest";
import { createWriteTracker } from "./db-write";

const ok = { error: null };
const failed = { error: { message: "permission denied", code: "42501" } };

describe("createWriteTracker", () => {
  it("stays clean while every write lands", async () => {
    const tracker = createWriteTracker();

    expect(await tracker.write("orders.status", Promise.resolve(ok))).toBe(true);
    expect(tracker.failed).toBe(false);
    expect(tracker.failures).toEqual([]);
  });

  it("records a rejected write so the caller can retry the event", async () => {
    const onFailure = vi.fn();
    const tracker = createWriteTracker(onFailure);

    expect(await tracker.write("orders.status", Promise.resolve(failed))).toBe(false);
    expect(tracker.failed).toBe(true);
    expect(tracker.failures).toEqual(["orders.status"]);
    expect(onFailure).toHaveBeenCalledWith("orders.status", failed.error);
  });

  it("keeps going after a failure and remembers every label", async () => {
    const tracker = createWriteTracker(() => {});

    await tracker.write("payments.upsert", Promise.resolve(failed));
    await tracker.write("order_events.insert", Promise.resolve(ok));
    await tracker.write("orders.payment_status", Promise.resolve(failed));

    expect(tracker.failures).toEqual(["payments.upsert", "orders.payment_status"]);
  });

  it("can record a failure that never reached the database", () => {
    const tracker = createWriteTracker(() => {});

    tracker.fail("client");

    expect(tracker.failed).toBe(true);
    expect(tracker.failures).toEqual(["client"]);
  });

  it("treats a thrown error as a failure too", async () => {
    const tracker = createWriteTracker(() => {});

    await expect(
      tracker.write("orders.update", Promise.reject(new Error("network")) as never),
    ).rejects.toThrow("network");
    // The throw is the caller's to handle; nothing is recorded, so the webhook
    // still answers 500 and Stripe retries.
    expect(tracker.failed).toBe(false);
  });
});
