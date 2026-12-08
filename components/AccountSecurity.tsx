"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordIssue } from "@/lib/password";
import type { CurrentUser } from "@/lib/current-user";
import { Field, LoadingSpinner, SaveForm, value } from "./ShopUI";
import { useShop } from "./ShopProvider";

type Factor = { id: string; friendly_name?: string; status: string };
type Enrollment = { id: string; qr: string; secret: string };
type SecuritySnapshot = { factors: Factor[]; aal: "aal1" | "aal2" };

function explainMfaError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  if (/already exists|friendly name/i.test(message)) {
    return "An authenticator setup already exists. Use the pending setup below, or cancel it before starting a new setup.";
  }
  if (/invalid.*(code|factor)|code.*invalid|verification code/i.test(message)) {
    return "That authenticator code is invalid or expired. Enter the current 6-digit code and try again.";
  }
  if (/not found|factor/i.test(message) && /mfa|factor/i.test(message)) {
    return "The authenticator session is out of date. Refresh Security settings and try again.";
  }
  return message || fallback;
}

async function getSecuritySnapshot(): Promise<SecuritySnapshot | null> {
  const sb = createClient();
  if (!sb) return null;

  const [{ data: factorData, error: factorError }, { data: levelData, error: levelError }] = await Promise.all([
    sb.auth.mfa.listFactors(),
    sb.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (factorError) throw factorError;
  if (levelError) throw levelError;

  return {
    factors: (factorData?.totp || []) as Factor[],
    aal: levelData?.currentLevel === "aal2" ? "aal2" : "aal1",
  };
}

export function AccountSecurity({ user, section = "security" }: { user: CurrentUser; section?: "email" | "security" }) {
  const router = useRouter();
  const [factors, setFactors] = useState<Factor[]>([]);
  const [aal, setAal] = useState(user.aal);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [securityReady, setSecurityReady] = useState(false);

  async function loadSecurity(): Promise<SecuritySnapshot> {
    const snapshot = await getSecuritySnapshot();
    if (!snapshot) throw new Error("The account service is temporarily unavailable.");
    setFactors(snapshot.factors);
    setAal(snapshot.aal);
    setSecurityReady(true);
    return snapshot;
  }

  useEffect(() => {
    if (section !== "security") return;
    let active = true;

    void getSecuritySnapshot().then((snapshot) => {
      if (!active || !snapshot) return;
      setFactors(snapshot.factors);
      setAal(snapshot.aal);
      setSecurityReady(true);
    }).catch((error) => { if (active) setMessage(explainMfaError(error, "Unable to load authenticator details. Refresh this page to try again.")); });

    return () => {
      active = false;
    };
  }, [section]);

  async function beginEnrollment() {
    setBusy(true); setMessage("");
    try {
      const snapshot = await loadSecurity();
      const existingPending = snapshot.factors.find((factor) => factor.status !== "verified");
      if (existingPending) {
        setMessage("An authenticator setup already exists. The pending setup controls are now available below.");
        return;
      }
      const sb = createClient();
      if (!sb) throw new Error("Account security is temporarily unavailable. Please try again shortly.");
      const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Salapang Tailors" });
      if (error) throw error;
      setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (error) {
      if (error instanceof Error && /already exists|friendly name/i.test(error.message)) {
        try { await loadSecurity(); } catch { /* Keep the actionable duplicate-factor message below. */ }
      }
      setMessage(explainMfaError(error, "Unable to start MFA enrollment."));
    }
    finally { setBusy(false); }
  }

  async function verifyFactor(code: string, factorId: string) {
    setBusy(true);
    try {
      const sb = createClient();
      if (!sb) throw new Error("Account security is temporarily unavailable. Please try again shortly.");
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, "") });
      if (error) throw error;
    } finally { setBusy(false); }
  }

  const pendingFactor = factors.find((factor) => factor.status !== "verified");

  return (
    <>
      {section === "email" && <section className="glass card editor">
        <h2>Email address</h2>
        <SaveForm button="Request email change" successMessage="Email change requested. Check your current and new inboxes for any required confirmation links." onSave={async (f) => {
          const email = value(f, "email").toLowerCase();
          if (email === user.email.toLowerCase()) throw new Error("Enter a different email address.");
          const sb = createClient(); if (!sb) throw new Error("Account security is temporarily unavailable. Please try again shortly.");
          const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: `${location.origin}/auth/callback?next=/settings` });
          if (error) throw error;
          setEmailMessage(`Confirmation requested for ${email}. Your current address remains active until the change is confirmed.`);
        }}>
          <Field label="Account email" name="email" type="email" value={user.email} />
          <p className="muted">For your protection, an email confirmation may be required before the new address becomes active.</p>
        </SaveForm>
        {emailMessage && <p role="status">{emailMessage}</p>}
      </section>}

      {section === "security" && <><section className="glass card editor">
        <h2>Password and sessions</h2>
        <SaveForm button="Update password" resetOnSuccess successMessage="Your password has been updated." onSave={async (f) => {
          const password = String(f.get("password") || "");
          const confirmation = String(f.get("confirm_password") || "");
          const issue = passwordIssue(password); if (issue) throw new Error(issue);
          if (password !== confirmation) throw new Error("Passwords do not match.");
          const sb = createClient(); if (!sb) throw new Error("Account security is temporarily unavailable. Please try again shortly.");
          const { error } = await sb.auth.updateUser({ password }); if (error) throw error;
        }}>
          <div className="form-grid">
            <Field label="New password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" />
            <Field label="Confirm new password" name="confirm_password" type="password" minLength={12} maxLength={128} autoComplete="new-password" />
          </div>
          <p className="muted">Use 12+ characters with uppercase, lowercase, a number and a symbol.</p>
        </SaveForm>
        <p className="muted">Sign out on this device and revoke your other sign-in sessions. Existing access tokens may remain valid until they expire.</p>
        <button className="btn btn-danger" disabled={busy} onClick={async () => {
          setBusy(true); setSessionError("");
          try {
            const sb = createClient(); if (!sb) throw new Error("The account service is temporarily unavailable.");
            const { error } = await sb.auth.signOut({ scope: "global" });
            if (error) throw error;
            router.replace("/auth"); router.refresh();
          } catch (error) { setSessionError(error instanceof Error ? error.message : "Unable to sign out. Try again."); }
          finally { setBusy(false); }
        }}>Sign out all sessions</button>
        {sessionError && <p className="field-error" role="alert">{sessionError}</p>}
      </section>

      <section className="glass card editor" id="mfa">
        <h2>Two-factor authentication</h2>
        <p>{factors.some(f => f.status === "verified") ? "An authenticator is enabled for this account." : "Add an authenticator for an extra layer of account protection."} {aal === "aal2" ? <b>This session is verified.</b> : null}</p>
        {user.role === "owner" || user.role === "admin" ? <p className="muted">Two-factor verification is required before sensitive administrator changes.</p> : null}

        {!securityReady && <button className="btn btn-ghost" disabled={busy} onClick={async () => {
          setBusy(true); setMessage("");
          try { await loadSecurity(); }
          catch (error) { setMessage(error instanceof Error ? error.message : "Unable to load security details."); }
          finally { setBusy(false); }
        }}>Load security details</button>}
        {securityReady && !factors.some(f => f.status === "verified") && !pendingFactor && !enrollment && (
          <button className="btn btn-primary" disabled={busy} onClick={() => void beginEnrollment()}>{busy && <LoadingSpinner label="Preparing authenticator" />}<span>{busy ? "Preparing…" : "Enable authenticator"}</span></button>
        )}

        {enrollment && (
          <div className="mfa-enroll">
            <p>Scan this QR code in an authenticator app, or enter the secret manually.</p>
            {/* Supabase returns a data URL/SVG specifically intended for enrollment display. */}
            <Image
              className="mfa-qr"
              src={enrollment.qr.trimEnd()}
              alt="Authenticator enrollment QR code"
              width={220}
              height={220}
              unoptimized
            />
            <code className="secret-code">{enrollment.secret}</code>
            <SaveForm button="Verify and enable" onSave={async (f) => {
              const code = value(f, "code");
              if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit authenticator code.");
              await verifyFactor(code, enrollment.id);
              setEnrollment(null); setMessage("Two-factor authentication is enabled."); await loadSecurity(); router.refresh();
            }}>
              <Field label="6-digit code" name="code" />
            </SaveForm>
            <button className="btn btn-ghost" disabled={busy} onClick={async () => {
              setBusy(true); setMessage("");
              try {
                const sb = createClient(); if (!sb) throw new Error("The account service is temporarily unavailable.");
                const { error } = await sb.auth.mfa.unenroll({ factorId: enrollment.id });
                if (error) throw error;
                setEnrollment(null); await loadSecurity();
              } catch (error) { setMessage(explainMfaError(error, "Unable to cancel enrollment.")); }
              finally { setBusy(false); }
            }}>Cancel enrollment</button>
          </div>
        )}

        {securityReady && pendingFactor && !enrollment && (
          <div className="mfa-pending glass card">
            <b>Authenticator setup is already in progress.</b>
            <p className="muted">Use the code from the authenticator app you started setting up, or cancel this setup and begin again.</p>
            <SaveForm button="Verify and enable" onSave={async (f) => {
              const code = value(f, "pending_code");
              if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit authenticator code.");
              await verifyFactor(code, pendingFactor.id);
              setMessage("Two-factor authentication is enabled."); await loadSecurity(); router.refresh();
            }}>
              <Field label="6-digit code" name="pending_code" />
            </SaveForm>
            <button className="btn btn-ghost" disabled={busy} onClick={async () => {
              setBusy(true); setMessage("");
              try {
                const sb = createClient(); if (!sb) throw new Error("The account service is temporarily unavailable.");
                const { error } = await sb.auth.mfa.unenroll({ factorId: pendingFactor.id });
                if (error) throw error;
                setMessage("Pending authenticator setup cancelled."); await loadSecurity();
              } catch (error) { setMessage(explainMfaError(error, "Unable to cancel enrollment.")); }
              finally { setBusy(false); }
            }}>Cancel pending setup</button>
          </div>
        )}

        {factors.filter(f => f.status === "verified").map((factor) => (
          <div className="mini-row" key={factor.id}>
            <div><b>{factor.friendly_name || "Authenticator"}</b><p>Authenticator ready</p></div>
            {aal !== "aal2" ? (
              <SaveForm button="Verify this session" onSave={async (f) => {
                const code = value(f, "code"); if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit authenticator code.");
                await verifyFactor(code, factor.id); await loadSecurity(); router.refresh();
              }}><Field label="6-digit code" name="code" /></SaveForm>
            ) : (
              <button className="btn btn-danger" disabled={busy} onClick={async () => {
                if (!confirm("Remove this authenticator factor?")) return;
                setBusy(true); setMessage("");
                try {
                  const sb = createClient(); if (!sb) throw new Error("The account service is temporarily unavailable.");
                  const { error } = await sb.auth.mfa.unenroll({ factorId: factor.id });
                  if (error) throw error;
                  setMessage("Authenticator removed."); await loadSecurity(); router.refresh();
                } catch (error) { setMessage(explainMfaError(error, "Unable to remove authenticator.")); }
                finally { setBusy(false); }
              }}>Remove factor</button>
            )}
          </div>
        ))}
        {message && <p role="status">{message}</p>}
      </section></>}
    </>
  );
}

