"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordIssue } from "@/lib/password";
import type { CurrentUser } from "@/lib/current-user";
import { Field, SaveForm, value } from "./ShopUI";

type Factor = { id: string; friendly_name?: string; status: string };
type Enrollment = { id: string; qr: string; secret: string };
type SecuritySnapshot = { factors: Factor[]; aal: "aal1" | "aal2" };

async function getSecuritySnapshot(): Promise<SecuritySnapshot | null> {
  const sb = createClient();
  if (!sb) return null;

  const [{ data: factorData }, { data: levelData }] = await Promise.all([
    sb.auth.mfa.listFactors(),
    sb.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  return {
    factors: (factorData?.totp || []) as Factor[],
    aal: levelData?.currentLevel === "aal2" ? "aal2" : "aal1",
  };
}

export function AccountSecurity({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const [factors, setFactors] = useState<Factor[]>([]);
  const [aal, setAal] = useState(user.aal);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadSecurity() {
    const snapshot = await getSecuritySnapshot();
    if (!snapshot) return;
    setFactors(snapshot.factors);
    setAal(snapshot.aal);
  }

  useEffect(() => {
    let active = true;

    void getSecuritySnapshot().then((snapshot) => {
      if (!active || !snapshot) return;
      setFactors(snapshot.factors);
      setAal(snapshot.aal);
    });

    return () => {
      active = false;
    };
  }, []);

  async function beginEnrollment() {
    setBusy(true); setMessage("");
    try {
      const sb = createClient();
      if (!sb) throw new Error("Supabase authentication is not configured.");
      const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "AtelierOS" });
      if (error) throw error;
      setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to start MFA enrollment."); }
    finally { setBusy(false); }
  }

  async function verifyFactor(code: string, factorId: string) {
    const sb = createClient();
    if (!sb) throw new Error("Supabase authentication is not configured.");
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, "") });
    if (error) throw error;
  }

  return (
    <>
      <section className="glass card editor">
        <h2>Account profile</h2>
        <SaveForm button="Save profile" onSave={async (f) => {
          const sb = createClient(); if (!sb) throw new Error("Supabase authentication is not configured.");
          const display_name = value(f, "display_name");
          const phone = value(f, "phone");
          if (display_name.length < 2) throw new Error("Enter at least 2 characters for your name.");
          const { error } = await sb.from("profiles").update({ display_name, phone }).eq("id", user.id);
          if (error) throw error;
          router.refresh();
        }}>
          <div className="form-grid">
            <Field label="Display name" name="display_name" value={user.name} />
            <Field label="Phone" name="phone" required={false} />
          </div>
        </SaveForm>
        <SaveForm button="Request email change" onSave={async (f) => {
          const email = value(f, "email").toLowerCase();
          const sb = createClient(); if (!sb) throw new Error("Supabase authentication is not configured.");
          const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: `${location.origin}/auth/callback?next=/settings` });
          if (error) throw error;
        }}>
          <Field label="Account email" name="email" type="email" value={user.email} />
          <p className="muted">Supabase may require confirmation from the old and/or new address depending on your Auth settings.</p>
        </SaveForm>
      </section>

      <section className="glass card editor">
        <h2>Password and sessions</h2>
        <SaveForm button="Update password" onSave={async (f) => {
          const password = value(f, "password");
          const issue = passwordIssue(password); if (issue) throw new Error(issue);
          const sb = createClient(); if (!sb) throw new Error("Supabase authentication is not configured.");
          const { error } = await sb.auth.updateUser({ password }); if (error) throw error;
        }}>
          <Field label="New password" name="password" type="password" />
          <p className="muted">Use 12+ characters with uppercase, lowercase, a number and a symbol.</p>
        </SaveForm>
        <button className="btn btn-danger" onClick={async () => {
          const sb = createClient(); if (!sb) return;
          await sb.auth.signOut({ scope: "global" });
          router.replace("/auth"); router.refresh();
        }}>Sign out all sessions</button>
      </section>

      <section className="glass card editor" id="mfa">
        <h2>Two-factor authentication</h2>
        <p>Authenticator-app MFA is {factors.some(f => f.status === "verified") ? "enabled" : "not enabled"}. Current session: <b>{aal.toUpperCase()}</b>.</p>
        {user.role === "owner" || user.role === "admin" ? <p className="muted">MFA verification is required for privileged administrator mutations in connected mode.</p> : null}

        {!factors.some(f => f.status === "verified") && !enrollment && (
          <button className="btn btn-primary" disabled={busy} onClick={() => void beginEnrollment()}>{busy ? "Preparing…" : "Enable authenticator MFA"}</button>
        )}

        {enrollment && (
          <div className="mfa-enroll">
            <p>Scan this QR code in an authenticator app, or enter the secret manually.</p>
            {/* Supabase returns a data URL/SVG specifically intended for enrollment display. */}
            <Image
              className="mfa-qr"
              src={enrollment.qr}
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
              setEnrollment(null); setMessage("MFA enabled."); await loadSecurity(); router.refresh();
            }}>
              <Field label="6-digit code" name="code" />
            </SaveForm>
            <button className="btn btn-ghost" onClick={async () => {
              const sb = createClient(); if (sb) await sb.auth.mfa.unenroll({ factorId: enrollment.id });
              setEnrollment(null); await loadSecurity();
            }}>Cancel enrollment</button>
          </div>
        )}

        {factors.filter(f => f.status === "verified").map((factor) => (
          <div className="mini-row" key={factor.id}>
            <div><b>{factor.friendly_name || "Authenticator"}</b><p>Verified TOTP factor</p></div>
            {aal !== "aal2" ? (
              <SaveForm button="Verify this session" onSave={async (f) => {
                const code = value(f, "code"); if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit authenticator code.");
                await verifyFactor(code, factor.id); await loadSecurity(); router.refresh();
              }}><Field label="6-digit code" name="code" /></SaveForm>
            ) : (
              <button className="btn btn-danger" onClick={async () => {
                if (!confirm("Remove this authenticator factor?")) return;
                const sb = createClient(); if (!sb) return;
                const { error } = await sb.auth.mfa.unenroll({ factorId: factor.id });
                if (error) setMessage(error.message); else { setMessage("Authenticator removed."); await loadSecurity(); router.refresh(); }
              }}>Remove factor</button>
            )}
          </div>
        ))}
        {message && <p role="status">{message}</p>}
      </section>
    </>
  );
}

export function InviteUser({ onInvited }: { onInvited: () => Promise<boolean> }) {
  return (
    <section className="glass card editor">
      <h2>Invite user</h2>
      <p>Owner-only. The invitee receives an email and is assigned the selected application role after the server verifies your AAL2 session.</p>
      <SaveForm button="Send invitation" onSave={async (f) => {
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
        await onInvited();
      }}>
        <div className="form-grid">
          <Field label="Full name" name="display_name" />
          <Field label="Email" name="email" type="email" />
          <Field label="Role" name="role" value="staff">
            <option value="staff">Staff / tailor</option>
            <option value="admin">Administrator</option>
            <option value="customer">Customer</option>
          </Field>
        </div>
      </SaveForm>
    </section>
  );
}
