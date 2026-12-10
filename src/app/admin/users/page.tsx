import Link from "next/link";
import { adminServiceClient } from "@/modules/admin/service";
import { RemoveAccountForm, RoleForm } from "@/components/admin-forms";
import { requireAdmin } from "@/modules/auth/require-admin";
import { formatDate } from "@/i18n/format";

export const metadata = { title: "Users (admin)" };

export default async function AdminUsersPage() {
  await requireAdmin();
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">Users</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          The database is not configured, so there are no users to manage.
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
      <h1 className="font-display text-4xl font-bold tracking-tight">Users</h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {rows.length} registered account{rows.length === 1 ? "" : "s"} · {orderCount ?? 0} order
        {(orderCount ?? 0) === 1 ? "" : "s"} total. Only admins can change roles, and no one can
        change their own.
      </p>
      <div className="mt-8 overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
              <th className="p-4 text-left">Account</th>
              <th className="p-4 text-left">Orders</th>
              <th className="p-4 text-left">Joined</th>
              <th className="p-4 text-left">Role</th>
              <th className="p-4 text-left">Remove</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-b-0">
                <td className="p-4">
                  {u.email ? (
                    <Link href={`/admin/users/${u.id}`} className="hover:text-accent-ink">
                      {u.email}
                    </Link>
                  ) : (
                    <span className="block">(no email)</span>
                  )}
                  {u.fullName && (
                    <span className="text-xs text-muted-foreground">{u.fullName}</span>
                  )}
                </td>
                <td className="p-4">{u.orders}</td>
                <td className="p-4 font-label text-xs">
                  {formatDate(u.createdAt, "en")}
                </td>
                <td className="p-4">
                  <RoleForm profileId={u.id} role={u.role} />
                </td>
                <td className="p-4">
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
