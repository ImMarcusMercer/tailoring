"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-redirect";


function MfaChallengePageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const next = useMemo(() => safeNextPath(params.get("next")), [params]);
  const [factorId, setFactorId] = useState("");
  const [message, setMessage] = useState("Loading your authenticator factor…");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const sb = createClient();
      if (!sb) return setMessage("Supabase authentication is not configured.");
      const { data, error } = await sb.auth.mfa.listFactors();
      if (!mounted) return;
      if (error) return setMessage(error.message);
      const factor = data.totp.find((item) => item.status === "verified");
      if (!factor) {
        setMessage("No verified authenticator is enrolled. Continue to Settings to enroll one.");
        return;
      }
      setFactorId(factor.id);
      setMessage("");
    })();
    return () => { mounted = false; };
  }, []);

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") || "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) return setMessage("Enter the 6-digit code from your authenticator app.");
    if (!factorId) return;
    setLoading(true);
    setMessage("");
    try {
      const sb = createClient();
      if (!sb) throw new Error("Supabase authentication is not configured.");
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      router.replace(next);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <div className="brand-mark">A</div>
        <h1>Two-factor verification</h1>
        <p>Enter the current code from your authenticator app.</p>
        <form onSubmit={verify}>
          <label className="input-group">
            <span>6-digit code</span>
            <input name="code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoFocus />
          </label>
          <button className="btn btn-primary" style={{ width: "100%", marginTop: 18 }} disabled={loading || !factorId}>
            {loading ? "Verifying…" : "Verify and continue"}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        {!factorId && <button className="btn btn-ghost" onClick={() => router.replace("/settings")}>Open Settings</button>}
      </section>
    </main>
  );
}

export default function MfaChallengePage() {
  return (
    <Suspense fallback={<main className="auth-shell"><section className="glass auth-card"><p>Loading verification…</p></section></main>}>
      <MfaChallengePageContent />
    </Suspense>
  );
}
