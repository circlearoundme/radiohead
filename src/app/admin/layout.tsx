import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin-nav";
import { SiteHeader } from "@/components/site-header";
import { isSignedInAdminDetailed } from "@/modules/auth/admin";
import { getServerDict } from "@/i18n/server";

// The admin panel follows the same `locale` cookie as the storefront, so a
// Lithuanian operator reads Lithuanian order tables. This used to be a static
// English title with the reasoning that "admin is internal" -- but the person
// reading it is a customer-facing member of staff, and internal is not a
// language. The per-section title lives in each child page, which resolves the
// same dictionary; the template below wraps whatever they return.
export async function generateMetadata() {
  const { dict } = await getServerDict();
  return {
    title: { default: dict.admin.meta.title, template: "%s · Admin · PrintHub" },
    robots: { index: false, follow: false },
  };
}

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
      <AdminNav />
      {children}
    </div>
  );
}
