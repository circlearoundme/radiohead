"use server";

import { revalidatePath } from "next/cache";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { adminServiceClient } from "./service";

type ActionResult = { error?: string };

export async function updateProduct(input: {
  slug: string;
  name: string;
  tagline: string;
  description: string;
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

  const { error } = await supabase
    .from("profiles")
    .update({ role: input.role })
    .eq("id", input.profileId);

  if (error) return { error: error.message };

  revalidatePath("/admin/users");
  return {};
}
