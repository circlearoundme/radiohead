"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [magicSent, setMagicSent] = useState(false);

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
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
      const next = searchParams.get("next") ?? "/account";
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
        {mode === "login" ? "Sign in" : "Create account"}
        <span className="text-accent">.</span>
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === "login"
          ? "Access your order history and live production status."
          : "One account for quotes, orders and tracking."}
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {mode === "signup" && (
          <label className="block">
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
              Name
            </span>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full border border-border bg-surface px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]"
              placeholder="Your name"
            />
          </label>
        )}
        <label className="block">
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Email
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-border bg-surface px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]"
            placeholder="email@example.com"
          />
        </label>
        <label className="block">
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Password
          </span>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full border border-border bg-surface px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]"
            placeholder="••••••••"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="w-full border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-white disabled:opacity-55"
        >
          {busy ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>

      {magicSent && (
        <p className="mt-4 border-l-2 border-accent bg-accent-soft p-3 text-sm">
          Check your inbox for the sign-in link.
        </p>
      )}
      {error && (
        <p className="mt-4 border-l-2 border-red-600 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 space-y-2 text-sm text-muted-foreground">
        <button type="button" onClick={magicLink} disabled={busy || !email} className="inline-block min-h-11 py-2 underline disabled:no-underline disabled:opacity-50">
          Email me a sign-in link instead
        </button>
        <p className="flex min-h-11 items-center">
          {mode === "login" ? (
            <>
              No account yet?{" "}
              <Link href="/signup" className="inline-flex min-h-11 items-center text-accent">
                Create one
              </Link>
            </>
          ) : (
            <>
              Already registered?{" "}
              <Link href="/login" className="inline-flex min-h-11 items-center text-accent">
                Sign in
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
