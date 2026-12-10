import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { supabaseServiceClient } from "@/lib/supabase/service";

export type ActionOutcome = { error?: string; hostedUrl?: string };

type AdminContext = { supabase: SupabaseClient; actor: string };

// Every action opened with the same two questions -- is the caller an admin, is
// the database reachable -- answered by hand, 19 and 23 times respectively, and
// four of those had the two checks in the wrong order (the service-role client
// was acquired before anyone was authorized). `withAdmin` asks both once, in one
// order, and hands the body what it needs.
//
// The body keeps the validation it owns: an action's own rules still run inside
// the handler, so an unauthorized caller never learns them.
export async function withAdmin(
  handler: (ctx: AdminContext) => Promise<ActionOutcome>,
): Promise<ActionOutcome> {
  const actor = await isSignedInAdmin(true);
  if (!actor) return { error: "Not authorized." };
  const supabase = await supabaseServiceClient();
  if (!supabase) return { error: "Database is not configured." };
  return handler({ supabase, actor: actor.id });
}

// Destructive actions are not desk work. `withAdmin` admits `staff` as well as
// `admin`, so any action that destroys an account or moves money has to ask the
// narrower question itself -- `deleteUserAccount` did not, which let a staff
// login erase a customer's account.
export async function isActingAdmin(ctx: AdminContext): Promise<boolean> {
  const { data } = await ctx.supabase
    .from("profiles")
    .select("role")
    .eq("id", ctx.actor)
    .maybeSingle<{ role: string }>();
  return data?.role === "admin";
}

// Eight actions take a product slug and only need its id. Same three lines each
// time, and the failure message had drifted between "Unknown product." and
// "Product not found." for the same lookup.
export async function productIdBySlug(
  supabase: SupabaseClient,
  slug: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("products")
    .select("id")
    .eq("slug", slug)
    .maybeSingle<{ id: string }>();
  return data?.id ?? null;
}

// The pages that read one product's catalog data. Each write below used to list
// these by hand and the lists had drifted: `updateOptionLabels` refreshed
// `/products/{slug}/order`, `updateProduct` refreshed `/order` and
// `/order/{slug}`, and whichever page a customer had open picked up the change
// only if that action happened to name it. A superset is safe -- revalidatePath
// only marks a page for regeneration -- and it is the same superset every time.
export function revalidateCatalog(slug: string): void {
  for (const path of [
    "/admin/products",
    `/admin/products/${slug}`,
    "/order",
    `/order/${slug}`,
    `/products/${slug}/order`,
    "/",
  ]) {
    revalidatePath(path);
  }
}

// Everything that renders one order's state: the desk, the capacity queue and
// the buyer's two tracking routes.
export function revalidateOrder(orderId: string): void {
  for (const path of [
    "/admin",
    "/admin/capacity",
    `/admin/orders/${orderId}`,
    `/orders/${orderId}`,
    "/account",
  ]) {
    revalidatePath(path);
  }
}

export function revalidateUsers(): void {
  revalidatePath("/admin/users");
}

export function revalidateAssets(): void {
  for (const path of ["/admin/assets", "/samples", "/templates"]) {
    revalidatePath(path);
  }
}

export function revalidateSettings(): void {
  for (const path of ["/admin/settings", "/order"]) {
    revalidatePath(path);
  }
}

