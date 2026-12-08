"use client";
import BrandLogo from "@/components/BrandLogo";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-redirect";
import { LoadingSpinner } from "@/components/ShopUI";

function MfaChallengePageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const next = useMemo(() => safeNextPath(params.get("next")), [params]);
  const [factorId, setFactorId] = useState("");
  const [message, setMessage] = useState("Loading your authenticator…");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      const sb = createClient();
      if (!sb) {
        if (mounted) setMessage("Account verification is temporarily unavailable. Please try again shortly.");
        return;
      }
      const { data, error } = await sb.auth.mfa.listFactors();
      if (!mounted) return;
      if (error) {
        setMessage("We could not load your authenticator. Please try again.");
        return;
      }
      const factor = data.totp.find((item) => item.status === "verified");
      if (!factor) {
        setMessage("No authenticator is enabled yet. Open Settings to add one.");
        return;
      }
      setFactorId(factor.id);
      setMessage("");
    });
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
      if (!sb) throw new Error("Account verification is temporarily unavailable. Please try again shortly.");
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      router.replace(next);
      router.refresh();
    } catch {
      setMessage("That code could not be verified. Check the code and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <BrandLogo />
        <h1>Two-factor verification</h1>
        <p>Enter the current code from your authenticator app.</p>
        <form onSubmit={verify}>
          <label className="input-group">
            <span>6-digit code</span>
            <input name="code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoFocus />
          </label>
          <button className="btn btn-primary auth-submit" disabled={loading || !factorId}>
            {loading && <LoadingSpinner label="Verifying" />}
            <span>{loading ? "Verifying…" : "Verify and continue"}</span>
          </button>
          {loading && <div className="submission-progress" role="status"><span className="submission-progress-bar" /><span>Checking your code…</span></div>}
        </form>
        {message && <p role="status">{message}</p>}
        {!factorId && <button className="btn btn-ghost" onClick={() => router.replace("/settings")}>Open Settings</button>}
      </section>
    </main>
  );
}

export default function MfaChallengePage() {
  return (
    <Suspense fallback={<main className="auth-shell"><section className="glass auth-card"><div className="page-loading"><LoadingSpinner label="Loading verification" /><p>Preparing verification…</p></div></section></main>}>
      <MfaChallengePageContent />
    </Suspense>
  );
}
