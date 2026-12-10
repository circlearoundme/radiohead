"use client";

import { useState, useTransition } from "react";
import { updateSettings } from "@/modules/admin/actions";
import { useDict } from "@/i18n/context";

export function SettingsForm({
  initialMinOrderCents,
}: {
  initialMinOrderCents: number;
}) {
  const { dict } = useDict();
  // EUR input for usability; stored as cents.
  const [value, setValue] = useState((initialMinOrderCents / 100).toFixed(2));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <label className="block">
        <span className="font-label text-[11px] uppercase tracking-[0.07em] text-muted-foreground">
          {dict.admin.settingsForm.minOrderLabel}
        </span>
        <input
          type="number"
          min="0"
          step="0.01"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          className="mt-2 w-40 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
        />
      </label>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const cents = Math.round((Number(value) || 0) * 100);
              const res = await updateSettings({ minOrderCents: cents });
              setError(res.error ?? null);
              setSaved(!res.error);
            })
          }
          className="border border-transparent bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on disabled:opacity-50"
        >
          {pending ? dict.admin.common.saving : dict.admin.common.save}
        </button>
        {saved && (
          <span className="text-sm text-success">{dict.admin.settingsForm.savedNote}</span>
        )}
        {error && <span className="text-sm text-danger">{error}</span>}
      </div>
    </div>
  );
}
