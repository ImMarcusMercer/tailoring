"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordIssue } from "@/lib/password";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password") || "");
    const confirm = String(data.get("confirm") || "");
    const issue = passwordIssue(password);
    if (issue) return setMessage(issue);
    if (password !== confirm) return setMessage("Passwords do not match.");
    setLoading(true);
    setMessage("");
    try {
      const sb = createClient();
      if (!sb) throw new Error("Supabase authentication is not configured.");
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
      setMessage("Password updated. Redirecting…");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Password update failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <div className="brand-mark">A</div>
        <h1>Set a new password</h1>
        <form onSubmit={submit}>
          <label className="input-group"><span>New password</span><input name="password" className="input" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
          <label className="input-group"><span>Confirm password</span><input name="confirm" className="input" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 18 }} disabled={loading}>{loading ? "Updating…" : "Update password"}</button>
        </form>
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
