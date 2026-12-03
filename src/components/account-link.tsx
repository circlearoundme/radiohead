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

  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return setIsAdmin(false);
      supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle<{ role: string }>()
        .then(({ data: profile }) =>
          setIsAdmin(profile?.role === "admin" || profile?.role === "staff"),
        );
    });
  }, [signedIn]);

  const label =
    signedIn === null
      ? dict.header.account
      : signedIn
        ? dict.header.myOrders
        : dict.header.signIn;

  return (
    <>
      {isAdmin && (
        <Link
          href="/admin"
          className="flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.12em] text-accent-ink transition-colors duration-200 hover:text-foreground"
        >
          {dict.header.admin}
        </Link>
      )}
      <Link
        href={signedIn ? "/account" : "/login"}
        className="flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-200 hover:text-foreground"
      >
        {label}
      </Link>
    </>
  );
}
