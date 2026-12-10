"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useDict } from "@/i18n/context";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { dict } = useDict();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [magicSent, setMagicSent] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError(
        "Accounts are not configured in this environment. Set the Supabase environment variables to enable sign-in.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) throw error;
        if (data.user && !data.session) {
          setBusy(false);
          setConfirmSent(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
      const rawNext = searchParams.get("next") ?? "/account";
      const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/account";
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function magicLink() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError(
        "Accounts are not configured in this environment. Set the Supabase environment variables to enable sign-in.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/account` },
      });
      if (error) throw error;
      setMagicSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="font-display text-4xl font-bold tracking-tight">
        {mode === "login" ? dict.auth.loginTitle : dict.auth.signupTitle}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === "login" ? dict.auth.loginSub : dict.auth.signupSub}
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {mode === "signup" && (
          <label className="block">
            <span className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {dict.auth.name}
            </span>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full border border-border bg-surface px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]"
              placeholder={dict.auth.namePlaceholder}
            />
          </label>
        )}
        <label className="block">
          <span className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            Email
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-border bg-surface px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]"
            placeholder={dict.auth.emailPlaceholder}
          />
        </label>
        <label className="block">
          <span className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            Password
          </span>
          <input
            type="password"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full border border-border bg-surface px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]"
            placeholder="••••••••"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="w-full border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on disabled:opacity-55"
        >
          {busy ? dict.auth.working : mode === "login" ? dict.auth.signIn : dict.auth.createAccount}
        </button>
      </form>

      {(magicSent || confirmSent) && (
        <p className="mt-4 border-l-2 border-accent bg-accent-soft p-3 text-sm">
          {confirmSent ? dict.auth.confirmSent : dict.auth.magicSent}
        </p>
      )}
      {error && (
        <p className="mt-4 border-l-2 border-danger bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-6 space-y-2 text-sm text-muted-foreground">
        <button type="button" onClick={magicLink} disabled={busy || !email} className="inline-block min-h-11 py-2 underline disabled:no-underline disabled:opacity-50">
          {dict.auth.magicLink}
        </button>
        <p className="flex min-h-11 items-center">
          {mode === "login" ? (
            <>
              {dict.auth.noAccount}{" "}
              <Link href="/signup" className="inline-flex min-h-11 items-center text-accent-ink">
                {dict.auth.createOne}
              </Link>
            </>
          ) : (
            <>
              {dict.auth.alreadyRegistered}{" "}
              <Link href="/login" className="inline-flex min-h-11 items-center text-accent-ink">
                {dict.auth.signInLink}
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
