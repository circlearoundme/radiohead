"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useDict } from "@/i18n/context";

export function AccountLink() {
  const { dict } = useDict();
  const [signedIn, setSignedIn] = useState<boolean | null>(() =>
    isSupabaseConfigured() ? null : false,
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => setSignedIn(Boolean(data.user)));
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      supabase.auth.getUser().then(({ data }) => setSignedIn(Boolean(data.user)));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const label =
    signedIn === null
      ? dict.header.account
      : signedIn
        ? dict.header.myOrders
        : dict.header.signIn;

  return (
    <Link
      href={signedIn ? "/account" : "/login"}
      className="hidden min-h-11 items-center font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-200 hover:text-foreground sm:flex"
    >
      {label}
    </Link>
  );
}
