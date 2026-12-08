"use client";
import {decodeDemoState,encodeDemoState} from "@/lib/demo-storage";
import {publicCatalogState} from '@/lib/public-catalog';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import type { CurrentUser } from "@/lib/current-user";
import { profileSchema, type ProfileInput } from "@/lib/account";
import {
  applyCommand,
  commandSchema,
  emptyState,
  isAdmin,
  isStaff,
  seedState,
  tables,
  type Command,
  type ShopState,
} from "@/lib/shop";

const storageKey = "salapang-tailors-shop-v3";
type Context = {
  state: ShopState;
  user: CurrentUser;
  busy: boolean;
  execute: (command: Command) => Promise<void>;
  refresh: () => Promise<boolean>;
  updateProfile: (profile: ProfileInput) => Promise<void>;
};
const ShopContext = createContext<Context | null>(null);
export function useShop() {
  const value = useContext(ShopContext);
  if (!value) throw new Error("ShopProvider is missing");
  return value;
}

export default function ShopProvider({
  user: sessionUser,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<ShopState>(emptyState);
  const profile = state.profiles.find(profile => profile.id === sessionUser.id);
  const user = { ...sessionUser, name: profile?.display_name || sessionUser.name, phone: profile?.phone ?? sessionUser.phone };
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef(state);
  const pending = useRef(false);
  const publish = useCallback((next: ShopState) => {
    current.current = next;
    setState(next);
  }, []);
  const refresh = useCallback(async () => {
    setError("");
    try {
      if(user.guest){
        const response=await fetch('/api/catalog',{cache:'no-store'});const data=await response.json();
        if(!response.ok)throw new Error(data.error||'Could not load the catalog.');
        publish(publicCatalogState(data));
      } else if (user.demo) {
        const raw = localStorage.getItem(storageKey);
        const next = raw ? decodeDemoState<ShopState>(raw) : seedState();
        if (!tables.every((table) => Array.isArray(next[table])))
          throw new Error(
            "Stored shop data is invalid. Restore a valid backup or clear this site's storage.",
          );
        publish(next);
      } else {
        const sb = createClient();
        if (!sb)
          throw new Error(
            "We could not connect to the shop service. Please try again shortly.",
          );
        const next = emptyState();
        await Promise.all(
          tables.map(async (table) => {
            if (
              !isStaff(user.role) &&
              [
                "suppliers",
                "inventory_items",
                "inventory_transactions",
                "audit_logs",
                "refund_requests",
              ].includes(table)
            )
              return;
            if (table === "audit_logs" && !isAdmin(user.role)) return;
            // Paginate to avoid silently truncating at Supabase's default row limit.
            const rows: unknown[] = [];
            for (let offset = 0; ; offset += 1000) {
              const { data, error } = await sb
                .from(table)
                .select("*")
                .order("id")
                .range(offset, offset + 999);
              if (error) throw new Error(`${table}: ${error.message}`);
              rows.push(...data);
              if (data.length < 1000) break;
            }
            Object.assign(next, { [table]: rows });
          }),
        );
        publish(next);
      }
      setReady(true);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load shop data.");
      return false;
    }
  }, [publish, user.demo, user.role,user.guest]);
  useEffect(() => {
    // Hydrate from browser storage / Supabase after mount; neither is available during SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey && user.demo) void refresh();
    };
    window.addEventListener("storage", sync);
    const resume = () => { if (!user.demo && !pending.current) void refresh(); };
    window.addEventListener("focus", resume);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("focus", resume); };
  }, [refresh, user.demo]);
  async function execute(input: Command) {
    if(user.guest)throw new Error('Sign in to continue. Guests can only browse published designs.');
    if (pending.current)
      throw new Error("Please wait for the current save to finish.");
    const result = commandSchema.safeParse(input);
    if (!result.success) throw new Error(result.error.issues.map(issue => `${issue.path.slice(-1).join("")}: ${issue.message}`).join("; "));
    const command = result.data;
    pending.current = true;
    setBusy(true);
    try {
      if (user.demo) {
        const commit = async () => {
          const raw = localStorage.getItem(storageKey);
          const base = raw ? decodeDemoState<ShopState>(raw) : current.current;
          const next = applyCommand(base, command, {
            id: user.id,
            display_name: user.name,
            role: user.role,
          });
          try {
            localStorage.setItem(storageKey, encodeDemoState(next));
          } catch {
            throw new Error(
              "Browser storage is full or unavailable. Reduce artwork sizes or export your data before clearing storage.",
            );
          }
          publish(next);
        };
        if (navigator.locks) await navigator.locks.request(storageKey, commit);
        else await commit();
      } else {
        const sb = createClient();
        if (!sb) throw new Error("The shop service is temporarily unavailable. Please try again.");
        const { error } = await sb.rpc("atelier_mutate", { command });
        if (error)
          throw new Error(
            error.message.includes("atelier_mutate")
              ? "This action is not available yet. Please contact the shop administrator."
              : error.message,
          );
        if (!await refresh()) throw new Error("Your change was saved, but updated data could not be loaded. Retry loading before continuing.");
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function updateProfile(input: ProfileInput) {
    if(user.guest)throw new Error('Sign in to update your profile.');
    const result = profileSchema.safeParse(input);
    if (!result.success) throw new Error(result.error.issues.map(issue => issue.message).join(" "));
    if (pending.current) throw new Error("Please wait for the current save to finish.");
    pending.current = true;
    setBusy(true);
    try {
      const commit = async () => {
        const raw = user.demo ? localStorage.getItem(storageKey) : null;
        const base = raw ? decodeDemoState<ShopState>(raw) : current.current;
        let saved = result.data;
        if (!user.demo) {
          const sb = createClient();
          if (!sb) throw new Error("The account service is temporarily unavailable.");
          const { data, error } = await sb.from("profiles").update(result.data).eq("id", user.id).select("display_name, phone").single();
          if (error) throw error;
          saved = data;
        }
        const next = { ...base, profiles: base.profiles.some(profile => profile.id === user.id)
          ? base.profiles.map(profile => profile.id === user.id ? { ...profile, ...saved } : profile)
          : [...base.profiles, { id: user.id, role: user.role, ...saved }] };
        if (user.demo) localStorage.setItem(storageKey, encodeDemoState(next));
        publish(next);
      };
      if (user.demo && navigator.locks) await navigator.locks.request(storageKey, commit);
      else await commit();
    } finally { pending.current = false; setBusy(false); }
  }
  return (
    <ShopContext.Provider value={{ state, user, busy, execute, refresh, updateProfile }}>
      {error && (
        <div className="glass card" role="alert">
          <p>{error}</p>
          <button className="btn btn-primary" onClick={() => void refresh()}>
            Retry loading
          </button>
        </div>
      )}
      {ready
        ? children
        : !error && (
            <div className="glass card" role="status">
              Loading your workspace…
            </div>
          )}
    </ShopContext.Provider>
  );
}
