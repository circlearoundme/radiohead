"use client";

import { useState } from "react";
import { canTransition, type OrderStatus } from "@/modules/orders/status";

const ALL_STATUSES: OrderStatus[] = [
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "prepress_check",
  "printing",
  "ready",
];

export function AdminOrderControls({
  orderId,
  status,
}: {
  orderId: string;
  status: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);

  const transitions = ALL_STATUSES.filter((to) =>
    canTransition(status as OrderStatus, to),
  );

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
        <button
          type="button"
          disabled={!proofFile || busy || status !== "paid_on_hold"}
          onClick={uploadProof}
          className="border border-foreground px-4 py-2 transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
        >
          Send proof
        </button>
      </div>

      {status === "proof_sent" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => post(`/api/admin/orders/${orderId}/capture`)}
          className="border border-transparent bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-foreground hover:text-background disabled:opacity-55"
        >
          Capture payment
        </button>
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
              → {to.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      )}

      {message && <p className="text-muted-foreground">{message}</p>}
    </div>
  );
}
