"use client";

import { useState } from "react";
import {
  ORDER_STATUS_LABELS,
  canTransition,
  type OrderStatus,
} from "@/modules/orders/status";

const ALL_STATUSES: OrderStatus[] = [
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "prepress_check",
  "printing",
  "ready",
];

const CHIP_COLOR: Record<string, string> = {
  awaiting_payment: "bg-warning-soft text-warning",
  paid_on_hold: "bg-info-soft text-info",
  proof_sent: "bg-violet-soft text-violet",
  proof_approved: "bg-violet-soft text-violet",
  prepress_check: "bg-accent-soft text-accent-ink",
  printing: "bg-accent-soft text-accent-ink",
  ready: "bg-success-soft text-success",
  payment_failed: "bg-danger-soft text-danger",
  payment_expired: "bg-warning-soft text-warning",
  canceled: "bg-muted text-muted-foreground",
};

export function StatusChip({ status }: { status: string }) {
  return (
    <span
      className={`inline-block px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] ${
        CHIP_COLOR[status] ?? "bg-muted text-muted-foreground"
      }`}
    >
      {ORDER_STATUS_LABELS[status as OrderStatus] ?? status.replace(/_/g, " ")}
    </span>
  );
}

export function AdminOrderControls({
  orderId,
  status,
}: {
  orderId: string;
  status: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [requotedCents, setRequotedCents] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");

  const transitions = ALL_STATUSES.filter((to) =>
    canTransition(status as OrderStatus, to),
  );
  const cancellable = canTransition(status as OrderStatus, "canceled");

  async function post(path: string, body?: unknown) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      setMessage(res.ok ? "Done." : (data.error ?? "Failed."));
    } catch {
      setMessage("Failed.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadProof() {
    if (!proofFile) return;
    setBusy(true);
    setMessage(null);
    try {
      const { uploadOrderFile } = await import("@/modules/files/upload");
      const key = await uploadOrderFile(proofFile);
      if (!key) {
        setMessage("Storage is not configured.");
        return;
      }
      await post(`/api/admin/orders/${orderId}/proof`, {
        storageKey: key,
        filename: proofFile.name,
        requotedTotalCents: requotedCents
          ? Math.round(Number(requotedCents))
          : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
          className="max-w-56 text-xs"
        />
        <input
          type="number"
          aria-label="Re-quoted total in cents (optional)"
          placeholder="Re-quote (cents, optional)"
          value={requotedCents}
          onChange={(e) => setRequotedCents(e.target.value)}
          className="w-44 border border-border bg-background px-2 py-1 text-xs"
        />
        <button
          type="button"
          disabled={!proofFile || busy || status !== "paid_on_hold"}
          onClick={uploadProof}
          className="border border-foreground px-4 py-2 transition-colors hover:border-accent hover:text-accent-ink disabled:opacity-40"
        >
          Send proof
        </button>
      </div>

      {status === "proof_sent" && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => post(`/api/admin/orders/${orderId}/transition`, { to: "proof_approved" })}
            className="border border-transparent bg-success px-4 py-2 font-semibold text-white transition-colors hover:bg-foreground hover:text-background disabled:opacity-55"
          >
            Approve proof
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => post(`/api/admin/orders/${orderId}/capture`)}
            className="border border-transparent bg-accent px-4 py-2 font-semibold text-[#14120e] transition-colors hover:bg-foreground hover:text-background disabled:opacity-55"
          >
            Approve + capture payment
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setCancelOpen(true)}
            className="border border-danger px-4 py-2 text-danger transition-colors hover:bg-danger hover:text-white disabled:opacity-55"
          >
            Decline
          </button>
        </div>
      )}

      {transitions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {transitions.map((to) => (
            <button
              key={to}
              type="button"
              disabled={busy}
              onClick={() => post(`/api/admin/orders/${orderId}/transition`, { to })}
              className="border border-border px-3 py-1.5 transition-colors hover:border-foreground disabled:opacity-40"
            >
              → {ORDER_STATUS_LABELS[to]}
            </button>
          ))}
        </div>
      )}

      {cancellable && (
        <div className="border-t border-border pt-4">
          {cancelOpen ? (
            <div className="space-y-2">
              <label className="block text-xs text-muted-foreground">
                Why is this order canceled?
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full max-w-md border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || reason.trim().length < 3}
                  onClick={() =>
                    post(`/api/admin/orders/${orderId}/transition`, {
                      to: "canceled",
                      reason: reason.trim(),
                    })
                  }
                  className="border border-danger px-3 py-1.5 text-danger transition-colors hover:bg-danger hover:text-white disabled:opacity-40"
                >
                  Confirm cancel
                </button>
                <button
                  type="button"
                  onClick={() => setCancelOpen(false)}
                  className="border border-border px-3 py-1.5 transition-colors hover:border-foreground"
                >
                  Keep order
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="border border-border px-3 py-1.5 text-muted-foreground transition-colors hover:border-danger hover:text-danger"
            >
              Cancel order…
            </button>
          )}
        </div>
      )}

      {message && <p className="text-muted-foreground">{message}</p>}
    </div>
  );
}
