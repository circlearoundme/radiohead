"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useDict } from "@/i18n/context";

export function LogoutButton() {
  const { dict } = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    if (!isSupabaseConfigured()) {
      router.push("/");
      router.refresh();
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className="flex min-h-11 items-center border border-border px-5 font-label text-xs uppercase tracking-[0.07em] text-muted-foreground transition-colors duration-300 hover:border-foreground hover:text-foreground disabled:opacity-50"
    >
      {busy ? dict.auth.working : dict.auth.signOut}
    </button>
  );
}
