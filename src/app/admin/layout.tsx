import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { isSignedInAdminDetailed } from "@/modules/auth/admin";
import { getServerDict } from "@/i18n/server";

export const metadata = {
  title: { default: "Admin (PrintHub)", template: "%s (PrintHub)" },
  robots: { index: false, follow: false },
};



export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale } = await getServerDict();
  const adminState = await isSignedInAdminDetailed();
  if (!adminState.ok) {
    redirect(`/login?next=/admin&reason=${adminState.reason}`);
  }

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <nav className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-border font-mono text-xs uppercase tracking-[0.12em]">
        {[
          ["/admin", "Orders"],
          ["/admin/capacity", "Capacity"],
          ["/admin/products", "Products"],
          ["/admin/users", "Users"],
          ["/admin/assets", "Samples & templates"],
          ["/admin/settings", "Settings"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-11 items-center border-b-2 border-transparent pb-1 transition-colors hover:border-accent hover:text-accent-ink"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
