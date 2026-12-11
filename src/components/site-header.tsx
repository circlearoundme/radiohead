import Link from "next/link";
import { cn } from "@/lib/utils";
import { NavDrawer } from "@/components/nav-drawer";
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
        {/* Two destinations live in the bar and everything else lives behind the
            button: start an order, the account links, the theme toggle and the
            language switcher. The bar's job on a shop this narrow is to offer the
            two things a customer comes back for (the catalog and the state of an
            order) and then stay quiet, and the settings are chosen once. This is
            one component with one set of behaviours -- Escape, focus returned to
            the button, `inert` while closed -- instead of a second copy of the
            settings in the bar. */}
        <nav aria-label={dict.header.menu} className="flex items-center gap-3 sm:gap-5">
          <div className="hidden items-center gap-5 sm:flex">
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
          <NavDrawer
            locale={locale}
            accountProps={{ initialSignedIn: signedIn, initialIsAdmin: isAdmin }}
          />
        </nav>
      </div>
    </header>
  );
}
