import Link from "next/link";
import { cn } from "@/lib/utils";
import { AccountLink } from "@/components/account-link";
import { NavDrawer } from "@/components/nav-drawer";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Locale } from "@/i18n/index";

// Server-rendered session state: the account/admin links are correct on the
// first paint (no client-side auth check popping them in) and stay live via
// the auth listener inside AccountLink.
async function sessionState(): Promise<{
  signedIn: boolean;
  isAdmin: boolean;
}> {
  if (!isSupabaseConfigured()) return { signedIn: false, isAdmin: false };
  try {
    const { getSupabaseServerClient } = await import("@/lib/supabase/server");
    const supabase = await getSupabaseServerClient();
    if (!supabase) return { signedIn: false, isAdmin: false };
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { signedIn: false, isAdmin: false };
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle<{ role: string }>();
    return {
      signedIn: true,
      isAdmin: profile?.role === "admin" || profile?.role === "staff",
    };
  } catch {
    return { signedIn: false, isAdmin: false };
  }
}

export async function SiteHeader({
  locale,
  className,
}: {
  locale: Locale;
  className?: string;
}) {
  const { signedIn, isAdmin } = await sessionState();

  return (
    <header
      className={cn(
        "sticky top-0 z-50 -mx-5 border-b border-border bg-background/80 px-5 backdrop-blur-xl",
        className,
      )}
    >
      <div className="flex h-[68px] items-center justify-between gap-4">
        <Link
          href="/"
          className="flex min-h-11 items-center font-display text-lg font-bold tracking-tight"
        >
          Print<span className="text-accent-ink">Hub</span>
        </Link>
        <nav className="flex items-center gap-5 lg:gap-7">
          {/* All navigation lives in the drawer (every breakpoint); the
              account link also stays in the bar on desktop. Both use the
              server-known session state. */}
          <span className="hidden items-center gap-5 sm:flex">
            <AccountLink initialSignedIn={signedIn} initialIsAdmin={isAdmin} />
          </span>
          <NavDrawer
            locale={locale}
            accountProps={{ initialSignedIn: signedIn, initialIsAdmin: isAdmin }}
          />
        </nav>
      </div>
    </header>
  );
}
