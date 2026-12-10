import { describe, expect, it } from "vitest";
import {
  canTransition,
  ORDER_STATUS_FLOW,
  STAFF_SETTABLE_STATUSES,
  UNREACHABLE_STATUSES,
} from "./status";
import { captureAmountCents } from "./capture";

describe("canTransition (proof flow)", () => {
  it("follows the paid-on-hold proof flow", () => {
    expect(canTransition("awaiting_payment", "paid_on_hold")).toBe(true);
    expect(canTransition("paid_on_hold", "proof_sent")).toBe(true);
    expect(canTransition("proof_sent", "proof_approved")).toBe(true);
    expect(canTransition("proof_approved", "prepress_check")).toBe(true);
    expect(canTransition("prepress_check", "printing")).toBe(true);
    expect(canTransition("printing", "ready")).toBe(true);
  });

  it("rejects skips and backwards moves", () => {
    expect(canTransition("awaiting_payment", "proof_sent")).toBe(false);
    expect(canTransition("paid_on_hold", "printing")).toBe(false);
    expect(canTransition("proof_sent", "paid_on_hold")).toBe(false);
  });

  it("has a contiguous flow array", () => {
    for (let i = 1; i < ORDER_STATUS_FLOW.length; i++) {
      expect(
        canTransition(ORDER_STATUS_FLOW[i - 1], ORDER_STATUS_FLOW[i]),
      ).toBe(true);
    }
  });
});

describe("captureAmountCents", () => {
  it("captures the full authorized amount", () => {
    expect(captureAmountCents(5000, 5000)).toBe(5000);
    expect(captureAmountCents(6000, 5000)).toBe(5000);
  });

  it("captures the smaller re-quoted amount", () => {
    expect(captureAmountCents(4000, 5000)).toBe(4000);
  });

  it("rejects nonsensical amounts", () => {
    expect(captureAmountCents(0, 5000)).toBeNull();
    expect(captureAmountCents(100, 0)).toBeNull();
  });
});

describe("STAFF_SETTABLE_STATUSES", () => {
  it("offers every status a human can actually move an order to", () => {
    expect(STAFF_SETTABLE_STATUSES).toContain("prepress_check");
    expect(STAFF_SETTABLE_STATUSES).toContain("printing");
    expect(STAFF_SETTABLE_STATUSES).toContain("ready");
    expect(STAFF_SETTABLE_STATUSES).toContain("canceled");
  });

  it("leaves out the states nothing can enter, and the webhook-only ones", () => {
    for (const status of UNREACHABLE_STATUSES) {
      expect(STAFF_SETTABLE_STATUSES).not.toContain(status);
      const reachable = (["awaiting_payment", "paid_on_hold", "proof_sent", "proof_approved",
        "prepress_check", "printing", "ready", "payment_failed", "payment_expired", "canceled"] as const)
        .some((from) => canTransition(from, status));
      expect(reachable).toBe(false);
    }
    expect(STAFF_SETTABLE_STATUSES).not.toContain("payment_failed");
    expect(STAFF_SETTABLE_STATUSES).not.toContain("payment_expired");
  });
});
