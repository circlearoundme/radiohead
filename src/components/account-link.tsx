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
  const [isAdmin, setIsAdmin] = useState(Boolean(initialIsAdmin));

  // One effect, one resolve. This used to be two: the second depended on the
  // state the first wrote, so mounting the header cost three auth round-trips
  // (two getUser() calls and a profile read) and the pair could disagree --
  // "signed in" and "admin" came from separate reads of the same session.
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let mounted = true;

    const resolve = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted) return;
      if (!user) {
        setSignedIn(false);
        setIsAdmin(false);
        return;
      }
      setSignedIn(true);
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle<{ role: string }>();
      if (!mounted) return;
      setIsAdmin(profile?.role === "admin" || profile?.role === "staff");
    };

    void resolve();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void resolve();
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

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
