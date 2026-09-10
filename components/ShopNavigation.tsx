"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useShop } from "./ShopProvider";
import { balance, isAdmin, isStaff } from "@/lib/shop";
import { createClient } from "@/lib/supabase/client";

export function Navigation() {
  const { user } = useShop();
  const path = usePathname();
  const links = [
    ["Dashboard", "/dashboard"],
    ["Designs", "/designs"],
    ["Orders", "/orders"],
    ["Customers", "/customers"],
    ["Measurements", "/measurements"],
    ["Inventory", "/inventory"],
    ["Suppliers", "/suppliers"],
    ["Fittings", "/fittings"],
    ["Payments", "/payments"],
    ["Reports", "/reports"],
    ["Audit logs", "/audit"],
    ["Settings", "/settings"],
  ];
  return (
    <nav className="nav">
      {links
        .filter(
          ([, href]) =>
            isStaff(user.role) ||
            [
              "/dashboard",
              "/designs",
              "/orders",
              "/measurements",
              "/fittings",
              "/payments",
              "/settings",
            ].includes(href),
        )
        .filter(([, href]) => href !== "/audit" || isAdmin(user.role))
        .map(([name, href]) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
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
  const low = state.inventory_items.filter(
    (i) => i.is_active && balance(state, i.id).available < i.reorder_level,
  );
  const due = state.orders.filter(
    (o) =>
      !["completed", "cancelled"].includes(o.status) &&
      o.due_date <= new Date().toISOString().slice(0, 10),
  );
  const matches = search.trim()
    ? [
        ...state.customers.map((c) => ({
          name: c.full_name,
          href: "/customers",
        })),
        ...state.orders.map((o) => ({
          name: o.order_number,
          href: `/orders/${o.id}`,
        })),
        ...state.designs.map((d) => ({ name: d.name, href: "/designs" })),
      ]
        .filter((x) => x.name.toLowerCase().includes(search.toLowerCase()))
        .slice(0, 10)
    : [];
  return (
    <>
      <header className="topbar">
        <button
          className="btn btn-ghost mobile-menu"
          onClick={() => setMenu(!menu)}
          aria-expanded={menu}
        >
          Menu
        </button>
        <div className="search-box">
          <input
            className="input"
            aria-label="Search shop"
            placeholder="Search orders, customers, designs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <div className="search-results glass">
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
                <p>No matches.</p>
              )}
            </div>
          )}
        </div>
        <div className="topbar-actions">
          <button
            className="btn btn-ghost"
            aria-label="Notifications"
            onClick={() => setShow(!show)}
          >
            Alerts ({low.length + due.length})
          </button>
          <Link className="btn btn-primary" href="/designs">
            New order
          </Link>
          {!user.demo && (
            <button
              className="btn btn-ghost"
              onClick={async () => {
                const sb = createClient();
                if (!sb) { setError("Supabase is not configured."); return; }
                const { error } = await sb.auth.signOut({ scope: "local" });
                if (error) setError(error.message);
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
        <div className="mobile-navigation">
          <Navigation />
        </div>
      )}
      {show && (
        <section className="glass card alert-panel">
          <h2>Notifications</h2>
          {!low.length && !due.length && <p>You’re up to date.</p>}
          {low.map((i) => (
            <p key={i.id}>
              <Link href="/inventory">Low stock: {i.name}</Link>
            </p>
          ))}
          {due.map((o) => (
            <p key={o.id}>
              <Link href={`/orders/${o.id}`}>
                {o.order_number} is due {o.due_date}
              </Link>
            </p>
          ))}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
