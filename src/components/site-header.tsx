import Link from "next/link";
import { cn } from "@/lib/utils";
import { AccountLink } from "@/components/account-link";
import { NavDrawer } from "@/components/nav-drawer";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerDict } from "@/i18n/server";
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
  const { dict } = await getServerDict();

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
        {/* Navigation belongs in the bar. It used to live in the drawer at every
            breakpoint, so on a wide screen the header was a logo, an account link
            and a three-bar icon, and the theme toggle and language switcher were
            two settings behind a hamburger. The drawer keeps the small screens,
            where it is the right pattern. */}
        <nav aria-label={dict.header.menu} className="flex items-center gap-3 lg:gap-6">
          <div className="hidden items-center gap-5 lg:flex">
            <Link
              href="/order"
              className="inline-flex min-h-11 items-center text-sm font-medium hover:text-accent-ink"
            >
              {dict.header.products}
            </Link>
            <Link
              href="/orders/demo"
              className="inline-flex min-h-11 items-center text-sm font-medium hover:text-accent-ink"
            >
              {dict.header.trackAnOrder}
            </Link>
          </div>
          {/* Both are settings, and settings do not belong behind a menu on a
              screen with room for them. On a phone they stay in the drawer. */}
          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSwitcher locale={locale} />
            <ThemeToggle />
          </div>
          <span className="hidden items-center gap-5 sm:flex">
            <AccountLink initialSignedIn={signedIn} initialIsAdmin={isAdmin} />
          </span>
          <span className="lg:hidden">
            <NavDrawer
              locale={locale}
              accountProps={{ initialSignedIn: signedIn, initialIsAdmin: isAdmin }}
            />
          </span>
        </nav>
      </div>
    </header>
  );
}
