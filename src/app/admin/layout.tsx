import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { isSignedInAdmin } from "@/modules/auth/admin";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await isSignedInAdmin())) {
    redirect("/login?next=/admin");
  }

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
      {children}
    </div>
  );
}
