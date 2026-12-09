"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useDict } from "@/i18n/context";

export function AccountLink({
  initialSignedIn,
  initialIsAdmin,
  onClick,
}: {
  // Server-rendered session state: correct on the first paint, no pop.
  initialSignedIn?: boolean;
  initialIsAdmin?: boolean;
  onClick?: () => void;
}) {
  const { dict } = useDict();
  const [signedIn, setSignedIn] = useState<boolean | null>(
    initialSignedIn ?? (isSupabaseConfigured() ? null : false),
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

  const [isAdmin, setIsAdmin] = useState(Boolean(initialIsAdmin));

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

  const label = signedIn ? dict.header.myOrders : dict.header.signIn;

  // Unknown auth state renders nothing: the real label appears once when
  // the session resolves, instead of a placeholder flipping in view.
  if (signedIn === null) return null;

  return (
    <>
      {isAdmin && (
        <Link
          href="/admin"
          onClick={onClick}
          className="flex min-h-11 items-center font-display text-sm font-semibold tracking-tight text-accent-ink transition-colors duration-200 hover:text-foreground"
        >
          {dict.header.admin}
        </Link>
      )}
      <Link
        onClick={onClick}
        href={signedIn ? "/account" : "/login"}
        className="flex min-h-11 items-center font-display text-sm font-medium tracking-tight text-foreground transition-colors duration-200 hover:text-accent-ink"
      >
        {label}
      </Link>
    </>
  );
}