export function InviteUser({ onInvited }: { onInvited: () => Promise<boolean> }) {
  const { user } = useShop();
  return (
    <section className="glass card editor">
      <h2>Invite user</h2>
      <p>Invite a staff member or administrator by email. For security, you may be asked to verify your authenticator first.</p>
      {user.aal !== "aal2" && <p className="field-error">Verify your authenticator in <a href="#security">Security</a> before sending invitations.</p>}
      <SaveForm button="Send invitation" disabled={user.aal !== "aal2"} resetOnSuccess successMessage="Invitation sent. The recipient can follow the email link to set up their account." onSave={async (f) => {
        const response = await fetch("/api/admin/users/invite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            display_name: value(f, "display_name"),
            email: value(f, "email"),
            role: value(f, "role"),
          }),
        });
        const body = await response.json() as { error?: string };
        if (!response.ok) throw new Error(body.error || "Invitation failed.");
        if (!await onInvited()) throw new Error("The invitation was sent, but account records could not be refreshed. Refresh the page to see the new account.");
      }}>
        <div className="form-grid">
          <Field label="Full name" name="display_name" minLength={2} maxLength={120} />
          <Field label="Email" name="email" type="email" maxLength={254} />
          <Field label="Role" name="role" value="staff">
            <option value="staff">Staff / tailor</option>
            <option value="designer">Designer (assigned artwork)</option>
            <option value="admin">Administrator</option>
            <option value="customer">Customer</option>
          </Field>
        </div>
      </SaveForm>
    </section>
  );
}
