"use client";
import BrandLogo from "@/components/BrandLogo";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-redirect";
import { passwordIssue } from "@/lib/password";
import { LoadingSpinner } from "@/components/ShopUI";

function AuthPageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const next = useMemo(() => safeNextPath(params.get("next")), [params]);
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [message, setMessage] = useState(params.get("error") || "");
  const [loading, setLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  function switchMode(nextMode: "login" | "signup" | "reset") {
    setMode(nextMode);
    setMessage("");
    setPasswordError("");
    setConfirmError("");
    setSignupPassword("");
    setConfirmPassword("");
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    const password = String(data.get("password") || "");
    const confirmation = String(data.get("confirm_password") || "");
    const displayName = String(data.get("name") || "").trim();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setMessage("");
    setPasswordError("");
    setConfirmError("");

    if (mode === "signup") {
      const issue = passwordIssue(password);
      if (issue) {
        setPasswordError(issue);
        return;
      }
      if (password !== confirmation) {
        setConfirmError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      const sb = createClient();
      if (!sb) throw new Error("Sign-in service is temporarily unavailable. Please try again shortly.");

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
          setMessage("Account created. Check your email to confirm your address before signing in.");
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
      const raw = err instanceof Error ? err.message : "We could not complete your request.";
      const friendly = /invalid login credentials/i.test(raw)
        ? "Email or password is incorrect."
        : /email not confirmed/i.test(raw)
          ? "Please confirm your email address before signing in."
          : raw;
      setMessage(friendly);
    } finally {
      setLoading(false);
    }
  }

  const submitText = mode === "login" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link";
  const loadingText = mode === "login" ? "Signing in…" : mode === "signup" ? "Creating account…" : "Sending link…";

  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <BrandLogo />
        <h1>{mode === "login" ? "Welcome back" : mode === "signup" ? "Create account" : "Reset password"}</h1>
        <p className="muted">
          {mode === "signup"
            ? "Create your Quijada Tailors customer account to place and track orders."
            : mode === "reset"
              ? "Enter your email and we’ll send you a secure recovery link."
              : "Sign in to your Quijada Tailors account."}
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
                key={mode}
                name="password"
                aria-label="Password"
                className="input"
                type="password"
                minLength={mode === "signup" ? 12 : undefined}
                maxLength={128}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? "password-error" : mode === "signup" ? "password-help" : undefined}
                value={mode === "signup" ? signupPassword : undefined}
                onChange={mode === "signup" ? (e) => {
                  setSignupPassword(e.target.value);
                  setPasswordError(passwordIssue(e.target.value) || "");
                  if (confirmPassword) setConfirmError(e.target.value === confirmPassword ? "" : "Passwords do not match.");
                } : undefined}
                required
              />
              {mode === "signup" && !passwordError && <small id="password-help">Use 12+ characters with uppercase, lowercase, a number and a symbol.</small>}
              {passwordError && <small id="password-error" className="field-error">{passwordError}</small>}
            </label>
          )}
          {mode === "signup" && (
            <label className="input-group">
              <span>Confirm password</span>
              <input
                name="confirm_password"
                aria-label="Confirm password"
                className="input"
                type="password"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                aria-invalid={confirmError ? true : undefined}
                aria-describedby={confirmError ? "confirm-password-error" : undefined}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setConfirmError(e.target.value && e.target.value !== signupPassword ? "Passwords do not match." : "");
                }}
                required
              />
              {confirmError && <small id="confirm-password-error" className="field-error">{confirmError}</small>}
            </label>
          )}
          <button className="btn btn-primary auth-submit" disabled={loading || (mode === "signup" && Boolean(passwordError || confirmError))}>
            {loading && <LoadingSpinner label={loadingText} />}
            <span>{loading ? loadingText : submitText}</span>
          </button>
          {loading && (
            <div className="submission-progress" role="status" aria-live="polite">
              <span className="submission-progress-bar" aria-hidden="true" />
              <span>Please wait while we finish securely.</span>
            </div>
          )}
        </form>

        {message && <p role="status" className={/incorrect|unavailable|error|failed/i.test(message) ? "field-error" : ""}>{message}</p>}
        <div className="kpi-row editor">
          {mode !== "login" && <button className="btn btn-ghost" onClick={() => switchMode("login")}>Sign in</button>}
          {mode !== "signup" && <button className="btn btn-ghost" onClick={() => switchMode("signup")}>Create account</button>}
          {mode !== "reset" && <button className="btn btn-ghost" onClick={() => switchMode("reset")}>Forgot password</button>}
        </div>
        <p className="editor"><a className="btn btn-ghost" href="/guest">Continue as guest</a></p>
      </section>
    </main>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<main className="auth-shell"><section className="glass auth-card"><div className="page-loading"><LoadingSpinner label="Loading" /><p>Preparing sign in…</p></div></section></main>}>
      <AuthPageContent />
    </Suspense>
  );
}
