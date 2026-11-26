"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { defaultPreferences, initials, preferencesSchema, readPreferences, type Preferences } from "@/lib/account";
import { useShop } from "./ShopProvider";
import { Field, SaveForm, value } from "./ShopUI";

const preferenceEvent = "salapang-preferences-changed";
const PreferencesContext = createContext<{ preferences: Preferences; save: (value: Preferences) => void } | null>(null);
const serverSnapshot = () => null;

export function AccountPreferences({ children }: { children: ReactNode }) {
  const { user } = useShop();
  const key = `salapang-preferences:${user.id}`;
  const subscribe = useCallback((notify: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) notify(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(preferenceEvent, notify);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener(preferenceEvent, notify); };
  }, [key]);
  const snapshot = useCallback(() => { try { return localStorage.getItem(key); } catch { return null; } }, [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const preferences = useMemo(() => readPreferences(raw), [raw]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = preferences.density;
    root.dataset.motion = preferences.motion;
    root.dataset.contrast = preferences.contrast;
    return () => { delete root.dataset.density; delete root.dataset.motion; delete root.dataset.contrast; };
  }, [preferences]);
  function save(input: Preferences) {
    const parsed = preferencesSchema.parse(input);
    try { localStorage.setItem(key, JSON.stringify(parsed)); }
    catch { throw new Error("Browser storage is unavailable. Your preferences could not be saved."); }
    window.dispatchEvent(new Event(preferenceEvent));
  }
  return <PreferencesContext.Provider value={{ preferences, save }}>{children}</PreferencesContext.Provider>;
}

export function ProfileSettings() {
  const { user, updateProfile } = useShop();
  return <section className="glass card editor" aria-labelledby="profile-heading">
    <div className="account-heading"><span className="account-avatar" aria-hidden="true">{initials(user.name)}</span><div><h2 id="profile-heading">Personal details</h2><p className="muted">Your name and contact number for your account.</p></div></div>
    <SaveForm button="Save profile" successMessage="Your profile has been updated." onSave={async form => {
      await updateProfile({ display_name: value(form, "display_name"), phone: value(form, "phone") });
    }}>
      <div className="form-grid">
        <Field label="Display name" name="display_name" value={user.name} minLength={2} maxLength={120} autoComplete="name" />
        <Field label="Phone" name="phone" type="tel" value={user.phone} required={false} maxLength={40} autoComplete="tel" />
      </div>
    </SaveForm>
    <dl className="account-facts"><div><dt>Email</dt><dd>{user.email || "Not provided"}</dd></div><div><dt>Account role</dt><dd>{user.role}</dd></div></dl>
    {user.demo && <p className="muted">Demo profile changes are saved in this browser. Email, password, and authenticator changes require a connected account.</p>}
  </section>;
}

export function PreferenceSettings() {
  const context = useContext(PreferencesContext);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  if (!context) return null;
  const { preferences, save } = context;
  function update(next: Preferences) {
    setMessage(""); setError("");
    try { save(next); setMessage("Preferences saved on this browser."); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to save preferences."); }
  }
  return <section className="glass card editor" aria-labelledby="preferences-heading">
    <h2 id="preferences-heading">Display & accessibility</h2>
    <p className="muted">Preferences apply to this account on this browser and save automatically.</p>
    <div className="form-grid">
      <label className="input-group"><span>Layout density</span><select aria-label="Layout density" className="select" value={preferences.density} onChange={event => update({ ...preferences, density: event.target.value as Preferences["density"] })}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
      <label className="input-group"><span>Motion</span><select aria-label="Motion" className="select" value={preferences.motion} onChange={event => update({ ...preferences, motion: event.target.value as Preferences["motion"] })}><option value="system">Follow device preference</option><option value="reduced">Reduce animations</option></select></label>
      <label className="input-group"><span>Contrast</span><select aria-label="Contrast" className="select" value={preferences.contrast} onChange={event => update({ ...preferences, contrast: event.target.value as Preferences["contrast"] })}><option value="standard">Standard</option><option value="high">High contrast</option></select></label>
    </div>
    <button className="btn btn-ghost" type="button" onClick={() => update(defaultPreferences)}>Reset preferences</button>
    {message && <p className="success-message" role="status">{message}</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </section>;
}
