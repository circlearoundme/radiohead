"use server";

import { revalidatePath } from "next/cache";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { adminServiceClient } from "./service";
import { currentAdminId } from "./actor";
import { recordAdminAudit } from "./audit";
import { canTransition, type OrderStatus } from "@/modules/orders/status";
import { approveAndCapture } from "@/modules/orders/approve";

type ActionResult = { error?: string };

export async function updateProduct(input: {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  // 0026: Lithuanian copy, edited next to the English in the same form.
  taglineLt: string;
  descriptionLt: string;
  basePriceCents: number;
  defaultQuantity: number;
  maxQuantity: number;
  fileHint: string;
  imageUrl: string;
  active: boolean;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!input.slug || !input.name.trim()) return { error: "Name is required." };
  if (!Number.isInteger(input.basePriceCents) || input.basePriceCents < 0)
    return { error: "Base price must be a whole number of cents." };
  if (input.defaultQuantity < 1 || input.maxQuantity < 1)
    return { error: "Quantities must be at least 1." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { error } = await supabase
    .from("products")
    .update({
      name: input.name.trim(),
      tagline: input.tagline.trim() || null,
      description: input.description.trim() || null,
      tagline_lt: input.taglineLt.trim() || null,
      description_lt: input.descriptionLt.trim() || null,
      base_price_cents: input.basePriceCents,
      default_quantity: input.defaultQuantity,
      max_quantity: input.maxQuantity,
      file_hint: input.fileHint.trim() || null,
      image_url: input.imageUrl.trim() || null,
      active: input.active,
    })
    .eq("slug", input.slug);

  if (error) return { error: error.message };

  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  revalidatePath("/");
  return {};
}

export async function updateOptionModifier(input: {
  slug: string;
  name: string;
  value: string;
  priceModifierCents: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!Number.isInteger(input.priceModifierCents))
    return { error: "Price modifier must be a whole number of cents." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase
    .from("product_options")
    .update({ price_modifier_cents: input.priceModifierCents })
    .eq("product_id", product.id)
    .eq("name", input.name)
    .eq("value", input.value);

  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  return {};
}

// 0026: the Lithuanian label of one option, and of the group it belongs to. Two
// actions rather than one because they write different rows: an option label is a
// single row, a group label is denormalised across every option in the group and
// has to move together or the storefront picks whichever row came first.
export async function updateOptionLabels(input: {
  slug: string;
  name: string;
  value: string;
  optionLabel: string;
  optionLabelLt: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (input.optionLabel.trim().length > 80 || input.optionLabelLt.trim().length > 80)
    return { error: "A label can be at most 80 characters." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase
    .from("product_options")
    .update({
      option_label: input.optionLabel.trim() || input.value,
      option_label_lt: input.optionLabelLt.trim() || null,
    })
    .eq("product_id", product.id)
    .eq("name", input.name)
    .eq("value", input.value);
  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath(`/products/${input.slug}/order`);
  revalidatePath("/");
  return {};
}

export async function updateGroupLabels(input: {
  slug: string;
  name: string;
  groupLabel: string;
  groupLabelLt: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (input.groupLabel.trim().length > 80 || input.groupLabelLt.trim().length > 80)
    return { error: "A label can be at most 80 characters." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase
    .from("product_options")
    .update({
      group_label: input.groupLabel.trim() || input.name,
      group_label_lt: input.groupLabelLt.trim() || null,
    })
    .eq("product_id", product.id)
    .eq("name", input.name);
  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath(`/products/${input.slug}/order`);
  revalidatePath("/");
  return {};
}

const NAME_RE = /^[a-z0-9-]{1,40}$/;
const VALUE_RE = /^[\w .%&+×÷-]{1,80}$/;

export async function addProductOption(input: {
  slug: string;
  name: string;
  value: string;
  priceModifierCents: number;
  groupLabel: string;
  optionLabel: string;
  groupLabelLt: string;
  optionLabelLt: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!NAME_RE.test(input.name))
    return {
      error: 'Group key: lowercase letters, digits, dashes (e.g. "fixing").',
    };
  if (!VALUE_RE.test(input.value))
    return { error: "Value is required (max 80 characters)." };
  if (!Number.isInteger(input.priceModifierCents))
    return { error: "Modifier must be a whole number of cents." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase.from("product_options").insert({
    product_id: product.id,
    name: input.name,
    value: input.value,
    price_modifier_cents: input.priceModifierCents,
    group_label: input.groupLabel.trim() || input.name,
    option_label: input.optionLabel.trim() || input.value,
    group_label_lt: input.groupLabelLt.trim() || null,
    option_label_lt: input.optionLabelLt.trim() || null,
  });
  if (error)
    return {
      error:
        error.code === "23505"
          ? "This value already exists in the group."
          : error.message,
    };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  return {};
}

export async function deleteProductOption(input: {
  slug: string;
  name: string;
  value: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase
    .from("product_options")
    .delete()
    .eq("product_id", product.id)
    .eq("name", input.name)
    .eq("value", input.value);
  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  return {};
}

export async function addTier(input: {
  slug: string;
  minQuantity: number;
  maxQuantity: number;
  unitPriceCents: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (
    !Number.isInteger(input.minQuantity) ||
    input.minQuantity < 1 ||
    !Number.isInteger(input.maxQuantity) ||
    input.maxQuantity < input.minQuantity
  )
    return { error: "Tier bounds must be positive, max >= min." };
  if (!Number.isInteger(input.unitPriceCents) || input.unitPriceCents < 0)
    return { error: "Unit price must be a whole number of cents." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase.from("pricing_rules").insert({
    product_id: product.id,
    min_quantity: input.minQuantity,
    max_quantity: input.maxQuantity,
    unit_price_cents: input.unitPriceCents,
  });
  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  return {};
}

export async function deleteTier(input: {
  slug: string;
  minQuantity: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase
    .from("pricing_rules")
    .delete()
    .eq("product_id", product.id)
    .eq("min_quantity", input.minQuantity);
  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  return {};
}

export async function updateTier(input: {
  slug: string;
  minQuantity: number;
  unitPriceCents: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!Number.isInteger(input.unitPriceCents) || input.unitPriceCents < 0)
    return { error: "Unit price must be a whole number of cents." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Unknown product." };

  const { error } = await supabase
    .from("pricing_rules")
    .update({ unit_price_cents: input.unitPriceCents })
    .eq("product_id", product.id)
    .eq("min_quantity", input.minQuantity);

  if (error) return { error: error.message };

  revalidatePath(`/admin/products/${input.slug}`);
  revalidatePath("/order");
  revalidatePath(`/order/${input.slug}`);
  return {};
}

export async function setUserRole(input: {
  profileId: string;
  role: "buyer" | "staff" | "admin";
}): Promise<ActionResult> {
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const actor = await isSignedInAdmin(true);
  if (!actor) return { error: "Not authorized." };

  const { data: actorProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", actor.id)
    .maybeSingle();
  if (actorProfile?.role !== "admin")
    return { error: "Only admins can change roles." };
  if (actor.id === input.profileId)
    return { error: "You cannot change your own role." };

  const { data: target } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", input.profileId)
    .maybeSingle();

  const { error } = await supabase
    .from("profiles")
    .update({ role: input.role })
    .eq("id", input.profileId);

  if (error) return { error: error.message };

  await recordAdminAudit({
    actor: actor.id,
    action: "profile.role",
    target: input.profileId,
    detail: { from: target?.role ?? null, to: input.role },
  });

  revalidatePath("/admin/users");
  return {};
}

export async function createProduct(input: {
  name: string;
  slug: string;
  description: string;
  basePriceCents: number;
  defaultQuantity: number;
  maxQuantity: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-");
  if (!input.name.trim() || !slug) return { error: "Name and slug are required." };
  if (!Number.isInteger(input.basePriceCents) || input.basePriceCents < 1)
    return { error: "Base price must be at least 1 cent." };
  if (input.defaultQuantity < 1 || input.maxQuantity < 1)
    return { error: "Quantities must be at least 1." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: existing } = await supabase
    .from("products")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (existing) return { error: "A product with this slug already exists." };

  const { data: product, error } = await supabase
    .from("products")
    .insert({
      slug,
      name: input.name.trim(),
      description: input.description.trim() || null,
      base_price_cents: input.basePriceCents,
      default_quantity: input.defaultQuantity,
      max_quantity: input.maxQuantity,
      active: true,
    })
    .select("id")
    .single();
  if (error || !product) return { error: error?.message ?? "Could not create the product." };

  // Minimal orderable setup: one size option and one pricing tier. Options
  // can be fleshed out from the product edit page afterwards.
  await supabase.from("product_options").insert({
    product_id: product.id,
    name: "size",
    value: "standard",
    price_modifier_cents: 0,
    group_label: "Size",
    option_label: "Standard",
  });
  await supabase.from("pricing_rules").insert({
    product_id: product.id,
    min_quantity: 1,
    max_quantity: input.maxQuantity,
    unit_price_cents: input.basePriceCents,
  });

  revalidatePath("/admin/products");
  revalidatePath("/order");
  return {};
}

export async function setOrderDueDate(input: {
  orderId: string;
  dueDate: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const parsed = /^\d{4}-\d{2}-\d{2}$/.exec(input.dueDate);
  const value = parsed ? input.dueDate : null;
  const { error } = await supabase
    .from("orders")
    .update({ due_date: value })
    .eq("id", input.orderId);
  if (error) return { error: error.message };

  revalidatePath(`/admin/orders/${input.orderId}`);
  revalidatePath("/admin/capacity");
  return {};
}

const VALID_STATUSES = new Set([
  "awaiting_payment",
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "received",
  "prepress_check",
  "proof_approval",
  "printing",
  "ready",
  "payment_failed",
  "payment_expired",
  "canceled",
]);

export async function setOrderStatus(input: {
  orderId: string;
  status: string;
  note: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!VALID_STATUSES.has(input.status))
    return { error: "Unknown status." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: order } = await supabase
    .from("orders")
    .select("status")
    .eq("id", input.orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  const from = order.status as OrderStatus;

  // proof_approved means "paid and cleared for production" -- the same
  // invariant the transition route and approveProof keep. A status override is
  // not a way around the capture.
  if (input.status === "proof_approved") {
    const result = await approveAndCapture(input.orderId, {
      actor: await currentAdminId(),
      manualByStaff: true,
    });
    if (!result.ok) {
      return {
        error: "The payment could not be captured, so the order was not approved.",
      };
    }
    revalidatePath(`/admin/orders/${input.orderId}`);
    revalidatePath("/admin");
    return {};
  }

  // Otherwise the state machine is an invariant, not a suggestion: the
  // override exists to unstick an order along a legal edge (printing -> ready),
  // not to skip prepress or rewind a finished job.
  if (!canTransition(from, input.status as OrderStatus)) {
    return {
      error: `An order cannot move from ${from.replaceAll("_", " ")} to ${input.status.replaceAll("_", " ")}.`,
    };
  }

  const { error } = await supabase
    .from("orders")
    .update({ status: input.status })
    .eq("id", input.orderId);
  if (error) return { error: error.message };

  const actor = await currentAdminId();
  await supabase.from("order_events").insert({
    order_id: input.orderId,
    status: input.status,
    actor,
    note:
      input.note.trim() ||
      `Status manually set from ${from} to ${input.status} by staff.`,
  });

  await recordAdminAudit({
    actor,
    action: "order.status",
    target: input.orderId,
    detail: { from, to: input.status },
  });

  revalidatePath(`/admin/orders/${input.orderId}`);
  revalidatePath("/admin");
  revalidatePath("/admin/capacity");
  revalidatePath(`/orders/${input.orderId}`);
  return {};
}

export async function setOrderTracking(input: {
  orderId: string;
  trackingNumber: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const value = input.trackingNumber.trim() || null;
  const { data: order } = await supabase
    .from("orders")
    .select("status")
    .eq("id", input.orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };

  const { error } = await supabase
    .from("orders")
    .update({ tracking_number: value })
    .eq("id", input.orderId);
  if (error) return { error: error.message };

  const actor = await currentAdminId();
  await supabase.from("order_events").insert({
    order_id: input.orderId,
    status: order.status as string,
    actor,
    note: value
      ? `Tracking number set to ${value} by staff.`
      : "Tracking number cleared by staff.",
  });

  revalidatePath(`/admin/orders/${input.orderId}`);
  revalidatePath(`/orders/${input.orderId}`);
  return {};
}

// Orders that were never paid carry no accounting duty, so they can be
// fully removed (GDPR-friendly). Paid/invoiced orders must be kept.
const DELETABLE_ORDER_STATUSES = new Set([
  "canceled",
  "awaiting_payment",
  "payment_failed",
  "payment_expired",
]);

export async function deleteOrder(input: {
  orderId: string;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: order } = await supabase
    .from("orders")
    .select("status")
    .eq("id", input.orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  if (!DELETABLE_ORDER_STATUSES.has(order.status as string))
    return {
      error:
        "Only canceled or unpaid orders can be deleted. Paid orders must be kept for accounting.",
    };

  // Remove uploaded artwork from storage first (order_files rows cascade).
  const { data: files } = await supabase
    .from("order_files")
    .select("storage_key")
    .eq("order_id", input.orderId);
  if (files && files.length > 0) {
    const paths = files
      .map((f) => f.storage_key)
      .filter((k): k is string => Boolean(k));
    if (paths.length > 0) {
      // Best effort; a missing object must not block the delete.
      await supabase.storage.from("artwork").remove(paths);
    }
  }

  const { error } = await supabase
    .from("orders")
    .delete()
    .eq("id", input.orderId);
  if (error) return { error: error.message };

  await recordAdminAudit({
    actor: await currentAdminId(),
    action: "order.delete",
    target: input.orderId,
    detail: { status: order.status },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/capacity");
  revalidatePath(`/orders/${input.orderId}`);
  revalidatePath("/account");
  return {};
}

// ---- Samples & templates (assets) ----

export async function createAsset(input: {
  kind: "sample" | "template";
  title: string;
  description: string;
  category: string;
  fileKey: string | null;
  fileName: string | null;
  fileSize: number | null;
  sortOrder: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!input.title.trim()) return { error: "A title is required." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { error } = await supabase.from("assets").insert({
    kind: input.kind,
    title: input.title.trim(),
    description: input.description.trim() || null,
    category: input.category.trim() || null,
    file_key: input.fileKey,
    file_name: input.fileName,
    file_size: input.fileSize,
    sort_order: Math.max(0, Math.round(input.sortOrder)) || 0,
    active: true,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/assets");
  revalidatePath("/samples");
  revalidatePath("/templates");
  return {};
}

export async function updateAsset(input: {
  id: string;
  title: string;
  description: string;
  category: string;
  sortOrder: number;
  active: boolean;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { error } = await supabase
    .from("assets")
    .update({
      title: input.title.trim(),
      description: input.description.trim() || null,
      category: input.category.trim() || null,
      sort_order: Math.max(0, Math.round(input.sortOrder)),
      active: input.active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id);
  if (error) return { error: error.message };

  revalidatePath("/admin/assets");
  revalidatePath("/samples");
  revalidatePath("/templates");
  return {};
}

export async function deleteAsset(input: { id: string }): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { error } = await supabase.from("assets").delete().eq("id", input.id);
  if (error) return { error: error.message };

  revalidatePath("/admin/assets");
  revalidatePath("/samples");
  revalidatePath("/templates");
  return {};
}

export async function updateSettings(input: {
  minOrderCents: number;
}): Promise<ActionResult> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  if (!Number.isInteger(input.minOrderCents) || input.minOrderCents < 0)
    return { error: "Minimum must be a whole number of cents (0 or more)." };

  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { error } = await supabase
    .from("app_settings")
    .upsert({
      id: 1,
      min_order_cents: input.minOrderCents,
      updated_at: new Date().toISOString(),
    });
  if (error) return { error: error.message };

  await recordAdminAudit({
    actor: await currentAdminId(),
    action: "settings.update",
    target: "app_settings:1",
    detail: { minOrderCents: input.minOrderCents },
  });

  revalidatePath("/admin/settings");
  revalidatePath("/order");
  return {};
}

// ---- B2B invoicing (Stripe) ----

export async function sendOrderInvoice(input: {
  orderId: string;
}): Promise<{ error?: string; hostedUrl?: string }> {
  if (!(await isSignedInAdmin())) return { error: "Not authorized." };
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, buyer_id, guest_email, total_cents")
    .eq("id", input.orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  if (order.status !== "awaiting_payment")
    return { error: "Only orders awaiting payment can be invoiced." };

  // One invoice per order, ever: refuse if a payments row already exists.
  const { data: existingPayment } = await supabase
    .from("payments")
    .select("id")
    .eq("order_id", input.orderId)
    .maybeSingle();
  if (existingPayment)
    return { error: "This order already has a payment or invoice." };

  let email: string | null = order.guest_email ?? null;
  if (!email && order.buyer_id) {
    const { data } = await supabase.auth.admin.getUserById(order.buyer_id);
    email = data?.user?.email ?? null;
  }
  if (!email)
    return { error: "No customer email on this order; add one first." };

  const { data: item } = await supabase
    .from("order_items")
    .select("quantity, price_breakdown, specs, products(slug, name)")
    .eq("order_id", input.orderId)
    .limit(1)
    .maybeSingle();
  if (!item) return { error: "Order item not found." };

  const { getProductBySlug } = await import("@/modules/catalog/repo");
  const product = await getProductBySlug(
    (item.products as unknown as { slug: string } | null)?.slug ?? "",
  );
  if (!product) return { error: "Product not found." };

  const { createOrderInvoice } = await import("@/modules/payments/gateway");
  const result = await createOrderInvoice({
    orderId: input.orderId,
    email,
    product,
    price: item.price_breakdown as never,
    currency: "EUR",
    specs: (item.specs as Record<string, unknown>) ?? {},
    daysUntilDue: 14,
  });
  if (!result.ok) return { error: result.error };

  const actor = await currentAdminId();
  await supabase.from("payments").insert({
    order_id: input.orderId,
    provider: "stripe_invoice",
    provider_ref: result.invoiceId!,
    amount_cents: order.total_cents,
    status: "invoiced",
  });
  await supabase.from("order_events").insert({
    order_id: input.orderId,
    status: order.status,
    actor,
    note: `Stripe invoice ${result.invoiceId} emailed to ${email} (14-day terms).`,
  });
  await supabase
    .from("orders")
    .update({ payment_status: "invoiced" })
    .eq("id", input.orderId);

  await recordAdminAudit({
    actor,
    action: "order.invoice",
    target: input.orderId,
    detail: { invoiceId: result.invoiceId, email },
  });

  revalidatePath(`/admin/orders/${input.orderId}`);
  return { hostedUrl: result.hostedUrl };
}

// ---- Account removal ----

// GDPR removal of an account. Refused while the account has orders: order
// records must survive for accounting, and the database's foreign key would
// block the cascade anyway -- the guard just turns that into a clear answer.
export async function deleteUserAccount(input: {
  profileId: string;
}): Promise<ActionResult> {
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const actor = await isSignedInAdmin(true);
  if (!actor) return { error: "Not authorized." };
  if (actor.id === input.profileId)
    return { error: "You cannot delete your own account here." };

  const { data: target } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", input.profileId)
    .maybeSingle();
  if (!target) return { error: "Account not found." };
  if (target.role === "admin")
    return {
      error: "Demote this admin to buyer first, then delete the account.",
    };

  const { count } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("buyer_id", input.profileId);
  if ((count ?? 0) > 0)
    return {
      error:
        "This account has orders. The order records must be kept for accounting, so the account cannot be deleted.",
    };

  const { error } = await supabase.auth.admin.deleteUser(input.profileId);
  if (error) return { error: error.message };

  // Post-verify: the auth delete should cascade the profiles row. If it is
  // still there (a production database can miss the cascade), remove it
  // explicitly; if that fails, say so instead of pretending the account is
  // gone.
  const { data: leftover } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", input.profileId)
    .maybeSingle();
  if (leftover) {
    const { error: profileError } = await supabase
      .from("profiles")
      .delete()
      .eq("id", input.profileId);
    if (profileError)
      return {
        error:
          "The login was deleted, but the profile row could not be removed: " +
          profileError.message,
      };
  }

  await recordAdminAudit({
    actor: actor.id,
    action: "user.delete",
    target: input.profileId,
    detail: { role: target.role },
  });

  revalidatePath("/admin/users");
  return {};
}

// ---- Suppliers ----

// A product can have several suppliers. Adding by name reuses an existing
// supplier (unique by name) or creates one, then links it to the product.
export async function addProductSupplier(input: {
  slug: string;
  name: string;
  email?: string;
  phone?: string;
}): Promise<ActionResult> {
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const actor = await isSignedInAdmin(true);
  if (!actor) return { error: "Not authorized." };

  const name = input.name.trim();
  if (!name) return { error: "Supplier name is required." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Product not found." };

  const { data: supplier } = await supabase
    .from("suppliers")
    .upsert(
      {
        name,
        email: input.email?.trim() || null,
        phone: input.phone?.trim() || null,
      },
      { onConflict: "name", ignoreDuplicates: false },
    )
    .select("id")
    .single();
  if (!supplier) return { error: "Could not save the supplier." };

  // ignoreDuplicates: the pair may already be linked.
  const { error } = await supabase
    .from("product_suppliers")
    .upsert(
      { product_id: product.id, supplier_id: supplier.id },
      { onConflict: "product_id,supplier_id", ignoreDuplicates: true },
    );
  if (error) return { error: error.message };

  await recordAdminAudit({
    actor: actor.id,
    action: "product.supplier.add",
    target: input.slug,
    detail: { supplier: name },
  });

  revalidatePath(`/admin/products/${input.slug}`);
  return {};
}

// Removes the link between a product and a supplier; the supplier record
// itself stays (other products may use it).
export async function removeProductSupplier(input: {
  slug: string;
  supplierId: string;
}): Promise<ActionResult> {
  const supabase = await adminServiceClient();
  if (!supabase) return { error: "Database is not configured." };

  const actor = await isSignedInAdmin(true);
  if (!actor) return { error: "Not authorized." };

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!product) return { error: "Product not found." };

  const { error } = await supabase
    .from("product_suppliers")
    .delete()
    .eq("product_id", product.id)
    .eq("supplier_id", input.supplierId);
  if (error) return { error: error.message };

  await recordAdminAudit({
    actor: actor.id,
    action: "product.supplier.remove",
    target: input.slug,
    detail: { supplierId: input.supplierId },
  });

  revalidatePath(`/admin/products/${input.slug}`);
  return {};
}
