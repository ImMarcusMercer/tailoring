"use client";

import { useState, useSyncExternalStore } from "react";
import { useShop } from "./ShopProvider";
import { AccountSecurity, InviteUser } from "./AccountSecurity";
import { PreferenceSettings, ProfileSettings } from "./AccountSettings";
import { Field, SaveForm, value } from "./ShopUI";
import PageHeader from "./PageHeader";
import SignOutButton from './SignOutButton';
import { isAdmin, label } from "@/lib/shop";
import { initials } from "@/lib/account";
import {accountRoles,type Role} from "@/lib/types";
import {StudioMembershipSettings} from './StudioMembership';

const sections = ["profile", "security", "preferences", "membership", "access", "records"] as const;
type Section = typeof sections[number];
const sectionNames: Record<Section, string> = { profile: "My profile", security: "Security", preferences: "Preferences", membership:"Design plans", access: "User access", records: "Records & exports" };
function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}
function snapshot(): Section {
  const hash = window.location.hash.slice(1) as Section;
  if (sections.includes(hash)) return hash;
  return new URLSearchParams(window.location.search).has("security") ? "security" : "profile";
}
const serverSnapshot = (): Section => "profile";

function downloadJSON(filename: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename;
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Settings() {
  const { state, user, execute, refresh } = useShop();
  const requested = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const visible = sections.filter(section => section !== "access" || user.role === "owner").filter(section => section !== "records" || isAdmin(user.role));
  const active = visible.includes(requested) ? requested : "profile";
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const users = state.profiles.filter(profile => profile.id !== user.id &&
    (roleFilter === "all" || profile.role === roleFilter) &&
    `${profile.display_name} ${profile.id}`.toLowerCase().includes(search.trim().toLowerCase()));
  const accessLocked = !user.demo && user.aal !== "aal2";

  function downloadProfile() {
    setError(""); setMessage("");
    try {
      downloadJSON("quijada-my-profile.json", { display_name: user.name, email: user.email, phone: user.phone, role: user.role });
      setMessage("Your profile download has started.");
    } catch { setError("Unable to download your profile. Please try again."); }
  }

  return <>
    <PageHeader title="Account & settings" subtitle="Manage your personal details, account security, and workspace preferences." />
    <section className="glass card account-summary">
      <div className="account-heading"><span className="account-avatar" aria-hidden="true">{initials(user.name)}</span><div><h2>{user.name}</h2><p>{user.email} · {label(user.role)}</p><span className="badge success">{user.demo ? "Demo workspace" : user.aal === "aal2" ? "Two-factor verified" : "Signed in"}</span></div></div>
      <button className="btn btn-ghost" disabled={refreshing} onClick={async () => {
        setRefreshing(true); setMessage(""); setError("");
        try { if (await refresh()) setMessage("Your account records are up to date."); }
        finally { setRefreshing(false); }
      }}>{refreshing ? "Refreshing..." : "Refresh account"}</button>
    </section>
    {message && <p className="success-message" role="status">{message}</p>}
    {error && <p className="field-error" role="alert">{error}</p>}

    <div className="settings-layout">
      <nav className="settings-nav glass" aria-label="Settings sections">{visible.map(section => <a key={section} href={`#${section}`} aria-current={active === section ? "page" : undefined}>{sectionNames[section]}</a>)}</nav>
      <div className="settings-content" id={active}>
        {active === "profile" && <>
          <ProfileSettings />
          {!user.demo && <AccountSecurity user={user} section="email" />}
          <section className="glass card editor"><h2>Your profile data</h2><p className="muted">Download a copy of your account name, email, phone number, and role.</p><button className="btn btn-ghost" onClick={downloadProfile}>Download my profile</button></section>
          <section className="glass card editor" aria-label="Sign out of this device"><h2>Sign out</h2><p className="muted">Sign out of your account on this device.</p><SignOutButton disabled={user.demo}/>{user.demo&&<p className="muted">Sign out is available when signed in with a connected account. This demo has no active sign-in session.</p>}</section>
        </>}
        {active === "security" && <>
          {!user.demo && isAdmin(user.role) && user.aal !== "aal2" && <section className="glass card security-notice" role="alert">
            <b>Authenticator verification is required before sensitive administrator actions.</b>
            <p className="muted">Enable and verify a TOTP authenticator below, then return to Design management to create or edit designs.</p>
          </section>}
          {user.demo ? <section className="glass card editor"><h2>Account security</h2><p>Email changes, password updates, authenticator setup, and session sign-out are available when signed in with a connected Supabase account.</p><p className="muted">This demo does not change real account credentials.</p></section> : <AccountSecurity user={user} />}
        </>}
        {active === "preferences" && <PreferenceSettings />}
        {active === "membership" && <StudioMembershipSettings/>}
        {active === "access" && user.role === "owner" && <>
          {!user.demo && <InviteUser onInvited={refresh} />}
          <section className="glass card editor"><h2>User access</h2><p>Manage other accounts. Your own role cannot be changed here.</p><p className="muted">Designers can edit assigned design work and generate artwork. Staff refunds require administrator approval.</p>
            {accessLocked && <p className="field-error">Verify your authenticator in <a href="#security">Security</a> before changing roles.</p>}
            <div className="form-grid">
              <label className="input-group"><span>Search users</span><input className="input" value={search} placeholder="Name or account ID" onChange={event => setSearch(event.target.value)} /></label>
              <label className="input-group"><span>Filter by role</span><select className="select" value={roleFilter} onChange={event => setRoleFilter(event.target.value)}><option value="all">All roles</option>{accountRoles.map(role => <option key={role} value={role}>{label(role)}</option>)}</select></label>
            </div>
            <p className="muted">{users.length} account{users.length === 1 ? "" : "s"} found</p>
            {users.map(profile => <div className="settings-user" key={profile.id}><SaveForm button="Update role" disabled={accessLocked} successMessage={`Access updated for ${profile.display_name || "this account"}.`} onSave={async form => {
              const role = value(form, "role") as Role;
              if (role === profile.role) throw new Error("This account already has the selected role.");
              await execute({ type: "profile.role", id: profile.id, role });
            }}><h3>{profile.display_name || "Unnamed account"}</h3><p className="muted account-id">{profile.id}</p><Field label={`Role for ${profile.display_name || profile.id}`} name="role" value={profile.role}>{accountRoles.map(role => <option key={role} value={role}>{label(role)}</option>)}</Field></SaveForm></div>)}
            {!users.length && <p>No other accounts match your filters.</p>}
          </section>
        </>}
        {active === "records" && isAdmin(user.role) && <section className="glass card editor"><h2>Export shop records</h2><p>Download a JSON snapshot of the records available to your account.</p><p className="muted">This export excludes authentication credentials and uploaded files. It is a record export, not a complete database backup.</p><button className="btn btn-primary" onClick={() => {
          setMessage(""); setError("");
          try { downloadJSON("quijada-tailors-records.json", state); setMessage("Your records download has started."); }
          catch { setError("Unable to export records. Please try again."); }
        }}>Export records</button></section>}
      </div>
    </div>
  </>;
}
