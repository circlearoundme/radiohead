"use client";

import { useRef, useState, useTransition } from "react";
import {
  createAsset,
  deleteAsset,
  updateAsset,
} from "@/modules/admin/actions";
import type { Asset } from "@/modules/assets/repo";
import { formatAssetBytes } from "@/modules/assets/repo";
import { useDict } from "@/i18n/context";
import { interpolate } from "@/i18n/format";

const input =
  "w-full max-w-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent";

const label =
  "font-label text-[11px] uppercase tracking-[0.07em] text-muted-foreground";

export function AddAssetForm({ kind }: { kind: "sample" | "template" }) {
  const { dict } = useDict();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function submit() {
    setError(null);
    if (!title.trim()) {
      setError(dict.admin.assetsForm.titleRequired);
      return;
    }
    setBusy(true);
    let uploaded: {
      fileKey: string;
      fileName: string;
      fileSize: number;
    } | null = null;
    try {
      if (file) {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/admin/assets/upload", {
          method: "POST",
          body,
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? dict.admin.common.uploadFailed);
          return;
        }
        uploaded = data;
      }
      start(async () => {
        const res = await createAsset({
          kind,
          title,
          description,
          category,
          fileKey: uploaded?.fileKey ?? null,
          fileName: uploaded?.fileName ?? null,
          fileSize: uploaded?.fileSize ?? null,
          sortOrder: Number(sortOrder) || 0,
        });
        setError(res.error ?? null);
        if (!res.error) {
          setTitle("");
          setDescription("");
          setCategory("");
          setSortOrder("0");
          setFile(null);
          if (fileInput.current) fileInput.current.value = "";
        }
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <p className={label}>{dict.admin.field.title}</p>
        <input
          className={input}
          aria-label={dict.admin.field.title}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            kind === "sample"
              ? dict.admin.assetsForm.titleSamplePlaceholder
              : dict.admin.assetsForm.titleTemplatePlaceholder
          }
        />
      </div>

      <div className="sm:col-span-2">
        <p className={label}>{dict.admin.field.description}</p>
        <textarea
          rows={2}
          className={input}
          aria-label={dict.admin.field.description}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={dict.admin.assetsForm.descriptionPlaceholder}
        />
      </div>

      <div>
        <p className={label}>{dict.admin.field.categoryOptional}</p>
        <input
          className={input}
          aria-label={dict.admin.field.category}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder={dict.admin.assetsForm.categoryPlaceholder}
        />
      </div>

      <div>
        <p className={label}>{dict.admin.field.sortOrderHint}</p>
        <input
          type="number"
          className={input}
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
        />
      </div>

      <div className="sm:col-span-2">
        <p className={label}>{dict.admin.assetsForm.pdf}</p>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-foreground px-4 py-2 text-sm transition-colors duration-300 hover:border-accent hover:text-accent-ink">
          {file ? dict.admin.assetsForm.changeFile : dict.admin.assetsForm.choosePdf}
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf"
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {file && (
          <span className="ml-3 font-label text-xs text-accent-ink">
            {file.name} ({formatAssetBytes(file.size)})
          </span>
        )}
      </div>

      <div className="sm:col-span-2">
        <button
          type="button"
          disabled={busy || pending || !title.trim()}
          onClick={submit}
          className="mt-2 border border-transparent bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e] disabled:opacity-50"
        >
          {busy || pending
            ? dict.admin.common.saving
            : kind === "sample"
              ? dict.admin.assetsForm.addSample
              : dict.admin.assetsForm.addTemplate}
        </button>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </div>
    </div>
  );
}

export function AssetRow({ asset }: { asset: Asset }) {
  const { dict } = useDict();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(asset.title);
  const [description, setDescription] = useState(asset.description ?? "");
  const [category, setCategory] = useState(asset.category ?? "");
  const [sortOrder, setSortOrder] = useState(String(asset.sortOrder));
  const [active, setActive] = useState(asset.active);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="border-b border-border py-3 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="min-w-0 truncate text-sm">
          <span className="mr-2 inline-block bg-muted px-1.5 py-0.5 font-label text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            {asset.kind}
          </span>
          {asset.title}
          {asset.category && (
            <span className="ml-2 font-label text-xs text-muted-foreground">
              {asset.category}
            </span>
          )}
          {!asset.active && (
            <span className="ml-2 font-label text-xs text-danger">
              {dict.admin.assetsForm.inactive}
            </span>
          )}
          {asset.fileName && (
            <span className="ml-2 font-label text-xs text-muted-foreground">
              {formatAssetBytes(asset.fileSize)}
            </span>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="min-h-11 border border-border px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] transition-colors hover:border-foreground disabled:opacity-40"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? dict.admin.common.close : dict.admin.common.edit}
          </button>
          <button
            type="button"
            className="min-h-11 border border-danger px-3 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-danger transition-colors hover:bg-danger hover:text-white disabled:opacity-40"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(interpolate(dict.admin.assetsForm.deleteConfirm, { title: asset.title }))) return;
              start(async () => {
                const res = await deleteAsset({ id: asset.id });
                setError(res.error ?? null);
              });
            }}
          >
            {dict.admin.common.delete}
          </button>
        </span>
      </div>

      {open && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className={label}>{dict.admin.field.title}</p>
            <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <p className={label}>{dict.admin.field.description}</p>
            <textarea
              rows={2}
              className={input}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <p className={label}>{dict.admin.field.category}</p>
            <input className={input} value={category} onChange={(e) => setCategory(e.target.value)} />
          </div>
          <div>
            <p className={label}>{dict.admin.field.sortOrder}</p>
            <input
              type="number"
              className={input}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              className="accent-accent size-3"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            {dict.admin.assetsForm.visible}
          </label>
          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await updateAsset({
                    id: asset.id,
                    title,
                    description,
                    category,
                    sortOrder: Number(sortOrder) || 0,
                    active,
                  });
                  setError(res.error ?? null);
                  if (!res.error) setOpen(false);
                })
              }
              className="border border-foreground px-4 py-2 text-sm transition-colors hover:border-accent hover:text-accent-ink disabled:opacity-40"
            >
              {dict.admin.common.save}
            </button>
            {error && <span className="ml-3 text-xs text-danger">{error}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export function AssetsSearchList({ assets }: { assets: Asset[] }) {
  const { dict } = useDict();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = q
    ? assets.filter((a) =>
        [a.title, a.description ?? "", a.category ?? "", a.kind]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
    : assets;

  return (
    <div>
      <input
        type="search"
        aria-label={dict.admin.assetsForm.searchAria}
        placeholder={dict.admin.assetsForm.searchPlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full max-w-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
      />
      <p className="mt-2 font-label text-xs text-muted-foreground">
        {interpolate(dict.admin.assetsForm.showing, {
          shown: filtered.length,
          total: assets.length,
        })}
        {q
          ? ` ${interpolate(dict.admin.assetsForm.matching, { query: query.trim() })}`
          : ""}
      </p>
      <div className="mt-2">
        {filtered.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground">
            {assets.length === 0
              ? dict.admin.assetsForm.emptyAll
              : dict.admin.assetsForm.emptySearch}
          </p>
        )}
        {filtered.map((a) => (
          <AssetRow key={a.id} asset={a} />
        ))}
      </div>
    </div>
  );
}
