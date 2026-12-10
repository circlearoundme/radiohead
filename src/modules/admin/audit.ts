import { supabaseServiceClient } from "@/lib/supabase/service";

// Append-only trail for actions that change access or destroy data. Best
// effort: an audit write must never break the action it records, so failures
// are logged rather than thrown.
export async function recordAdminAudit(input: {
  actor: string | null;
  action: string;
  target: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  if (!input.actor) return;
  const supabase = await supabaseServiceClient();
  if (!supabase) return;
  const { error } = await supabase.from("admin_audit").insert({
    actor: input.actor,
    action: input.action,
    target: input.target,
    detail: input.detail ?? null,
  });
  if (error) console.error("admin_audit insert failed", error);
}
