// PostgREST resolves with `{ error }` rather than throwing, so a discarded error
// is indistinguishable from success at the call site: the handler carries on,
// answers 200, and the write is simply gone. In the Stripe webhook that failure
// mode is expensive -- the event is already claimed in `processed_events`, so
// Stripe never retries, and an order can sit in `awaiting_payment` while the
// card was authorized.
//
// This tracker is the smallest thing that makes the omission visible: every
// write goes through `write()`, a failure is recorded, and the caller decides
// what to do with `failed` (the webhook releases the claim and answers 503 so
// Stripe retries).
export type WriteError = { message: string; code?: string };

export type WriteTracker = {
  /**
   * Awaits one query builder and records its error. Resolves to true when the
   * write landed. The builder is passed, not a callback: a PostgREST chain is
   * already a thenable, so `write("orders.status", supabase.from(...).update(...))`
   * reads the same as the bare `await` it replaces.
   */
  write: (label: string, run: PromiseLike<{ error: WriteError | null }>) => Promise<boolean>;
  /** Records a failure that is not a query, e.g. "no client at all". */
  fail: (label: string, error?: WriteError) => void;
  /** True once any write has failed. */
  readonly failed: boolean;
  /** Labels of the writes that failed, in order. */
  readonly failures: string[];
};

export function createWriteTracker(
  onFailure: (label: string, error: WriteError) => void = (label, error) => {
    console.error(`db write failed: ${label}`, error);
  },
): WriteTracker {
  const failures: string[] = [];

  return {
    fail(label, error = { message: "not attempted" }) {
      failures.push(label);
      onFailure(label, error);
    },
    get failed() {
      return failures.length > 0;
    },
    get failures() {
      return failures;
    },
    async write(label, run) {
      const { error } = await run;
      if (!error) return true;
      failures.push(label);
      onFailure(label, error);
      return false;
    },
  };
}
