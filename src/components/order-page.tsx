"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import type { Product } from "@/modules/catalog/products";
import { DELIVERY, vatRate, type DeliveryMethod } from "@/modules/pricing/tax";
import { placeOrder } from "@/modules/orders/place-order";
import { saveLocalOrder } from "@/modules/orders/local";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatNumber, formatPrice, interpolate } from "@/i18n/format";
import { useDict } from "@/i18n/context";
import { productName } from "@/i18n/catalog";
import { ArtworkField } from "./order/artwork-field";
import { ArtworkPreview } from "./order/artwork-preview";
import { OrderSummary } from "./order/order-summary";
import { useArtworkPreview } from "./order/use-artwork-preview";
import { useArtworkUpload } from "./order/use-artwork-upload";
import { usePriceEstimate } from "./order/use-price-estimate";
import type { OrderState } from "./order/types";

function RadioChip({
  checked,
  name,
  value,
  onChange,
  children,
}: {
  checked: boolean;
  name: string;
  value: string;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2 border px-4 text-sm transition-colors duration-300",
        checked
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-surface text-foreground hover:border-foreground",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="accent-accent size-3"
      />
      {children}
    </label>
  );
}

// The configurator: choose, price, upload, review, place. The three things that
// are not "state plus markup" live in ./order -- the debounced price, the upload
// state machine, the PDF/image preview -- and the two regions that are big enough
// to read on their own (the artwork field, the sticky summary) are components.
// What stays here is the order being configured and the submit that places it.
export function OrderPage({
  product,
  minOrderCents = 0,
}: {
  product: Product;
  minOrderCents?: number;
}) {
  const { locale, dict } = useDict();
  const router = useRouter();

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const [order, setOrder] = useState<OrderState>({
    size: product.sizes[0]?.value ?? "custom",
    customWidth: "",
    customHeight: "",
    options: {},
    quantity: product.defaultQuantity,
    turnaround: "standard",
    delivery: "pickup",
    vatId: "",
  });

  const missingOptions = product.optionGroups.filter(
    (g) => !order.options[g.name],
  );

  const customSize =
    order.size === "custom"
      ? {
          widthMm: Number(order.customWidth),
          heightMm: Number(order.customHeight),
        }
      : null;

  const customSizeValid =
    order.size !== "custom" ||
    Boolean(
      Number.isFinite(customSize?.widthMm) &&
      customSize &&
      customSize.widthMm >= 1 &&
      customSize.widthMm <= 10000 &&
      customSize.heightMm >= 1 &&
      customSize.heightMm <= 10000,
    );

  const configurationValid =
    missingOptions.length === 0 && customSizeValid && order.quantity >= 1;

  const { estimate, estimateError, pricing } = usePriceEstimate({
    product,
    order,
    customSize,
    enabled: configurationValid,
  });
  const {
    upload,
    uploaded,
    registering,
    uploader,
    fileInput,
    selectedFile,
    onFileSelected,
    removeFile,
  } = useArtworkUpload(dict);
  const {
    previewPdf,
    previewPage,
    setPreviewPage,
    previewUrl,
    previewLoading,
    previewError,
  } = useArtworkPreview(uploaded, selectedFile, dict);

  const shownEstimate = configurationValid ? estimate : null;
  // The minimum-order floor applies to the displayed total exactly like it
  // does on the server at placement.
  const flooredEstimate =
    shownEstimate && minOrderCents > shownEstimate.totalCents
      ? { ...shownEstimate, totalCents: minOrderCents }
      : shownEstimate;

  // What stands between the customer and the order — shown as chips under
  // the greyed-out submit button so it is never a mystery why it is disabled.
  const missingSteps: string[] = missingOptions.map((g) => g.label);
  if (order.size === "custom" && !customSizeValid)
    missingSteps.push(dict.configurator.missingSize);
  if (!uploaded) missingSteps.push(dict.configurator.missingFile);
  if (!termsAccepted) missingSteps.push(dict.configurator.missingTerms);

  async function submitOrder() {
    if (!uploaded || !termsAccepted || !shownEstimate) return;
    setPlacing(true);
    setPlaceError(null);
    const localOrderId = isSupabaseConfigured() ? null : crypto.randomUUID();
    if (localOrderId) {
      saveLocalOrder({
        id: localOrderId,
        productSlug: product.slug,
        productName:
          productName(dict, product.slug, product.name),
        quantity: order.quantity,
        sizeLabel: selectedSizeLabel,
        turnaround: order.turnaround,
        delivery: order.delivery,
        totalCents: shownEstimate.totalCents,
        status: "awaiting_payment",
        createdAt: new Date().toISOString(),
      });
    }
    try {
      const result = await placeOrder({
        product_id: product.slug,
        qty: order.quantity,
        options: order.options,
        customSize: order.size === "custom" ? customSize : null,
        turnaround: order.turnaround,
        delivery: order.delivery,
        vatId: order.vatId || undefined,
        clientOrderId: localOrderId ?? undefined,
        size: order.size === "custom" ? undefined : order.size,
        fileIds: [uploaded.recordId],
        termsAccepted: true,
      });
      if (result?.redirectTo) {
        router.push(result.redirectTo);
        return;
      }
      if (result?.error) setPlaceError(result.error);
    } catch (e) {
      setPlaceError(e instanceof Error ? e.message : "Could not place the order.");
    } finally {
      setPlacing(false);
    }
  }

  const selectedSizeLabel =
    order.size === "custom"
      ? interpolate(dict.configurator.customSizeLabel, {
          width: order.customWidth || "?",
          height: order.customHeight || "?",
        })
      : product.sizes.find((s) => s.value === order.size)?.label ?? "";

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-8">
        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.size}
          </legend>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={dict.configurator.size}>
            {product.sizes.map((s) => (
              <RadioChip
                key={s.value}
                name="size"
                value={s.value}
                checked={order.size === s.value}
                onChange={() => setOrder((o) => ({ ...o, size: s.value }))}
              >
                {s.label}
              </RadioChip>
            ))}
            <RadioChip
              name="size"
              value="custom"
              checked={order.size === "custom"}
              onChange={() => setOrder((o) => ({ ...o, size: "custom" }))}
            >
              {dict.configurator.customSize}
            </RadioChip>
          </div>
          {order.size === "custom" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                max={10000}
                value={order.customWidth}
                onChange={(e) =>
                  setOrder((o) => ({ ...o, customWidth: e.target.value }))
                }
                placeholder={dict.configurator.width}
                className="w-32 border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              />
              <span className="text-muted-foreground">×</span>
              <input
                type="number"
                min={1}
                max={10000}
                value={order.customHeight}
                onChange={(e) =>
                  setOrder((o) => ({ ...o, customHeight: e.target.value }))
                }
                placeholder={dict.configurator.height}
                className="w-32 border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              />
              <p className="w-full text-sm text-muted-foreground">
                {dict.configurator.customHint}
              </p>
            </div>
          )}
        </fieldset>

        {product.optionGroups.map((g) => (
          <fieldset key={g.name}>
            <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {g.label} <span className="text-accent-ink">*</span>
            </legend>
            <div
              className="mt-3 flex flex-wrap gap-2"
              role="radiogroup"
              aria-label={g.label}
            >
              {g.options.map((o) => (
                <RadioChip
                  key={o.value}
                  name={g.name}
                  value={o.value}
                  checked={order.options[g.name] === o.value}
                  onChange={() =>
                    setOrder((s) => ({
                      ...s,
                      options: { ...s.options, [g.name]: o.value },
                    }))
                  }
                >
                  {o.label}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {o.priceModifierCents === 0
                      ? dict.configurator.included
                      : `+ ${formatPrice(o.priceModifierCents, locale)}`}
                  </span>
                </RadioChip>
              ))}
            </div>
          </fieldset>
        ))}

        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.quantity}
          </legend>
          <input
            type="number"
            min={1}
            max={product.maxQuantity}
            value={order.quantity || ""}
            onChange={(e) => {
              if (e.target.value === "") {
                setOrder((o) => ({ ...o, quantity: 0 }));
                return;
              }
              const q = Number(e.target.value);
              if (q >= 0 && q <= product.maxQuantity) {
                setOrder((o) => ({ ...o, quantity: q }));
              }
            }}
            className="mt-3 w-28 border border-border bg-surface px-4 py-2 text-center text-sm focus-visible:outline-none focus-visible:border-accent"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {product.tiers.map((t) => {
              const inTier =
                order.quantity >= t.min &&
                (t.max == null || order.quantity <= t.max);
              return (
              <RadioChip
                key={t.min}
                name="tier"
                value={String(t.min)}
                checked={inTier}
                onChange={() => setOrder((o) => ({ ...o, quantity: t.min }))}
              >
                {t.min}+
                <span className="ml-2 text-xs text-muted-foreground">
                  = {formatPrice(t.unitPriceCents, locale)}{dict.configurator.perUnit}
                </span>
              </RadioChip>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.turnaround}
          </legend>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={dict.configurator.turnaround}>
            {product.turnaround.map((t) => (
              <RadioChip
                key={t}
                name="turnaround"
                value={t}
                checked={order.turnaround === t}
                onChange={() => setOrder((o) => ({ ...o, turnaround: t }))}
              >
                {t === "standard" ? dict.configurator.standard : dict.configurator.express}
              </RadioChip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.delivery}
          </legend>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={dict.configurator.delivery}>
            {(Object.keys(DELIVERY) as DeliveryMethod[]).map((d) => (
              <RadioChip
                key={d}
                name="delivery"
                value={d}
                checked={order.delivery === d}
                onChange={() => setOrder((o) => ({ ...o, delivery: d }))}
              >
                {d === "pickup" ? dict.configurator.pickup : dict.configurator.courier}
                <span className="ml-2 text-xs text-muted-foreground">
                  {DELIVERY[d].feeCents === 0
                    ? dict.configurator.free
                    : `+ ${formatPrice(DELIVERY[d].feeCents, locale)}`}
                </span>
              </RadioChip>
            ))}
          </div>
        </fieldset>

        <ArtworkField
          missingOptions={missingOptions}
          customSizeValid={customSizeValid}
          uploaded={uploaded}
          upload={upload}
          uploader={uploader}
          fileInput={fileInput}
          onFileSelected={onFileSelected}
          removeFile={removeFile}
          dict={dict}
        />

        <ArtworkPreview
          uploaded={uploaded}
          previewPdf={previewPdf}
          previewPage={previewPage}
          setPreviewPage={setPreviewPage}
          previewUrl={previewUrl}
          previewLoading={previewLoading}
          previewError={previewError}
          dict={dict}
        />

        {uploaded && (
          <section className="rounded-card border border-border bg-surface p-6">
            <h3 className="font-display text-2xl font-bold">{dict.configurator.review.title}</h3>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{dict.configurator.review.size}</dt>
                <dd className="text-right">{selectedSizeLabel}</dd>
              </div>
              {product.optionGroups.map((g) => (
                <div key={g.name} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{g.label}</dt>
                  <dd className="text-right">
                    {g.options.find((o) => o.value === order.options[g.name])?.label ?? "—"}
                  </dd>
                </div>
              ))}
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{dict.configurator.quantity}</dt>
                <dd>{formatNumber(order.quantity, locale)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{dict.configurator.review.turnaround}</dt>
                <dd className="capitalize">{order.turnaround === "standard" ? dict.configurator.standard : dict.configurator.express}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{dict.configurator.review.artwork}</dt>
                <dd className="text-right">{uploaded.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{dict.configurator.review.price}</dt>
                <dd className="text-right font-medium">
                  {flooredEstimate ? formatPrice(flooredEstimate.totalCents, locale) : "—"}
                </dd>
              </div>
            </dl>

            {flooredEstimate && (
              <dl className="mt-4 space-y-1 border-t border-border pt-4 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <dt>{dict.configurator.delivery}</dt>
                  <dd>
                    {order.delivery === "courier"
                      ? `${dict.configurator.courier} + ${formatPrice(flooredEstimate.deliveryCents, locale)}`
                      : `${dict.configurator.pickup} · ${dict.configurator.free}`}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>{dict.configurator.net}</dt>
                  <dd>
                    {formatPrice(flooredEstimate.netCents ?? flooredEstimate.totalCents, locale)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>
                    {dict.configurator.vat} ({flooredEstimate.vatRate ?? vatRate()}%)
                  </dt>
                  <dd>{formatPrice(flooredEstimate.vatCents ?? 0, locale)}</dd>
                </div>
              </dl>
            )}

            {flooredEstimate &&
              minOrderCents > (shownEstimate?.totalCents ?? 0) && (
                <p className="mt-4 border-l-2 border-accent bg-accent-soft/60 p-3 text-xs">
                  {interpolate(dict.configurator.minOrderNote, {
                    min: formatPrice(minOrderCents, locale),
                  })}
                </p>
              )}

            <label className="mt-4 block">
              <span className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
                {dict.configurator.vatIdLabel}
              </span>
              <input
                type="text"
                value={order.vatId}
                onChange={(e) =>
                  setOrder((o) => ({ ...o, vatId: e.target.value }))
                }
                placeholder={dict.configurator.vatIdPlaceholder}
                className="mt-2 w-full border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              />
            </label>

            <label className="mt-6 flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-1 size-4 accent-accent"
              />
              <span className="text-muted-foreground">
                {dict.configurator.terms}
              </span>
            </label>

            <button
              type="button"
              onClick={submitOrder}
              disabled={
                missingSteps.length > 0 ||
                placing ||
                registering ||
                pricing ||
                !shownEstimate
              }
              className="mt-6 w-full border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on disabled:opacity-55"
            >
              {registering
                ? dict.configurator.uploading
                : placing || (pricing && !estimate)
                  ? dict.configurator.placing
                  : dict.configurator.placeOrder}
            </button>
            {missingSteps.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="font-label uppercase tracking-[0.06em]">
                  {dict.configurator.stillNeeded}:
                </span>
                {missingSteps.map((step) => (
                  <span
                    key={step}
                    className="rounded-full border border-border px-2.5 py-1"
                  >
                    {step}
                  </span>
                ))}
              </p>
            )}
            {placeError && (
              <p className="mt-3 border-l-2 border-danger bg-danger-soft p-3 text-sm text-danger">
                {placeError}
              </p>
            )}
          </section>
        )}
      </div>

      <OrderSummary
        product={product}
        order={order}
        dict={dict}
        locale={locale}
        selectedSizeLabel={selectedSizeLabel}
        estimate={estimate}
        pricing={pricing}
        shownEstimate={shownEstimate}
        estimateError={estimateError}
      />
    </div>
  );
}
