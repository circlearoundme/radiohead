"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HelpMark } from "@/components/help-mark";
import {
  addProductOption,
  addTier,
  createProduct,
  deleteOrder,
  addProductSupplier,
  deleteProductOption,
  deleteUserAccount,
  deleteTier,
  sendOrderInvoice,
  setOrderDueDate,
  setOrderStatus,
  setOrderTracking,
  updateGroupLabels,
  updateOptionLabels,
  updateOptionModifier,
  updateProduct,
  updateTier,
  removeProductSupplier,
  setUserRole,
} from "@/modules/admin/actions";
import { canTransition, type OrderStatus } from "@/modules/orders/status";
import { useDict } from "@/i18n/context";
import { interpolate } from "@/i18n/format";

const input =
  "w-full border border-border bg-background px-3 py-2 text-sm focus-visible:border-accent";
const label = "font-label text-[11px] uppercase tracking-[0.07em] text-muted-foreground";
const saveBtn =
  "mt-4 border border-transparent bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on disabled:opacity-50";

function Error({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <p className="mt-3 border-l-2 border-danger bg-danger-soft p-3 text-sm text-danger">{msg}</p>;
}

export function ProductCoreForm({
  product,
}: {
  product: {
    slug: string;
    name: string;
    tagline: string;
    description: string;
    taglineLt: string;
    descriptionLt: string;
    basePriceCents: number;
    defaultQuantity: number;
    maxQuantity: number;
    fileHint: string;
    imageUrl: string;
    active: boolean;
  };
}) {
  const [form, setForm] = useState(product);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function save() {
    setSaved(false);
    start(async () => {
      const res = await updateProduct({
        slug: product.slug,
        name: form.name,
        tagline: form.tagline,
        description: form.description,
        taglineLt: form.taglineLt,
        descriptionLt: form.descriptionLt,
        basePriceCents: Math.round(Number(form.basePriceCents) || 0),
        defaultQuantity: Math.max(1, Math.round(Number(form.defaultQuantity) || 1)),
        maxQuantity: Math.max(1, Math.round(Number(form.maxQuantity) || 1)),
        fileHint: form.fileHint,
        imageUrl: form.imageUrl,
        active: form.active,
      });
      setError(res.error ?? null);
      if (!res.error) setSaved(true);
    });
  }

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={label}>Name</p>
          <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <p className={label}>Base price (cents) <HelpMark text="Fallback unit price in cents per piece, used when a quantity has no matching tier. Your day-to-day unit prices live in Tier prices below." /></p>
          <input type="number" className={input} value={form.basePriceCents} onChange={(e) => setForm({ ...form, basePriceCents: Number(e.target.value) })} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>Tagline</p>
          <input className={input} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>Description</p>
          <textarea rows={3} className={input} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>
            Tagline (LT){" "}
            <HelpMark text="Shown to a visitor reading the site in Lithuanian. Leave it empty and the English tagline above is used, so a half-filled catalogue degrades one field at a time." />
          </p>
          <input className={input} value={form.taglineLt} onChange={(e) => setForm({ ...form, taglineLt: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>Description (LT)</p>
          <textarea rows={3} className={input} value={form.descriptionLt} onChange={(e) => setForm({ ...form, descriptionLt: e.target.value })} />
        </div>
        <div>
          <p className={label}>Default quantity <HelpMark text="Quantity the configurator starts with. Pick a tier minimum so the first price shown is a real tier price." /></p>
          <input type="number" className={input} value={form.defaultQuantity} onChange={(e) => setForm({ ...form, defaultQuantity: Number(e.target.value) })} />
        </div>
        <div>
          <p className={label}>Max quantity <HelpMark text="The configurator rejects quantities above this. Keep it at or below the highest tier's max so every allowed quantity has a price." /></p>
          <input type="number" className={input} value={form.maxQuantity} onChange={(e) => setForm({ ...form, maxQuantity: Number(e.target.value) })} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>File hint <HelpMark text="Short guidance shown next to the upload field, e.g. 'One PDF, one page per side.'" /></p>
          <input className={input} value={form.fileHint} onChange={(e) => setForm({ ...form, fileHint: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <p className={label}>Image URL</p>
          <input className={input} value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Active (visible in the catalog)
        </label>
      </div>
      <Error msg={error} />
      {saved && <p className="mt-3 text-sm text-green-700">Saved.</p>}
      <button type="button" className={saveBtn} onClick={save} disabled={pending}>
        {pending ? "Saving..." : "Save product"}
      </button>
    </div>
  );
}

export function OptionRow({
  slug,
  name,
  value,
  optionLabel,
  optionLabelLt,
  priceModifierCents,
}: {
  slug: string;
  name: string;
  value: string;
  optionLabel: string;
  optionLabelLt: string;
  priceModifierCents: number;
}) {
  const [cents, setCents] = useState(priceModifierCents);
  const [labelEn, setLabelEn] = useState(optionLabel);
  const [labelLt, setLabelLt] = useState(optionLabelLt);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [labelPending, labelStart] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="border-b border-border py-2 last:border-b-0">
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <span className="min-w-0 truncate text-sm">
        {optionLabel}
        <span className="ml-2 font-label text-xs text-muted-foreground">{name}/{value}</span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          aria-label={`${optionLabel} modifier in cents`}
          className="w-full max-w-24 border border-border bg-background px-2 py-1 text-sm"
          value={cents}
          onChange={(e) => setCents(Number(e.target.value))}
        />
        <button
          type="button"
          className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
          disabled={pending || cents === priceModifierCents}
          onClick={() =>
            start(async () => {
              const res = await updateOptionModifier({ slug, name, value, priceModifierCents: Math.round(cents) });
              setError(res.error ?? null);
            })
          }
        >
          Save
        </button>
        {error && <span className="text-xs text-danger">{error}</span>}
        <button
          type="button"
          className="min-h-11 border border-danger px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-danger transition-colors hover:bg-danger hover:text-background disabled:opacity-40"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`Remove option ${optionLabel}?`)) return;
            start(async () => {
              const res = await deleteProductOption({ slug, name, value });
              setError(res.error ?? null);
            });
          }}
        >
          Delete
        </button>
      </span>
    </div>
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer font-label text-[11px] uppercase tracking-[0.07em] text-muted-foreground">
        Labels
      </summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="text"
          aria-label={`English label for ${value}`}
          placeholder="label (EN)"
          className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
          value={labelEn}
          onChange={(e) => setLabelEn(e.target.value)}
        />
        <input
          type="text"
          aria-label={`Lithuanian label for ${value}`}
          placeholder="label (LT)"
          className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
          value={labelLt}
          onChange={(e) => setLabelLt(e.target.value)}
        />
        <button
          type="button"
          className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
          disabled={labelPending || (labelEn === optionLabel && labelLt === optionLabelLt)}
          onClick={() =>
            labelStart(async () => {
              const res = await updateOptionLabels({
                slug,
                name,
                value,
                optionLabel: labelEn,
                optionLabelLt: labelLt,
              });
              setLabelError(res.error ?? null);
            })
          }
        >
          Save labels
        </button>
        {labelError && <span className="text-danger">{labelError}</span>}
      </div>
    </details>
    </div>
  );
}

// 0026: the group label is stored on every option of the group, so it is edited
// once here and written to all of them.
export function GroupLabelForm({
  slug,
  name,
  groupLabel,
  groupLabelLt,
}: {
  slug: string;
  name: string;
  groupLabel: string;
  groupLabelLt: string;
}) {
  const [en, setEn] = useState(groupLabel);
  const [lt, setLt] = useState(groupLabelLt);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input
        type="text"
        aria-label={`Group label (EN) for ${name}`}
        placeholder="group label (EN)"
        className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
        value={en}
        onChange={(e) => setEn(e.target.value)}
      />
      <input
        type="text"
        aria-label={`Group label (LT) for ${name}`}
        placeholder="group label (LT)"
        className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
        value={lt}
        onChange={(e) => setLt(e.target.value)}
      />
      <button
        type="button"
        className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
        disabled={pending || (en === groupLabel && lt === groupLabelLt)}
        onClick={() =>
          start(async () => {
            const res = await updateGroupLabels({
              slug,
              name,
              groupLabel: en,
              groupLabelLt: lt,
            });
            setError(res.error ?? null);
          })
        }
      >
        Save group label
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function TierRow({
  slug,
  minQuantity,
  maxQuantity,
  unitPriceCents,
}: {
  slug: string;
  minQuantity: number;
  maxQuantity: number;
  unitPriceCents: number;
}) {
  const [cents, setCents] = useState(unitPriceCents);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border py-2 last:border-b-0">
      <span className="min-w-0 font-label text-sm">
        {minQuantity}–{maxQuantity}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          aria-label={`unit price for tier ${minQuantity} in cents`}
          className="w-full max-w-24 border border-border bg-background px-2 py-1 text-sm"
          value={cents}
          onChange={(e) => setCents(Number(e.target.value))}
        />
        <button
          type="button"
          className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
          disabled={pending || cents === unitPriceCents}
          onClick={() =>
            start(async () => {
              const res = await updateTier({ slug, minQuantity, unitPriceCents: Math.round(cents) });
              setError(res.error ?? null);
            })
          }
        >
          Save
        </button>
        {error && <span className="text-xs text-danger">{error}</span>}
        <button
          type="button"
          className="min-h-11 border border-danger px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-danger transition-colors hover:bg-danger hover:text-background disabled:opacity-40"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`Remove tier ${minQuantity}+?`)) return;
            start(async () => {
              const res = await deleteTier({ slug, minQuantity });
              setError(res.error ?? null);
            });
          }}
        >
          Delete
        </button>
      </span>
    </div>
  );
}

