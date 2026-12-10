import Link from "next/link";
import { adminServiceClient } from "@/modules/admin/service";
import { RemoveAccountForm, RoleForm } from "@/components/admin-forms";
import { requireAdmin } from "@/modules/auth/require-admin";
import { formatDate } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";
import { interpolate } from "@/i18n/format";

export default async function AdminUsersPage() {
  await requireAdmin();
  const { locale, dict } = await getServerDict();
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{dict.admin.nav.users}</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {dict.admin.users.dbMissing}
        </p>
      </main>
    );
  }

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, role, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  const { count: orderCount } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true });

  const rows = [] as {
    id: string;
    fullName: string | null;
    role: string;
    email: string | null;
    orders: number;
    createdAt: string;
  }[];

  for (const p of profiles ?? []) {
    const [{ count: myOrders }, { data: user }] = await Promise.all([
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("buyer_id", p.id),
      supabase.auth.admin.getUserById(p.id),
    ]);
    rows.push({
      id: p.id,
      fullName: p.full_name,
      role: p.role,
      email: user?.user?.email ?? null,
      orders: myOrders ?? 0,
      createdAt: p.created_at,
    });
  }

  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{dict.admin.nav.users}</h1>

      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {interpolate(dict.admin.users.summary, {
          accounts: rows.length,
          orders: orderCount ?? 0,
        })}
      </p>

      <div className="mt-8 overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
              <th className="p-3 text-left sm:p-4">{dict.admin.users.account}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.common.orders}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.users.joined}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.users.role}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.users.remove}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-b-0">
                <td className="p-3 sm:p-4">
                  {u.email ? (
                    <Link href={`/admin/users/${u.id}`} className="hover:text-accent-ink">
                      {u.email}
                    </Link>
                  ) : (
                    <span className="block">{dict.admin.users.noEmail}</span>
                  )}
                  {u.fullName && (
                    <span className="text-xs text-muted-foreground">{u.fullName}</span>
                  )}
                </td>
                <td className="p-3 sm:p-4">{u.orders}</td>
                <td className="p-3 font-label text-xs sm:p-4">
                  {formatDate(u.createdAt, locale)}
                </td>
                <td className="p-3 sm:p-4">
                  <RoleForm profileId={u.id} role={u.role} />
                </td>
                <td className="p-3 sm:p-4">
                  <RemoveAccountForm profileId={u.id} email={u.email ?? ""} orders={u.orders} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.users };
}
