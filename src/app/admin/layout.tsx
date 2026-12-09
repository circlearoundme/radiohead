import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin-nav";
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
      <AdminNav />
      {children}
    </div>
  );
}
