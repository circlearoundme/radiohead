"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { startCheckout } from "@/modules/orders/checkout";
import { approveProof } from "@/modules/orders/approve-proof";
import { useDict } from "@/i18n/context";

export function OrderActions({
  orderId,
  status,
  token,
}: {
  orderId: string;
  status: string;
  token?: string;
}) {
  const { dict } = useDict();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(fn: () => Promise<{ error?: string; redirectTo?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await fn();
      if (result?.redirectTo) {
        router.push(result.redirectTo);
        return;
      }
      if (result?.error) setError(result.error);
    });
  }

  if (status !== "awaiting_payment" && status !== "proof_sent") {
    return null;
  }

  return (
    <div className="mt-8">
      {status === "awaiting_payment" ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => startCheckout(orderId, token))}
          className="border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on disabled:opacity-55"
        >
          {pending ? dict.orders.startingCheckout : dict.orders.payNow}
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => approveProof(orderId, token))}
          className="border border-transparent bg-accent px-6 py-3 font-semibold text-accent-on transition-colors duration-300 hover:bg-foreground hover:text-background disabled:opacity-55"
        >
          {pending ? dict.orders.approving : dict.orders.approve}
        </button>
      )}
      {pending && (
        <Loader2 className="ml-3 inline size-4 animate-spin text-accent-ink" />
      )}
      {error && (
        <p className="mt-3 border-l-2 border-danger bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
