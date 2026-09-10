"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "./PageHeader";
import { useShop } from "./ShopProvider";
import { balance, currency, isAdmin, isStaff, label, paid } from "@/lib/shop";
import { exportCSV, Field, SaveForm, Table, value } from "./ShopUI";
import { AccountSecurity, InviteUser } from "./AccountSecurity";

export function Dashboard() {
  const { state, user } = useShop();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const active = state.orders.filter(
    (o) => !["completed", "cancelled"].includes(o.status),
  );
  const revenue = state.orders.reduce((sum, o) => sum + paid(state, o.id), 0);
  const completed = state.orders.filter((o) => o.status === "completed").length;
  const upcomingFittings = state.fittings
    .filter((f) => f.status === "scheduled" && new Date(f.scheduled_at).getTime() >= now)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));

  if (user.role === "customer") {
    return (
      <>
        <PageHeader
          title={`Welcome, ${user.name.split(" ")[0] || "Customer"}`}
          subtitle="Track your orders, payments, measurements and fitting appointments in one place."
          action={<Link className="btn btn-primary" href="/designs">Browse designs</Link>}
        />
        <div className="grid-4">
          {[
            ["Active orders", active.length],
            ["Amount paid", currency(revenue)],
            ["Upcoming fittings", upcomingFittings.length],
            ["Completed orders", completed],
          ].map(([name, v]) => (
            <section className="glass card stat" key={name}>
              <h3>{name}</h3>
              <div className="stat-value">{v}</div>
            </section>
          ))}
        </div>
        <div className="grid-2 editor">
          <section className="glass card">
            <div className="section-row">
              <h2>My orders</h2>
              <Link className="btn btn-ghost" href="/orders">View all</Link>
            </div>
            {!state.orders.length && (
              <div className="empty-state">
                <h3>No orders yet</h3>
                <p>Browse the design catalog and choose a style to place your first order.</p>
                <Link className="btn btn-accent" href="/designs">Browse designs</Link>
              </div>
            )}
            {[...state.orders]
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(0, 5)
              .map((o) => (
                <Link className="mini-row" href={`/orders/${o.id}`} key={o.id}>
                  <div>
                    <b>{o.order_number}</b>
                    <p>Due {o.due_date} · {currency(o.total - paid(state, o.id))} balance</p>
                  </div>
                  <span className="badge">{label(o.status)}</span>
                </Link>
              ))}
          </section>
          <section className="glass card">
            <div className="section-row">
              <h2>Upcoming fittings</h2>
              <Link className="btn btn-ghost" href="/fittings">View schedule</Link>
            </div>
            {upcomingFittings.slice(0, 5).map((f) => (
              <Link className="mini-row" href={`/orders/${f.order_id}`} key={f.id}>
                <div>
                  <b>{state.orders.find((o) => o.id === f.order_id)?.order_number || "Order"}</b>
                  <p>{new Date(f.scheduled_at).toLocaleString()}</p>
                </div>
                <span className="badge">Scheduled</span>
              </Link>
            ))}
            {!upcomingFittings.length && <p>No upcoming fittings.</p>}
          </section>
        </div>
        <section className="glass card customer-shortcuts">
          <h2>Quick access</h2>
          <div className="kpi-row">
            <Link className="btn btn-ghost" href="/measurements">My measurements</Link>
            <Link className="btn btn-ghost" href="/payments">My payments</Link>
            <Link className="btn btn-ghost" href="/settings">Edit profile</Link>
          </div>
        </section>
      </>
    );
  }

  const low = state.inventory_items.filter(
    (i) => i.is_active && balance(state, i.id).available < i.reorder_level,
  );
  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Current orders, payments, stock and appointments from your shop records."
      />
      <div className="grid-4">
        {[
          ["Active orders", active.length],
          ["Net received", currency(revenue)],
          ["Low-stock items", low.length],
          ["Completed orders", completed],
        ].map(([name, v]) => (
          <section className="glass card stat" key={name}>
            <h3>{name}</h3>
            <div className="stat-value">{v}</div>
          </section>
        ))}
      </div>
      <div className="grid-2 editor">
        <section className="glass card">
          <h2>Production queue</h2>
          {!active.length && <p>No active orders.</p>}
          {[...active]
            .sort((a, b) => a.due_date.localeCompare(b.due_date))
            .map((o) => (
              <Link className="mini-row" href={`/orders/${o.id}`} key={o.id}>
                <div>
                  <b>{o.order_number}</b>
                  <p>{state.customers.find((c) => c.id === o.customer_id)?.full_name} · Due {o.due_date}</p>
                </div>
                <span className="badge">{label(o.status)}</span>
              </Link>
            ))}
        </section>
        <section className="glass card">
          <h2>Inventory health</h2>
          {state.inventory_items
            .filter((i) => i.is_active)
            .map((i) => (
              <div className="mini-row" key={i.id}>
                <div>
                  <b>{i.name}</b>
                  <p>{balance(state, i.id).available} {i.unit} available</p>
                </div>
                <span className={`badge ${low.includes(i) ? "danger" : "success"}`}>
                  {low.includes(i) ? "Reorder" : "Healthy"}
                </span>
              </div>
            ))}
        </section>
      </div>
      <section className="glass card">
        <h2>Upcoming fittings</h2>
        {upcomingFittings.map((f) => (
          <p key={f.id}>
            <Link href={`/orders/${f.order_id}`}>
              {state.orders.find((o) => o.id === f.order_id)?.order_number} · {new Date(f.scheduled_at).toLocaleString()}
            </Link>
          </p>
        ))}
        {!upcomingFittings.length && <p>No fittings scheduled.</p>}
      </section>
    </>
  );
}
export function Reports() {
  const { state, user } = useShop();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  if (!isStaff(user.role)) return <p role="alert">Staff access required.</p>;
  const within = (date: string) =>
    (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to);
  const orders = state.orders.filter((o) => within(o.created_at));
  const payments = state.payments.filter((p) => within(p.created_at));
  const revenue = payments.reduce(
    (s, p) =>
      s +
      (["paid", "deposit"].includes(p.status)
        ? Number(p.amount)
        : p.status === "refunded"
          ? -Number(p.amount)
          : 0),
    0,
  );
  const byDesign = state.order_items
    .filter((i) =>
      orders.some((o) => o.id === i.order_id && o.status !== "cancelled"),
    )
    .reduce<Record<string, { quantity: number; revenue: number }>>(
      (result, i) => {
        const r = (result[i.garment_type] ||= { quantity: 0, revenue: 0 });
        r.quantity += i.quantity;
        r.revenue += i.quantity * i.unit_price;
        return result;
      },
      {},
    );
  const csv: (string | number)[][] = [
    [
      "Order",
      "Created",
      "Customer",
      "Status",
      "Order value",
      "Lifetime paid",
      "Outstanding",
    ],
    ...orders.map((o) => [
      o.order_number,
      o.created_at,
      state.customers.find((c) => c.id === o.customer_id)?.full_name || "",
      o.status,
      o.total,
      paid(state, o.id),
      o.total - paid(state, o.id),
    ]),
  ];
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Order value is based on order dates. Net receipts are based on payment dates."
        action={
          <button
            className="btn btn-primary"
            onClick={() => exportCSV("shop-report.csv", csv)}
          >
            Export CSV
          </button>
        }
      />
      <div className="filters">
        <label>
          From
          <input
            className="input"
            aria-label="Report from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            className="input"
            aria-label="Report to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      <div className="grid-3">
        {[
          ["Orders in period", orders.length],
          ["Net receipts in period", currency(revenue)],
          [
            "Non-cancelled order value",
            currency(
              orders
                .filter((o) => o.status !== "cancelled")
                .reduce((s, o) => s + Number(o.total), 0),
            ),
          ],
        ].map(([n, v]) => (
          <section className="glass card" key={n}>
            <h3>{n}</h3>
            <div className="stat-value">{v}</div>
          </section>
        ))}
      </div>
      <h2>Design sales</h2>
      <Table
        headings={["Design", "Quantity", "Order value"]}
        empty={!Object.keys(byDesign).length}
      >
        {Object.entries(byDesign).map(([name, r]) => (
          <tr key={name}>
            <td>{name}</td>
            <td>{r.quantity}</td>
            <td>{currency(r.revenue)}</td>
          </tr>
        ))}
      </Table>
      <h2>Payment records</h2>
      <Table headings={["Source", "Records", "Net received"]}>
        {["manual", "demo"].map((provider) => (
          <tr key={provider}>
            <td>{provider === "demo" ? "Simulation" : "Recorded payments"}</td>
            <td>{payments.filter((p) => p.provider === provider).length}</td>
            <td>
              {currency(
                payments
                  .filter((p) => p.provider === provider)
                  .reduce(
                    (s, p) =>
                      s +
                      (["paid", "deposit"].includes(p.status)
                        ? Number(p.amount)
                        : p.status === "refunded"
                          ? -Number(p.amount)
                          : 0),
                    0,
                  ),
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
export function Audit() {
  const { state, user } = useShop();
  const [filter, setFilter] = useState("");
  if (!isAdmin(user.role))
    return <p role="alert">Administrator access required.</p>;
  const rows = state.audit_logs
    .filter((a) =>
      `${a.action} ${a.entity_id} ${a.entity_table}`
        .toLowerCase()
        .includes(filter.toLowerCase()),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <PageHeader
        title="Audit logs"
        subtitle="Recorded changes to shop data. Audit entries cannot be edited from the application."
      />
      <input
        className="input filter"
        placeholder="Search actions or records"
        aria-label="Search audit logs"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <Table
        headings={["Time", "Actor", "Action", "Record", "Details"]}
        empty={!rows.length}
      >
        {rows.map((a) => (
          <tr key={a.id}>
            <td>{new Date(a.created_at).toLocaleString()}</td>
            <td>
              {state.profiles.find((p) => p.id === a.actor_id)?.display_name ||
                a.actor_id}
            </td>
            <td>{a.action}</td>
            <td>
              {a.entity_table}
              <div>{a.entity_id}</div>
            </td>
            <td>
              <details>
                <summary>View change</summary>
                <pre className="audit-detail">
                  {JSON.stringify(
                    { before: a.old_data, after: a.new_data },
                    null,
                    2,
                  )}
                </pre>
              </details>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
export function Settings() {
  const { state, user, execute, refresh } = useShop();
  const [message, setMessage] = useState("");
  return (
    <>
      <PageHeader
        title="Account & settings"
        subtitle="Update your profile, protect your account, and manage access where permitted."
      />
      <section className="glass card account-summary">
        <div>
          <h2>{user.name}</h2>
          <p>{user.email} · {label(user.role)}</p>
          <span className="badge success">{user.aal === "aal2" ? "Two-factor verified" : "Signed in"}</span>
        </div>
        <div className="kpi-row">
          <button className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button>
          {isAdmin(user.role) && (
            <button className="btn btn-primary" onClick={() => {
              const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = "salapang-tailors-backup.json";
              a.click();
              URL.revokeObjectURL(url);
              setMessage("Your records were exported.");
            }}>Export records</button>
          )}
        </div>
        {message && <p role="status" className="success-message">{message}</p>}
      </section>

      {!user.demo && <AccountSecurity user={user} />}

      {user.role === "owner" && !user.demo && <InviteUser onInvited={refresh} />}

      {user.role === "owner" && (
        <section className="glass card editor">
          <h2>User access</h2>
          <p>Owners can assign roles to other accounts. Two-factor verification is required before sensitive access changes.</p>
          {!user.demo && user.aal !== "aal2" && <p className="field-error">Verify your authenticator before changing user roles.</p>}
          {state.profiles.filter((p) => p.id !== user.id).map((p) => (
            <SaveForm key={p.id} button="Update role" onSave={async (f) => execute({
              type: "profile.role", id: p.id, role: value(f, "role") as "customer",
            })}>
              <h3>{p.display_name || p.id}</h3>
              <Field label="Role" name="role" value={p.role}>
                {["owner", "admin", "staff", "customer"].map((r) => <option key={r} value={r}>{label(r)}</option>)}
              </Field>
            </SaveForm>
          ))}
          {state.profiles.length < 2 && <p>No other registered accounts.</p>}
        </section>
      )}
    </>
  );
}