export function AddOptionForm({
  slug,
  name,
  groupLabel,
}: {
  slug: string;
  name: string;
  groupLabel: string;
}) {
  const [value, setValue] = useState("");
  const [optionLabel, setOptionLabel] = useState("");
  const [optionLabelLt, setOptionLabelLt] = useState("");
  const [cents, setCents] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const isNewGroup = name === "";

  const [newName, setNewName] = useState("");
  const [newGroupLabel, setNewGroupLabel] = useState("");
  const [groupLabelLt, setGroupLabelLt] = useState("");

  const effectiveName = isNewGroup ? newName : name;
  const effectiveGroupLabel = isNewGroup
    ? newGroupLabel || newName
    : groupLabel || name;

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
      {isNewGroup && (
        <>
          <input
            type="text"
            aria-label="New group key"
            placeholder="group key, e.g. fixing"
            className="w-full max-w-40 border border-border bg-background px-2 py-1 font-label text-sm"
            value={newName}
            onChange={(e) => setNewName(e.target.value.toLowerCase())}
          />
          <input
            type="text"
            aria-label="New group label"
            placeholder="Group label, e.g. Fixing"
            className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
            value={newGroupLabel}
            onChange={(e) => setNewGroupLabel(e.target.value)}
          />
        </>
      )}
      <input
        type="text"
        aria-label={isNewGroup ? "First value" : "New value"}
        placeholder="value"
        className="w-full max-w-40 border border-border bg-background px-2 py-1 text-sm"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <input
        type="text"
        aria-label="Option label"
        placeholder="label (optional)"
        className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
        value={optionLabel}
        onChange={(e) => setOptionLabel(e.target.value)}
      />
      <input
        type="text"
        aria-label="Option label in Lithuanian"
        placeholder="label (LT, optional)"
        className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
        value={optionLabelLt}
        onChange={(e) => setOptionLabelLt(e.target.value)}
      />
      <input
        type="text"
        aria-label="Group label in Lithuanian"
        placeholder="group label (LT, optional)"
        className="w-full max-w-44 border border-border bg-background px-2 py-1 text-sm"
        value={groupLabelLt}
        onChange={(e) => setGroupLabelLt(e.target.value)}
      />
      <input
        type="number"
        aria-label="Price modifier in cents"
        placeholder="cents"
        className="w-full max-w-24 border border-border bg-background px-2 py-1 text-sm"
        value={cents}
        onChange={(e) => setCents(Number(e.target.value))}
      />
      <button
        type="button"
        className="min-h-11 border border-foreground px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-accent hover:text-accent-ink disabled:opacity-40"
        disabled={pending || !effectiveName.trim() || !value.trim()}
        onClick={() =>
          start(async () => {
            const res = await addProductOption({
              slug,
              name: effectiveName.trim(),
              value: value.trim(),
              priceModifierCents: Math.round(cents),
              groupLabel: effectiveGroupLabel,
              optionLabel,
              groupLabelLt,
              optionLabelLt,
            });
            setError(res.error ?? null);
            if (!res.error) {
              setValue("");
              setOptionLabel("");
              setOptionLabelLt("");
              setGroupLabelLt("");
              setCents(0);
            }
          })
        }
      >
        Add
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function AddTierForm({ slug }: { slug: string }) {
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [cents, setCents] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
      <input
        type="number"
        aria-label="Minimum quantity"
        placeholder="from"
        className="w-full max-w-24 border border-border bg-background px-2 py-1 text-sm"
        value={min}
        onChange={(e) => setMin(e.target.value)}
      />
      <input
        type="number"
        aria-label="Maximum quantity"
        placeholder="to"
        className="w-full max-w-24 border border-border bg-background px-2 py-1 text-sm"
        value={max}
        onChange={(e) => setMax(e.target.value)}
      />
      <input
        type="number"
        aria-label="Unit price in cents"
        placeholder="cents/piece"
        className="w-full max-w-28 border border-border bg-background px-2 py-1 text-sm"
        value={cents}
        onChange={(e) => setCents(e.target.value)}
      />
      <button
        type="button"
        className="min-h-11 border border-foreground px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-accent hover:text-accent-ink disabled:opacity-40"
        disabled={pending || !min || !max || !cents}
        onClick={() =>
          start(async () => {
            const res = await addTier({
              slug,
              minQuantity: Number(min),
              maxQuantity: Number(max),
              unitPriceCents: Number(cents),
            });
            setError(res.error ?? null);
            if (!res.error) {
              setMin("");
              setMax("");
              setCents("");
            }
          })
        }
      >
        Add tier
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function RoleForm({
  profileId,
  role,
}: {
  profileId: string;
  role: string;
}) {
  const { dict } = useDict();
  const [value, setValue] = useState(role);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <span className="flex items-center gap-2">
      <select
        aria-label={dict.admin.users.role}
        className="border border-border bg-background px-2 py-1 text-sm"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="buyer">{dict.admin.roles.buyer}</option>
        <option value="staff">{dict.admin.roles.staff}</option>
        <option value="admin">{dict.admin.roles.admin}</option>
      </select>
      <button
        type="button"
        className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
        disabled={pending || value === role}
        onClick={() =>
          start(async () => {
            const res = await setUserRole({
              profileId,
              role: value as "buyer" | "staff" | "admin",
            });
            setError(res.error ?? null);
          })
        }
      >
        {dict.admin.common.save}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

export function NewProductForm() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    slug: "",
    description: "",
    basePriceCents: "",
    defaultQuantity: "100",
    maxQuantity: "5000",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setError(null);
    start(async () => {
      const res = await createProduct({
        name: form.name,
        slug: form.slug || form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description: form.description,
        basePriceCents: Math.round(Number(form.basePriceCents) || 0),
        defaultQuantity: Math.max(1, Math.round(Number(form.defaultQuantity) || 1)),
        maxQuantity: Math.max(1, Math.round(Number(form.maxQuantity) || 1)),
      });
      if (res.error) setError(res.error);
      else router.push("/admin/products");
    });
  }

  return (
    <div className="grid gap-4">
      <div>
        <p className={label}>Name</p>
        <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div>
        <p className={label}>Slug (URL, optional - derived from the name)</p>
        <input className={input} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={label}>Base price (cents per piece)</p>
          <input type="number" className={input} value={form.basePriceCents} onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })} />
        </div>
        <div>
          <p className={label}>Default quantity</p>
          <input type="number" className={input} value={form.defaultQuantity} onChange={(e) => setForm({ ...form, defaultQuantity: e.target.value })} />
        </div>
        <div>
          <p className={label}>Max quantity</p>
          <input type="number" className={input} value={form.maxQuantity} onChange={(e) => setForm({ ...form, maxQuantity: e.target.value })} />
        </div>
      </div>
      <div>
        <p className={label}>Description</p>
        <textarea rows={3} className={input} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <Error msg={error} />
      <button type="button" className={saveBtn} onClick={save} disabled={pending}>
        {pending ? "Creating..." : "Create product"}
      </button>
    </div>
  );
}

