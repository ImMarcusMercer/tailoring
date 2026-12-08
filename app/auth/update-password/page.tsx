"use client";
import BrandLogo from "@/components/BrandLogo";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordIssue } from "@/lib/password";
import { LoadingSpinner } from "@/components/ShopUI";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const data = new FormData(form);
    const password = String(data.get("password") || "");
    const confirm = String(data.get("confirm") || "");
    const issue = passwordIssue(password);
    if (issue) return setMessage(issue);
    if (password !== confirm) return setMessage("Passwords do not match.");
    setLoading(true);
    setMessage("");
    try {
      const sb = createClient();
      if (!sb) throw new Error("Account security is temporarily unavailable. Please try again shortly.");
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
      setMessage("Password updated. Redirecting…");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "We could not update your password. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <BrandLogo />
        <h1>Set a new password</h1>
        <p>Choose a strong password you have not used for this account before.</p>
        <form onSubmit={submit}>
          <label className="input-group"><span>New password</span><input name="password" className="input" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
          <label className="input-group"><span>Confirm password</span><input name="confirm" className="input" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
          <button className="btn btn-primary auth-submit" disabled={loading}>
            {loading && <LoadingSpinner label="Updating password" />}
            <span>{loading ? "Updating…" : "Update password"}</span>
          </button>
          {loading && <div className="submission-progress" role="status"><span className="submission-progress-bar" /><span>Saving your new password…</span></div>}
        </form>
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
