"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { canTransition, type OrderStatus } from "@/modules/orders/status";
import { useDict } from "@/i18n/context";
import { interpolate } from "@/i18n/format";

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

// Read by the order list, the capacity queues and the order page, so the chip
// takes its wording from the dictionary like everything else around it. The
// English `ORDER_STATUS_LABELS` map is still used by the control buttons below,
// which are translated in the follow-up forms pass.
export function StatusChip({ status }: { status: string }) {
  const { dict } = useDict();

  return (
    <span
      className={`inline-block px-2.5 py-1 font-label text-[11px] uppercase tracking-[0.06em] ${
        CHIP_COLOR[status] ?? "bg-muted text-muted-foreground"
      }`}
    >
      {dict.orders.status[status as OrderStatus] ?? status.replace(/_/g, " ")}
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
  const router = useRouter();
  const { dict } = useDict();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");
  const [requotedCents, setRequotedCents] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");

  // proof_approved has its own "Approve + capture payment" action; offering it
  // again here read as a status-only move that skips the capture.
  const transitions = ALL_STATUSES.filter(
    (to) => to !== "proof_approved" && canTransition(status as OrderStatus, to),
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
      if (res.ok) {
        setMessage(dict.admin.common.done);
        setMessageTone("ok");
        router.refresh();
      } else {
        setMessage(data.error ?? dict.admin.common.failedAction);
        setMessageTone("error");
      }
    } catch {
      setMessage(dict.admin.common.networkError);
      setMessageTone("error");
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
        setMessage(dict.admin.common.storageMissing);
        setMessageTone("error");
        return;
      }
      await post(`/api/admin/orders/${orderId}/proof`, {
        storageKey: key,
        filename: proofFile.name,
        requotedTotalCents: requotedCents
          ? Math.round(Number(requotedCents))
          : undefined,
      });
      setProofFile(null);
      setRequotedCents("");
      if (fileInput.current) fileInput.current.value = "";
    } catch (err) {
      setMessage(err instanceof Error ? err.message : dict.admin.common.uploadFailed);
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 border border-foreground px-4 py-2 text-sm transition-colors duration-300 hover:border-accent hover:text-accent-ink">
          {proofFile ? dict.admin.orderControls.changeFile : dict.admin.orderControls.chooseFile}
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
            className="sr-only"
          />
        </label>
        {proofFile && (
          <span className="max-w-full truncate font-label text-xs text-accent-ink sm:max-w-56">
            {proofFile.name}
          </span>
        )}
        <input
          type="number"
          aria-label={dict.admin.orderControls.requoteAria}
          placeholder={dict.admin.orderControls.requotePlaceholder}
          value={requotedCents}
          onChange={(e) => setRequotedCents(e.target.value)}
          className="w-full border border-border bg-background px-2 py-1 text-xs sm:w-44"
        />
        <button
          type="button"
          disabled={!proofFile || busy || status !== "paid_on_hold"}
          onClick={uploadProof}
          className="border border-transparent bg-foreground px-4 py-2 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e] disabled:opacity-40"
        >
          {busy ? dict.admin.orderControls.sending : dict.admin.orderControls.sendProof}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        {dict.admin.orderControls.requoteNote}
      </p>

      {status !== "paid_on_hold" && (
        <p className="text-xs text-muted-foreground">
          {interpolate(dict.admin.orderControls.onlyOnHold, {
            status: dict.orders.status[status as OrderStatus] ?? status,
          })}
        </p>
      )}

      {status === "proof_sent" && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => post(`/api/admin/orders/${orderId}/capture`)}
            className="border border-transparent bg-success px-4 py-2 font-semibold text-white transition-colors hover:bg-foreground hover:text-background disabled:opacity-55"
          >
            {dict.admin.orderControls.approveCapture}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setCancelOpen(true)}
            className="border border-danger px-4 py-2 text-danger transition-colors hover:bg-danger hover:text-white disabled:opacity-55"
          >
            {dict.admin.orderControls.decline}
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
              → {dict.orders.status[to]}
            </button>
          ))}
        </div>
      )}

      {cancellable && (
        <div className="border-t border-border pt-4">
          {cancelOpen ? (
            <div className="space-y-2">
              <label className="block text-xs text-muted-foreground">
                {dict.admin.orderControls.cancelReason}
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
                  {dict.admin.orderControls.confirmCancel}
                </button>
                <button
                  type="button"
                  onClick={() => setCancelOpen(false)}
                  className="border border-border px-3 py-1.5 transition-colors hover:border-foreground"
                >
                  {dict.admin.orderControls.keepOrder}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="border border-border px-3 py-1.5 text-muted-foreground transition-colors hover:border-danger hover:text-danger"
            >
              {dict.admin.orderControls.cancelOrder}
            </button>
          )}
        </div>
      )}

      {message && (
        <p
          className={
            messageTone === "error" ? "text-sm text-danger" : "text-sm text-success"
          }
        >
          {message}
        </p>
      )}
    </div>
  );
}
