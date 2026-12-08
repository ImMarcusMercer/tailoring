"use client";
import {isCustomerRole} from "@/lib/permissions";
import { useState } from "react";
import Link from "next/link";
import PageHeader from "./PageHeader";
import { useShop } from "./ShopProvider";
import {
  Action,
  Field,
  SaveForm,
  Table,
  number,
  nullable,
  value,
} from "./ShopUI";
import {
  balance,
  currency,
  isAdmin,
  isStaff,
  label,
  type Customer,
  type Measurement,
  type Supplier,
  type InventoryItem,
  type Fitting,
} from "@/lib/shop";

export function Customers() {
  const { state, user, execute } = useShop();
  const [edit, setEdit] = useState<Customer | null | undefined>();
  const [search, setSearch] = useState("");
  if (!isStaff(user.role)) return <p role="alert">Staff access required.</p>;
  const rows = state.customers.filter((c) =>
    `${c.full_name} ${c.phone} ${c.email}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Customer contact details and order history."
        action={
          <button className="btn btn-primary" onClick={() => setEdit(null)}>
            Add customer
          </button>
        }
      />
      {edit !== undefined && (
        <section className="glass card editor">
          <h2>{edit ? "Edit customer" : "New customer"}</h2>
          <SaveForm
            key={edit?.id || "new"}
            button="Save customer"
            onDone={() => setEdit(undefined)}
            onSave={async (f) =>
              execute({
                type: "customer.save",
                data: {
                  id: edit?.id || value(f, "_requestId"),
                  full_name: value(f, "full_name"),
                  phone: value(f, "phone"),
                  email: value(f, "email"),
                  address: value(f, "address"),
                  auth_user_id: edit && !isAdmin(user.role) ? edit.auth_user_id : nullable(f, "auth_user_id"),
                },
              })
            }
          >
            <div className="form-grid">
              <Field
                label="Full name"
                name="full_name"
                value={edit?.full_name}
              />
              <Field label="Phone" name="phone" value={edit?.phone} />
              <Field
                label="Email"
                name="email"
                type="email"
                required={false}
                value={edit?.email}
              />
              <Field
                label="Address"
                name="address"
                required={false}
                value={edit?.address}
              />
              <Field
                label="Linked account"
                name="auth_user_id"
                value={edit?.auth_user_id || ""}
                disabled={Boolean(edit) && !isAdmin(user.role)}
                required={false}
              >
                <option value="">No linked account</option>
                {state.profiles
                  .filter((p) => isCustomerRole(p.role))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name || p.id}
                    </option>
                  ))}
              </Field>
            </div>
          </SaveForm>
          <button className="btn btn-ghost" onClick={() => setEdit(undefined)}>
            Cancel
          </button>
        </section>
      )}
      <input
        className="input filter"
        aria-label="Search customers"
        placeholder="Search customers"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <Table
        headings={["Customer", "Contact", "Measurements", "Orders", "Actions"]}
        empty={!rows.length}
      >
        {rows.map((c) => (
          <tr key={c.id}>
            <td>
              <b>{c.full_name}</b>
              <div>{c.address}</div>
            </td>
            <td>
              {c.phone}
              <div>{c.email}</div>
            </td>
            <td>
              <Link href="/measurements">
                {
                  state.measurement_profiles.filter(
                    (m) => m.customer_id === c.id,
                  ).length
                }{" "}
                profiles
              </Link>
            </td>
            <td>
              {state.orders
                .filter((o) => o.customer_id === c.id)
                .map((o) => (
                  <div key={o.id}>
                    <Link href={`/orders/${o.id}`}>{o.order_number}</Link>
                  </div>
                ))}
            </td>
            <td>
              <button className="btn btn-ghost" onClick={() => setEdit(c)}>
                Edit
              </button>
              <Action
                danger
                run={() =>
                  execute({ type: "delete", table: "customers", id: c.id })
                }
              >
                Delete
              </Action>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export function Measurements() {
  const { state, user, execute } = useShop();
  const [edit, setEdit] = useState<Measurement | null | undefined>();
  return (
    <>
      <PageHeader
        title="Measurements"
        subtitle="Reusable measurements in inches, linked to customers and orders."
        action={
          isStaff(user.role) && (
            <button className="btn btn-primary" onClick={() => setEdit(null)}>
              Add measurements
            </button>
          )
        }
      />
      {edit !== undefined && (
        <section className="glass card editor">
          <SaveForm
            key={edit?.id || "new"}
            button="Save measurements"
            onDone={() => setEdit(undefined)}
            onSave={async (f) =>
              execute({
                type: "measurement.save",
                data: {
                  id: edit?.id || value(f, "_requestId"),
                  customer_id: value(f, "customer_id"),
                  name: value(f, "name"),
                  garment_type: value(f, "garment_type"),
                  measurements: {
                    chest: number(f, "chest"),
                    waist: number(f, "waist"),
                    shoulder: number(f, "shoulder"),
                    sleeve: number(f, "sleeve"),
                    length: number(f, "length"),
                  },
                  notes: value(f, "notes"),
                },
              })
            }
          >
            <div className="form-grid">
              <Field
                label="Customer"
                name="customer_id"
                value={edit?.customer_id}
              >
                <option value="">Select customer</option>
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </Field>
              <Field label="Profile name" name="name" value={edit?.name} />
              <Field
                label="Garment type"
                name="garment_type"
                value={edit?.garment_type || "Shirt"}
              />
              {(
                [
                  ["chest", 20, 80, 38],
                  ["waist", 18, 80, 32],
                  ["shoulder", 8, 35, 17],
                  ["sleeve", 10, 45, 24],
                  ["length", 15, 70, 29],
                ] as const
              ).map(([key, min, max, initial]) => (
                <Field
                  key={key}
                  label={`${label(key)} (in)`}
                  name={key}
                  type="number"
                  min={min}
                  max={max}
                  step="0.1"
                  value={edit?.measurements[key] ?? initial}
                />
              ))}
              <Field
                label="Notes"
                name="notes"
                type="textarea"
                required={false}
                value={edit?.notes}
              />
            </div>
          </SaveForm>
          <button className="btn btn-ghost" onClick={() => setEdit(undefined)}>
            Cancel
          </button>
        </section>
      )}
      <Table
        headings={[
          "Customer",
          "Profile",
          "Measurements (in)",
          "Notes",
          "Actions",
        ]}
        empty={!state.measurement_profiles.length}
      >
        {state.measurement_profiles.map((m) => (
          <tr key={m.id}>
            <td>
              {state.customers.find((c) => c.id === m.customer_id)?.full_name}
            </td>
            <td>
              {m.name}
              <div>{m.garment_type}</div>
            </td>
            <td>
              {Object.entries(m.measurements).map(([k, v]) => (
                <div key={k}>
                  {label(k)}: {v}
                </div>
              ))}
            </td>
            <td>{m.notes}</td>
            <td>
              {isStaff(user.role) && (
                <>
                  <button className="btn btn-ghost" onClick={() => setEdit(m)}>
                    Edit
                  </button>
                  <Action
                    danger
                    run={() =>
                      execute({
                        type: "delete",
                        table: "measurement_profiles",
                        id: m.id,
                      })
                    }
                  >
                    Delete
                  </Action>
                </>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export function Suppliers() {
  const { state, user, execute } = useShop();
  const [edit, setEdit] = useState<Supplier | null | undefined>();
  if (!isStaff(user.role)) return <p role="alert">Staff access required.</p>;
  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle="Supplier contacts, lead times and linked inventory."
        action={
          isAdmin(user.role) && (
            <button className="btn btn-primary" onClick={() => setEdit(null)}>
              Add supplier
            </button>
          )
        }
      />
      {edit !== undefined && (
        <section className="glass card editor">
          <SaveForm
            key={edit?.id || "new"}
            button="Save supplier"
            onDone={() => setEdit(undefined)}
            onSave={async (f) =>
              execute({
                type: "supplier.save",
                data: {
                  id: edit?.id || value(f, "_requestId"),
                  name: value(f, "name"),
                  contact_person: value(f, "contact_person"),
                  phone: value(f, "phone"),
                  email: value(f, "email"),
                  lead_time_days: number(f, "lead_time_days"),
                  notes: value(f, "notes"),
                },
              })
            }
          >
            <div className="form-grid">
              <Field label="Supplier name" name="name" value={edit?.name} />
              <Field
                label="Contact person"
                name="contact_person"
                value={edit?.contact_person}
                required={false}
              />
              <Field
                label="Phone"
                name="phone"
                value={edit?.phone}
                required={false}
              />
              <Field
                label="Email"
                name="email"
                type="email"
                value={edit?.email}
                required={false}
              />
              <Field
                label="Lead time (days)"
                name="lead_time_days"
                type="number"
                min={0}
                max={365}
                value={edit?.lead_time_days ?? 3}
              />
              <Field
                label="Notes"
                name="notes"
                type="textarea"
                required={false}
                value={edit?.notes}
              />
            </div>
          </SaveForm>
          <button className="btn btn-ghost" onClick={() => setEdit(undefined)}>
            Cancel
          </button>
        </section>
      )}
      <Table
        headings={["Supplier", "Contact", "Lead time", "Items", "Actions"]}
        empty={!state.suppliers.length}
      >
        {state.suppliers.map((s) => (
          <tr key={s.id}>
            <td>
              {s.name}
              <div>{s.notes}</div>
            </td>
            <td>
              {s.contact_person}
              <div>{s.phone}</div>
              {s.email}
            </td>
            <td>{s.lead_time_days} days</td>
            <td>
              {
                state.inventory_items.filter((i) => i.supplier_id === s.id)
                  .length
              }
            </td>
            <td>
              {isAdmin(user.role) && (
                <>
                  <button className="btn btn-ghost" onClick={() => setEdit(s)}>
                    Edit
                  </button>
                  <Action
                    danger
                    run={() =>
                      execute({ type: "delete", table: "suppliers", id: s.id })
                    }
                  >
                    Delete
                  </Action>
                </>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export function Inventory() {
  const { state, user, execute } = useShop();
  const [edit, setEdit] = useState<InventoryItem | null | undefined>();
  const [movement, setMovement] = useState(false);
  const [filter, setFilter] = useState("");
  if (!isStaff(user.role)) return <p role="alert">Staff access required.</p>;
  const rows = state.inventory_items.filter((i) =>
    `${i.sku} ${i.name}`.toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Reserve stock for an order, consume reservations, and record purchases and adjustments."
        action={
          <div className="kpi-row">
            <button
              className="btn btn-primary"
              onClick={() => setMovement(!movement)}
            >
              Record stock movement
            </button>
            {isAdmin(user.role) && (
              <button className="btn btn-ghost" onClick={() => setEdit(null)}>
                Add item
              </button>
            )}
          </div>
        }
      />
      {edit !== undefined && (
        <section className="glass card editor">
          <SaveForm
            key={edit?.id || "new"}
            button="Save item"
            onDone={() => setEdit(undefined)}
            onSave={async (f) =>
              execute({
                type: "inventory.save",
                data: {
                  id: edit?.id || value(f, "_requestId"),
                  sku: value(f, "sku"),
                  name: value(f, "name"),
                  category: value(f, "category"),
                  unit: value(f, "unit"),
                  reorder_level: number(f, "reorder_level"),
                  default_cost: number(f, "default_cost"),
                  supplier_id: nullable(f, "supplier_id"),
                  is_active: value(f, "is_active") === "true",
                },
              })
            }
          >
            <div className="form-grid">
              <Field label="SKU" name="sku" value={edit?.sku} />
              <Field label="Item name" name="name" value={edit?.name} />
              <Field
                label="Category"
                name="category"
                value={edit?.category || "Fabric"}
              />
              <Field label="Unit" name="unit" value={edit?.unit || "m"} />
              <Field
                label="Reorder level"
                name="reorder_level"
                type="number"
                min={0}
                step="0.001"
                value={edit?.reorder_level ?? 10}
              />
              <Field
                label="Unit cost"
                name="default_cost"
                type="number"
                min={0}
                step="0.01"
                value={edit?.default_cost ?? 0}
              />
              <Field
                label="Supplier"
                name="supplier_id"
                value={edit?.supplier_id || ""}
                required={false}
              >
                <option value="">No supplier</option>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Field>
              <Field
                label="Availability"
                name="is_active"
                value={String(edit?.is_active ?? true)}
              >
                <option value="true">Active</option>
                <option value="false">Archived</option>
              </Field>
            </div>
          </SaveForm>
          <button className="btn btn-ghost" onClick={() => setEdit(undefined)}>
            Cancel
          </button>
        </section>
      )}
      {movement && (
        <section className="glass card editor">
          <h2>Stock movement</h2>
          <SaveForm
            button="Save movement"
            onDone={() => setMovement(false)}
            onSave={async (f) =>
              execute({
                type: "stock.record",
                id: value(f, "_requestId"),
                inventory_item_id: value(f, "inventory_item_id"),
                order_id: nullable(f, "order_id"),
                transaction_type: value(f, "transaction_type") as "purchase",
                quantity: number(f, "quantity"),
                unit_cost: number(f, "unit_cost"),
                notes: value(f, "notes"),
              })
            }
          >
            <div className="form-grid">
              <Field label="Inventory item" name="inventory_item_id">
                <option value="">Select item</option>
                {state.inventory_items
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit}){!i.is_active?' · inactive: release/return only':''}
                    </option>
                  ))}
              </Field>
              <Field label="Movement" name="transaction_type">
                {[
                  "purchase",
                  "reserve",
                  "release",
                  "consume",
                  "adjustment_in",
                  "adjustment_out",
                  "return",
                ].map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </Field>
              <Field
                label="Order (required for reserve/release/consume/return)"
                name="order_id"
                required={false}
              >
                <option value="">No order</option>
                {state.orders
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_number} · {label(o.status)}
                    </option>
                  ))}
              </Field>
              <Field
                label="Quantity"
                name="quantity"
                type="number"
                min={0.001}
                step="0.001"
              />
              <Field
                label="Unit cost"
                name="unit_cost"
                type="number"
                min={0}
                step="0.01"
                value={0}
              />
              <Field label="Reason / reference" name="notes" type="textarea" />
            </div>
          </SaveForm>
        </section>
      )}
      <input
        className="input filter"
        placeholder="Search stock"
        aria-label="Search stock"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <Table
        headings={[
          "SKU / item",
          "On hand",
          "Reserved",
          "Available",
          "Reorder",
          "Actions",
        ]}
        empty={!rows.length}
      >
        {rows.map((i) => {
          const b = balance(state, i.id);
          return (
            <tr key={i.id}>
              <td>
                <b>{i.sku}</b>
                <div>
                  {i.name}
                  {!i.is_active && " (archived)"}
                </div>
              </td>
              <td>
                {b.onHand} {i.unit}
              </td>
              <td>{b.reserved}</td>
              <td>{b.available}</td>
              <td>
                <span
                  className={`badge ${b.available < i.reorder_level ? "danger" : "success"}`}
                >
                  {b.available < i.reorder_level ? "Reorder" : "Healthy"} ·{" "}
                  {i.reorder_level}
                </span>
              </td>
              <td>
                {isAdmin(user.role) && (
                  <button className="btn btn-ghost" onClick={() => setEdit(i)}>
                    Edit
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </Table>
      <h2>Stock ledger</h2>
      <Table
        headings={[
          "Date",
          "Item",
          "Movement",
          "Quantity",
          "Order",
          "Cost",
          "Notes",
        ]}
        empty={!state.inventory_transactions.length}
      >
        {[...state.inventory_transactions]
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((t) => (
            <tr key={t.id}>
              <td>{new Date(t.created_at).toLocaleString()}</td>
              <td>
                {
                  state.inventory_items.find(
                    (i) => i.id === t.inventory_item_id,
                  )?.name
                }
              </td>
              <td>{label(t.transaction_type)}</td>
              <td>{t.quantity}</td>
              <td>
                {state.orders.find((o) => o.id === t.order_id)?.order_number ||
                  "—"}
              </td>
              <td>{currency(t.unit_cost || 0)}</td>
              <td>{t.notes}</td>
            </tr>
          ))}
      </Table>
    </>
  );
}

export function Fittings() {
  const { state, user, execute } = useShop();
  const [edit, setEdit] = useState<Fitting | null | undefined>();
  const localTime = (iso: string) => {
    const date = new Date(iso);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  return (
    <>
      <PageHeader
        title="Fittings"
        subtitle="Appointments and alteration notes for each order."
        action={
          isStaff(user.role) && (
            <button className="btn btn-primary" onClick={() => setEdit(null)}>
              Schedule fitting
            </button>
          )
        }
      />
      {edit !== undefined && (
        <section className="glass card editor">
          <SaveForm
            key={edit?.id || "new"}
            button="Save fitting"
            onDone={() => setEdit(undefined)}
            onSave={async (f) =>
              execute({
                type: "fitting.save",
                data: {
                  id: edit?.id || value(f, "_requestId"),
                  order_id: value(f, "order_id"),
                  scheduled_at: new Date(
                    value(f, "scheduled_at"),
                  ).toISOString(),
                  status: value(f, "status") as Fitting["status"],
                  notes: value(f, "notes"),
                  adjustment_notes: value(f, "adjustment_notes"),
                },
              })
            }
          >
            <div className="form-grid">
              <Field label="Order" name="order_id" value={edit?.order_id}>
                <option value="">Choose order</option>
                {state.orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number} ·{" "}
                    {
                      state.customers.find((c) => c.id === o.customer_id)
                        ?.full_name
                    }
                  </option>
                ))}
              </Field>
              <Field
                label="Date and time"
                name="scheduled_at"
                type="datetime-local"
                value={edit ? localTime(edit.scheduled_at) : undefined}
              />
              <Field
                label="Status"
                name="status"
                value={edit?.status || "scheduled"}
              >
                {["scheduled", "completed", "cancelled", "no_show"].map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </Field>
              <Field
                label="Notes"
                name="notes"
                type="textarea"
                required={false}
                value={edit?.notes}
              />
              <Field
                label="Alteration notes"
                name="adjustment_notes"
                type="textarea"
                required={false}
                value={edit?.adjustment_notes}
              />
            </div>
          </SaveForm>
          <button className="btn btn-ghost" onClick={() => setEdit(undefined)}>
            Cancel
          </button>
        </section>
      )}
      <Table
        headings={[
          "Order",
          "Schedule",
          "Status",
          "Notes / alterations",
          "Actions",
        ]}
        empty={!state.fittings.length}
      >
        {[...state.fittings]
          .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
          .map((f) => (
            <tr key={f.id}>
              <td>
                <Link href={`/orders/${f.order_id}`}>
                  {state.orders.find((o) => o.id === f.order_id)?.order_number}
                </Link>
              </td>
              <td>{new Date(f.scheduled_at).toLocaleString()}</td>
              <td>{label(f.status)}</td>
              <td>
                {f.notes}
                <div>{f.adjustment_notes}</div>
              </td>
              <td>
                {isStaff(user.role) && (
                  <>
                    <button
                      className="btn btn-ghost"
                      onClick={() => setEdit(f)}
                    >
                      Edit
                    </button>
                    <Action
                      danger
                      run={() =>
                        execute({ type: "delete", table: "fittings", id: f.id })
                      }
                    >
                      Delete
                    </Action>
                  </>
                )}
              </td>
            </tr>
          ))}
      </Table>
    </>
  );
}
