"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useShop } from "./ShopProvider";
import { balance, isAdmin, isStaff } from "@/lib/shop";
import { canAccess, type AppSection } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/client";
import {designStudioEnabled} from "@/lib/studio-flags";

type NavItem = { name: string; href: string; section: AppSection };

export function SidebarAccount() {
  const { user } = useShop();
  return <Link className="role-pill account-link" href="/settings" aria-label="Manage my account"><b>{user.name}</b><span>{user.role[0].toUpperCase()}{user.role.slice(1)} account</span></Link>;
}

const staffLinks: NavItem[] = [
  { name: "Dashboard", href: "/dashboard", section: "dashboard" },
  { name: "Designs", href: "/designs", section: "designs" },
  { name: "Design Studio", href: "/designs/studio", section: "designs" },
  { name: "Orders", href: "/orders", section: "orders" },
  { name: "Customers", href: "/customers", section: "customers" },
  { name: "Measurements", href: "/measurements", section: "measurements" },
  { name: "Inventory", href: "/inventory", section: "inventory" },
  { name: "Suppliers", href: "/suppliers", section: "suppliers" },
  { name: "Fittings", href: "/fittings", section: "fittings" },
  { name: "Payments", href: "/payments", section: "payments" },
  { name: "Reports", href: "/reports", section: "reports" },
  { name: "Audit logs", href: "/audit", section: "audit" },
  { name: "Settings", href: "/settings", section: "settings" },
];

const customerLinks: NavItem[] = [
  { name: "Home", href: "/dashboard", section: "dashboard" },
  { name: "Browse designs", href: "/designs", section: "designs" },
  { name: "Design Studio", href: "/designs/studio", section: "designs" },
  { name: "My orders", href: "/orders", section: "orders" },
  { name: "My measurements", href: "/measurements", section: "measurements" },
  { name: "My fittings", href: "/fittings", section: "fittings" },
  { name: "My payments", href: "/payments", section: "payments" },
  { name: "Profile & security", href: "/settings", section: "settings" },
];

export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useShop();
  const path = usePathname();
  const links = user.role === "customer" ? customerLinks : staffLinks;

  return (
    <nav className="nav" aria-label="Main navigation">
      {links
        .filter((link) => canAccess(user.role, link.section) && (designStudioEnabled || link.href !== "/designs/studio"))
        .map(({ name, href }) => (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={path === href || (href !== "/dashboard" && path.startsWith(`${href}/`) && !links.some(link => link.href !== href && link.href.length > href.length && (path === link.href || path.startsWith(`${link.href}/`)))) ? "page" : undefined}
          >
            {name}
          </Link>
        ))}
    </nav>
  );
}

export function ShopTopbar() {
  const { state, user } = useShop();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [show, setShow] = useState(false);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState("");

  const low = isStaff(user.role)
    ? state.inventory_items.filter(
        (i) => i.is_active && balance(state, i.id).available < i.reorder_level,
      )
    : [];
  const due = state.orders.filter(
    (o) =>
      !["completed", "cancelled"].includes(o.status) &&
      o.due_date <= new Date().toISOString().slice(0, 10),
  );

  const searchableCustomers = isStaff(user.role) ? state.customers : [];
  const matches = search.trim()
    ? [
        ...searchableCustomers.map((c) => ({ name: c.full_name, href: "/customers" })),
        ...state.orders.map((o) => ({ name: o.order_number, href: `/orders/${o.id}` })),
        ...state.designs.filter((d) => d.is_published || isAdmin(user.role)).map((d) => ({ name: d.name, href: "/designs" })),
      ]
        .filter((x) => x.name.toLowerCase().includes(search.trim().toLowerCase()))
        .slice(0, 10)
    : [];

  return (
    <>
      <header className="topbar">
        <button
          className="btn btn-ghost mobile-menu"
          onClick={() => setMenu(!menu)}
          aria-expanded={menu}
          aria-controls="mobile-navigation"
        >
          Menu
        </button>
        <div className="search-box">
          <input
            className="input"
            aria-label="Search Salapang Tailors"
            placeholder={user.role === "customer" ? "Search designs or my orders…" : "Search orders, customers, designs…"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <div className="search-results glass floating-glass">
              {matches.length ? (
                matches.map((m) => (
                  <Link
                    key={m.name + m.href}
                    href={m.href}
                    onClick={() => setSearch("")}
                  >
                    {m.name}
                  </Link>
                ))
              ) : (
                <p>No matches found.</p>
              )}
            </div>
          )}
        </div>
        <div className="topbar-actions">
          <Link className="btn btn-ghost account-shortcut" href="/settings" aria-label="My account">My account</Link>
          <button
            className="btn btn-ghost"
            aria-label="Notifications"
            aria-expanded={show}
            aria-controls="notifications"
            onClick={() => setShow(!show)}
          >
            Alerts ({low.length + due.length})
          </button>
          <Link className="btn btn-primary" href="/designs">
            Place order
          </Link>
          {!user.demo && (
            <button
              className="btn btn-ghost"
              onClick={async () => {
                const sb = createClient();
                if (!sb) {
                  setError("Sign out is temporarily unavailable. Please refresh and try again.");
                  return;
                }
                const { error: signOutError } = await sb.auth.signOut({ scope: "local" });
                if (signOutError) setError("We could not sign you out. Please try again.");
                else {
                  router.replace("/auth");
                  router.refresh();
                }
              }}
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      {menu && (
        <div id="mobile-navigation" className="mobile-navigation floating-glass" onKeyDown={(event) => {
          if (event.key === "Escape") setMenu(false);
        }}>
          <Navigation onNavigate={() => setMenu(false)} />
        </div>
      )}

      {show && (
        <section id="notifications" className="glass card alert-panel floating-glass" aria-live="polite">
          <div className="dialog-top">
            <h2>Notifications</h2>
            <button className="btn btn-ghost" onClick={() => setShow(false)}>Close</button>
          </div>
          {!low.length && !due.length && <p>You’re up to date.</p>}
          {low.map((i) => (
            <p key={i.id}>
              <Link href="/inventory">Low stock: {i.name}</Link>
            </p>
          ))}
          {due.map((o) => (
            <p key={o.id}>
              <Link href={`/orders/${o.id}`}>{o.order_number} is due {o.due_date}</Link>
            </p>
          ))}
        </section>
      )}
      {error && <p role="alert" className="topbar-error">{error}</p>}
    </>
  );
}