export function TrackingForm({
  orderId,
  trackingNumber,
}: {
  orderId: string;
  trackingNumber: string | null;
}) {
  const { dict } = useDict();
  const [value, setValue] = useState(trackingNumber ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <span className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        aria-label={dict.admin.orderForms.trackingAria}
        placeholder={dict.admin.orderForms.trackingPlaceholder}
        className="w-full min-w-0 border border-border bg-background px-2 py-1 font-label text-sm sm:w-56"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
        disabled={pending || value === (trackingNumber ?? "")}
        onClick={() =>
          start(async () => {
            const res = await setOrderTracking({
              orderId,
              trackingNumber: value,
            });
            setError(res.error ?? null);
          })
        }
      >
        {dict.admin.common.save}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

const MANUAL_STATUSES = [
  "awaiting_payment",
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "received",
  "prepress_check",
  "printing",
  "ready",
  "payment_failed",
  "payment_expired",
  "canceled",
] as const;

export function ManualStatusForm({
  orderId,
  status,
}: {
  orderId: string;
  status: string;
}) {
  const { dict } = useDict();
  const [value, setValue] = useState(status);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Only legal edges are offered; the action enforces the same rule. The
  // current status stays selectable so the control shows where the order is.
  const options = MANUAL_STATUSES.filter(
    (s) => s === status || canTransition(status as OrderStatus, s),
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={dict.admin.orderForms.setStatusAria}
          className="w-full min-w-0 border border-border bg-background px-2 py-1 text-sm sm:w-auto"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          {options.map((s) => (
            <option key={s} value={s}>
              {dict.orders.status[s]}
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label={dict.admin.orderForms.statusNoteAria}
          placeholder={dict.admin.orderForms.statusNotePlaceholder}
          className="min-w-0 flex-1 basis-40 border border-border bg-background px-2 py-1 text-sm"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button
          type="button"
          className="shrink-0 min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
          disabled={pending || value === status}
          onClick={() =>
            start(async () => {
              const res = await setOrderStatus({
                orderId,
                status: value,
                note,
              });
              setError(res.error ?? null);
            })
          }
        >
          {dict.admin.orderForms.setStatusButton}
        </button>
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function DueDateForm({ orderId, dueDate }: { orderId: string; dueDate: string | null }) {
  const { dict } = useDict();
  const [value, setValue] = useState(dueDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <span className="flex flex-wrap items-center gap-2">
      <input
        type="date"
        aria-label={dict.admin.orderForms.dueDateAria}
        className="w-full min-w-0 border border-border bg-background px-2 py-1 text-sm sm:w-auto"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
        disabled={pending || value === (dueDate ?? "")}
        onClick={() =>
          start(async () => {
            const res = await setOrderDueDate({ orderId, dueDate: value });
            setError(res.error ?? null);
          })
        }
      >
        {dict.admin.common.save}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

// Cancelled or never-paid orders can be fully removed; paid orders must stay
// for accounting. Shown only for deletable statuses.
export function DeleteOrderForm({ orderId }: { orderId: string }) {
  const { dict } = useDict();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <button
        type="button"
        className="min-h-11 border border-danger px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-danger transition-colors hover:bg-danger-soft disabled:opacity-40"
        disabled={pending}
        onClick={() => {
          const ok = window.confirm(dict.admin.orderForms.deleteConfirm);
          if (!ok) return;
          start(async () => {
            const res = await deleteOrder({ orderId });
            if (res.error) {
              setError(res.error);
              return;
            }
            router.push("/admin");
          });
        }}
      >
        {pending ? dict.admin.orderForms.deleting : dict.admin.orderForms.deleteOrder}
      </button>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}

// B2B: email a Stripe invoice for an awaiting-payment order. The customer
// pays on Stripe's hosted invoice page (card, SEPA); reminders are automatic.
export function InvoiceForm({ orderId }: { orderId: string }) {
  const { dict } = useDict();
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <button
        type="button"
        className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
        disabled={pending}
        onClick={() => {
          const ok = window.confirm(dict.admin.orderForms.invoiceConfirm);
          if (!ok) return;
          start(async () => {
            const res = await sendOrderInvoice({ orderId });
            setError(res.error ?? null);
            setUrl(res.hostedUrl ?? null);
          });
        }}
      >
        {pending ? dict.admin.orderForms.invoicing : dict.admin.orderForms.invoiceSend}
      </button>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      {url && (
        <p className="mt-2 break-all text-xs">
          <a className="text-accent-ink underline" href={url} target="_blank" rel="noreferrer">
            {dict.admin.orderForms.invoiceOpen}
          </a>
        </p>
      )}
    </div>
  );
}

// GDPR removal of an account, next to the role form in /admin/users. The
// server refuses deletion while the account has orders (accounting keeps
// them) or targets an admin -- this just asks first.
export function RemoveAccountForm({
  profileId,
  email,
  orders,
}: {
  profileId: string;
  email: string;
  orders: number;
}) {
  const { dict } = useDict();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (orders > 0) {
    return (
      <p className="max-w-[26ch] text-xs text-muted-foreground">
        {interpolate(dict.admin.orderForms.accountHasOrders, { orders })}
      </p>
    );
  }

  return (
    <div>
      <button
        type="button"
        className="min-h-11 border border-danger px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-danger transition-colors hover:bg-danger-soft disabled:opacity-40"
        disabled={pending}
        onClick={() => {
          const ok = window.confirm(
            interpolate(dict.admin.orderForms.removeAccountConfirm, { email }),
          );
          if (!ok) return;
          start(async () => {
            const res = await deleteUserAccount({ profileId });
            setError(res.error ?? null);
          });
        }}
      >
        {pending ? dict.admin.orderForms.deleting : dict.admin.orderForms.removeAccount}
      </button>
      {error && <p className="mt-2 max-w-[36ch] text-xs text-danger">{error}</p>}
    </div>
  );
}

// Suppliers: a product can have several. Add by name (existing suppliers
// are reused), with optional contact details.
export function AddSupplierForm({ slug }: { slug: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        aria-label="Supplier name"
        placeholder="Supplier name"
        className="w-full border border-border bg-background px-2 py-1 text-sm sm:max-w-56"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        type="email"
        aria-label="Supplier email"
        placeholder="email (optional)"
        className="w-full border border-border bg-background px-2 py-1 text-sm sm:max-w-56"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        type="text"
        aria-label="Supplier phone"
        placeholder="phone (optional)"
        className="w-full max-w-40 border border-border bg-background px-2 py-1 text-sm"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      <button
        type="button"
        className="min-h-11 border border-foreground px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-accent hover:text-accent-ink disabled:opacity-40"
        disabled={pending || !name.trim()}
        onClick={() =>
          start(async () => {
            const res = await addProductSupplier({
              slug,
              name,
              email: email || undefined,
              phone: phone || undefined,
            });
            setError(res.error ?? null);
            if (!res.error) {
              setName("");
              setEmail("");
              setPhone("");
            }
          })
        }
      >
        Add supplier
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function SupplierRow({
  slug,
  supplier,
}: {
  slug: string;
  supplier: { id: string; name: string; email: string | null; phone: string | null };
}) {
  const [pending, start] = useTransition();

  return (
    <span className="flex flex-wrap items-center gap-2 border-b border-border py-1.5 last:border-b-0">
      <span className="min-w-0 flex-1">
        <span className="block">{supplier.name}</span>
        {(supplier.email || supplier.phone) && (
          <span className="text-xs text-muted-foreground">
            {[supplier.email, supplier.phone].filter(Boolean).join(" · ")}
          </span>
        )}
      </span>
      <button
        type="button"
        className="shrink-0 min-h-11 border border-border px-2 py-1 text-xs uppercase tracking-[0.06em] text-muted-foreground transition-colors hover:border-danger hover:text-danger disabled:opacity-40"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await removeProductSupplier({
              slug,
              supplierId: supplier.id,
            });
            if (res.error) alert(res.error);
          })
        }
      >
        Remove
      </button>
    </span>
  );
}
