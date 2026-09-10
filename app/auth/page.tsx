"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-redirect";
import { passwordIssue } from "@/lib/password";


function AuthPageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const next = useMemo(() => safeNextPath(params.get("next")), [params]);
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [message, setMessage] = useState(params.get("error") || "");
  const [loading, setLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    const password = String(data.get("password") || "");
    const displayName = String(data.get("name") || "").trim();

    setMessage("");
    setPasswordError("");
    if (mode === "signup") {
      const issue = passwordIssue(password);
      if (issue) {
        setPasswordError(issue);
        return;
      }
    }

    setLoading(true);
    try {
      const sb = createClient();
      if (!sb) throw new Error("Supabase authentication is not configured.");

      if (mode === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}/auth/callback?next=/auth/update-password`,
        });
        if (error) throw error;
        setMessage("If the address is registered, a password-reset email will arrive shortly.");
        return;
      }

      if (mode === "signup") {
        const { data: result, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
          },
        });
        if (error) throw error;
        if (!result.session) {
          setMessage("Account created. Check your email to confirm the address before signing in.");
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }

      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
        router.replace(`/auth/mfa?next=${encodeURIComponent(next)}`);
      } else {
        router.replace(next);
      }
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <div className="brand-mark">A</div>
        <h1>{mode === "login" ? "Welcome back" : mode === "signup" ? "Create account" : "Reset password"}</h1>
        <p className="muted">
          {mode === "signup"
            ? "New registrations are created as customers. Staff roles are granted only by an owner."
            : mode === "reset"
              ? "We will send a recovery link without revealing whether the address exists."
              : "Sign in to your AtelierOS account."}
        </p>

        <form onSubmit={onSubmit} noValidate>
          {mode === "signup" && (
            <label className="input-group">
              <span>Full name</span>
              <input name="name" className="input" minLength={2} maxLength={120} required autoComplete="name" />
            </label>
          )}
          <label className="input-group">
            <span>Email</span>
            <input name="email" className="input" type="email" maxLength={254} autoComplete="email" required />
          </label>
          {mode !== "reset" && (
            <label className="input-group">
              <span>Password</span>
              <input
                name="password"
                className="input"
                type="password"
                minLength={mode === "signup" ? 12 : undefined}
                maxLength={128}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                aria-describedby={passwordError ? "password-error" : undefined}
                onChange={(e) => mode === "signup" && setPasswordError(passwordIssue(e.target.value) || "")}
                required
              />
              {mode === "signup" && !passwordError && <small>12+ characters with uppercase, lowercase, number and symbol.</small>}
              {passwordError && <small id="password-error" className="field-error">{passwordError}</small>}
            </label>
          )}
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 18 }} disabled={loading}>
            {loading ? "Please wait…" : mode === "login" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </button>
        </form>

        {message && <p role="status" className={message.toLowerCase().includes("failed") || message.toLowerCase().includes("error") ? "field-error" : ""}>{message}</p>}
        <div className="kpi-row editor">
          {mode !== "login" && <button className="btn btn-ghost" onClick={() => { setMode("login"); setMessage(""); }}>Sign in</button>}
          {mode !== "signup" && <button className="btn btn-ghost" onClick={() => { setMode("signup"); setMessage(""); }}>Create account</button>}
          {mode !== "reset" && <button className="btn btn-ghost" onClick={() => { setMode("reset"); setMessage(""); }}>Forgot password</button>}
        </div>
        {process.env.NEXT_PUBLIC_DEMO_MODE === "true" && <Link className="btn btn-ghost" href="/dashboard">Open browser demo</Link>}
      </section>
    </main>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<main className="auth-shell"><section className="glass auth-card"><p>Loading authentication…</p></section></main>}>
      <AuthPageContent />
    </Suspense>
  );
}
