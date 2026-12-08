"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LiquidDialog } from "./ShopUI";

export type ShopNotification = { id: string; title: string; detail: string; href: string; category: string };
type Preferences = Record<string, { read?: boolean; dismissed?: boolean }>;
const changeEvent = "quijada-notifications-changed";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(changeEvent, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(changeEvent, callback); };
}
function parse(raw: string): Preferences {
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry && typeof entry === "object").map(([id, entry]) => [id, { read: (entry as { read?: unknown }).read === true, dismissed: (entry as { dismissed?: unknown }).dismissed === true }]));
  } catch { return {}; }
}

export default function NotificationCenter({ account, items }: { account: string; items: ShopNotification[] }) {
  const key = `quijada-notifications-v1:${account}`;
  const raw = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(key) || "{}"; } catch { return "{}"; } }, () => "{}");
  const preferences = parse(raw);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const currentIds = JSON.stringify(items.map(item => item.id));
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (!stored) return;
      const ids = new Set<string>(JSON.parse(currentIds));
      const next = JSON.stringify(Object.fromEntries(Object.entries(parse(stored)).filter(([id]) => ids.has(id))));
      if (next !== stored) {
        localStorage.setItem(key, next);
        window.dispatchEvent(new Event(changeEvent));
      }
    } catch { /* Actions show a storage error if persistence is unavailable. */ }
  }, [currentIds, key]);
  const unread = items.filter(item => !preferences[item.id]?.read && !preferences[item.id]?.dismissed);
  const active = items.filter(item => !preferences[item.id]?.dismissed);
  const dismissed = items.filter(item => preferences[item.id]?.dismissed);
  const visible = filter === "dismissed" ? dismissed : filter === "unread" ? unread : active;
  function update(ids: string[], patch: { read?: boolean; dismissed?: boolean }) {
    try {
      const next = parse(localStorage.getItem(key) || "{}");
      for (const id of ids) next[id] = { ...next[id], ...patch };
      // Drop state for resolved alerts so a future recurrence can notify again.
      const current = new Set(items.map(item => item.id));
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(next).filter(([id]) => current.has(id)))));
      window.dispatchEvent(new Event(changeEvent));
      setError("");
    } catch { setError("Notification changes could not be saved. Please allow browser storage and try again."); }
  }
  return <>
    <button className="btn btn-ghost" aria-label={`Notifications, ${unread.length} unread`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>Alerts ({unread.length})</button>
    <LiquidDialog open={open} onClose={() => setOpen(false)} title="Notifications" className="notification-dialog">
      <div className="dialog-top"><div><h2>Notifications</h2><p>{unread.length} unread · {active.length} active</p></div><button className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button></div>
      <div className="notification-toolbar">
        <div role="group" aria-label="Filter notifications">{[["all", "All"], ["unread", "Unread"], ["dismissed", "Dismissed"]].map(([value, label]) => <button key={value} className="btn btn-ghost" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>
        <div>{filter === "dismissed" ? <button className="btn btn-ghost" disabled={!dismissed.length} onClick={() => update(dismissed.map(item => item.id), { dismissed: false })}>Restore all</button> : <><button className="btn btn-ghost" disabled={!unread.length} onClick={() => update(unread.map(item => item.id), { read: true })}>Mark all as read</button><button className="btn btn-ghost" disabled={!active.length} onClick={() => update(active.map(item => item.id), { dismissed: true })}>Dismiss all</button></>}</div>
      </div>
      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="notification-list" aria-live="polite">
        {!visible.length && <div className="notification-empty"><h3>{filter === "unread" ? "You're all caught up" : filter === "dismissed" ? "No dismissed notifications" : "No active notifications"}</h3><p>{dismissed.length && filter !== "dismissed" ? "You can restore alerts from Dismissed." : "New alerts will appear here when something needs your attention."}</p></div>}
        {visible.map(item => <article key={item.id} className={`notification-item ${!preferences[item.id]?.read ? "is-unread" : ""}`}>
          <span className="notification-category">{item.category}{!preferences[item.id]?.read && " · Unread"}</span>
          <Link className="notification-link" href={item.href} onClick={() => { update([item.id], { read: true }); setOpen(false); }}>{item.title}</Link><p>{item.detail}</p>
          <div className="notification-actions">{filter === "dismissed" ? <button className="btn btn-ghost" onClick={() => update([item.id], { dismissed: false })}>Restore</button> : <><button className="btn btn-ghost" onClick={() => update([item.id], { read: !preferences[item.id]?.read })}>{preferences[item.id]?.read ? "Mark as unread" : "Mark as read"}</button><button className="btn btn-ghost" onClick={() => update([item.id], { dismissed: true })}>Dismiss</button></>}</div>
        </article>)}
      </div>
      <p className="notification-note">Read and dismissed choices are saved for this account in this browser. Dismissing an alert does not change its order or stock.</p>
    </LiquidDialog>
  </>;
}
