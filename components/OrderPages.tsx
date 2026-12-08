"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import PageHeader from "./PageHeader";
import {garmentLabel} from "@/lib/dress-styles";
import Garment3D from "./Garment3D";
import { useShop } from "./ShopProvider";
import { assetUrl } from "@/lib/assets";
import {shopDate} from '@/lib/shop-date';
import RefundWorkflow from './RefundWorkflow';
import {
  Field,
  SaveForm,
  Table,
  value,
  number,
  nullable,
  exportCSV,
} from "./ShopUI";
import {
  currency,
  isStaff,
  isAdmin,
  label,
  paid,
  sizes,
  statuses,
  jerseySexes,
  type CustomDesign,
  type JerseyDetail,
  type ShopOrder,
} from "@/lib/shop";


const CUSTOM_DRAFT_KEY = "salapang-custom-draft";
const SERVER_DRAFT_SENTINEL = "__server_draft_pending__";

function blankJerseyDetail(size: JerseyDetail["size"], sex: JerseyDetail["sex"] = "unisex"): JerseyDetail {
  return { size, surname: "", jersey_number: "", sex };
}

function formatOrderDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(`${value}T00:00:00`),
  );
}

function subscribeCustomDraft(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};

  const onStorage = (event: StorageEvent) => {
    if (event.key === CUSTOM_DRAFT_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function Orders() {
  const { state } = useShop();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const rows = state.orders.filter(
    (o) =>
      (!status || o.status === status) &&
      `${o.order_number} ${state.customers.find((c) => c.id === o.customer_id)?.full_name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Track orders, production stages and outstanding balances."
        action={
          <Link className="btn btn-primary" href="/designs">
            New order
          </Link>
        }
      />
      <div className="filters">
        <input
          className="input"
          aria-label="Search orders"
          placeholder="Order number or customer"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="select"
          aria-label="Filter order status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
        <button
          className="btn btn-ghost"
          onClick={() =>
            exportCSV("orders.csv", [
              ["Order", "Customer", "Status", "Total", "Paid", "Ready / pickup"],
              ...rows.map((o) => [
                o.order_number,
                state.customers.find((c) => c.id === o.customer_id)
                  ?.full_name || "",
                o.status,
                o.total,
                paid(state, o.id),
                formatOrderDate(o.due_date),
              ]),
            ])
          }
        >
          Export CSV
        </button>
      </div>
      <Table
        headings={[
          "Order",
          "Customer",
          "Design",
          "Total / balance",
          "Status",
          "Ready / pickup",
        ]}
        empty={!rows.length}
      >
        {[...rows].reverse().map((o) => (
          <tr key={o.id}>
            <td>
              <Link href={`/orders/${o.id}`}>
                <b>{o.order_number}</b>
              </Link>
            </td>
            <td>
              {state.customers.find((c) => c.id === o.customer_id)?.full_name}
            </td>
            <td>
              {state.order_items
                .filter((i) => i.order_id === o.id)
                .map((i) => (
                  <div key={i.id}>
                    {i.studio_snapshot?.dressStyle?`${i.garment_type} (${garmentLabel('Dress',i.studio_snapshot.dressStyle)})`:i.garment_type} · {i.selected_size} × {i.quantity}
                  </div>
                ))}
            </td>
            <td>
              {currency(o.total)}
              <div>{currency(o.status==='cancelled'?paid(state,o.id):o.total-paid(state,o.id))} {o.status==='cancelled'?'refund due':'remaining'}</div>
            </td>
            <td>
              <span className="badge">{label(o.status)}</span>
            </td>
            <td>{formatOrderDate(o.due_date)}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export function Checkout({
  designId,
  selectedSize,
  selectedSex = "unisex",
}: {
  designId: string;
  selectedSize: string;
  selectedSex?: string;
}) {
  const { state, user, execute } = useShop();
  const router = useRouter();
  const demoPaymentsEnabled =
    user.demo || process.env.NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS === "true";
  const design = state.designs.find((d) => d.id === designId && d.is_published);
  const availableSizes = design?.available_sizes || sizes;
  const size = availableSizes.includes(selectedSize as (typeof sizes)[number])
    ? (selectedSize as (typeof sizes)[number])
    : availableSizes[0] || "M";
  const [customer, setCustomer] = useState("");
  const [quantity, setQuantity] = useState(1);
  const initialSex = jerseySexes.includes(selectedSex as JerseyDetail["sex"]) ? selectedSex as JerseyDetail["sex"] : "unisex";
  const [jerseyDetails, setJerseyDetails] = useState<JerseyDetail[]>(() => [
    blankJerseyDetail(size, initialSex),
  ]);
  const customDraftRaw = useSyncExternalStore<string | null>(
    subscribeCustomDraft,
    () => (designId === "custom" ? sessionStorage.getItem(CUSTOM_DRAFT_KEY) : null),
    () => (designId === "custom" ? SERVER_DRAFT_SENTINEL : null),
  );
  const draftLoaded = customDraftRaw !== SERVER_DRAFT_SENTINEL;
  const custom = useMemo<CustomDesign | null>(() => {
    if (!customDraftRaw || customDraftRaw === SERVER_DRAFT_SENTINEL) return null;
    try {
      return JSON.parse(customDraftRaw) as CustomDesign;
    } catch {
      return null;
    }
  }, [customDraftRaw]);
  const [defaultDue] = useState(() =>
    shopDate(Date.now() + 7 * 86400000),
  );
  const [requestId] = useState(() => crypto.randomUUID());
  function changeQuantity(raw: string) {
    const next = Math.max(1, Math.min(100, Math.trunc(Number(raw) || 1)));
    setQuantity(next);
    setJerseyDetails((current) =>
      Array.from({ length: next }, (_, index) => current[index] || blankJerseyDetail(size, initialSex)),
    );
  }
  function updateJerseyDetail(index: number, patch: Partial<JerseyDetail>) {
    setJerseyDetails((current) =>
      current.map((detail, detailIndex) =>
        detailIndex === index ? { ...detail, ...patch } : detail,
      ),
    );
  }
  if (designId === "custom" && !draftLoaded)
    return (
      <>
        <PageHeader title="Checkout" subtitle="Loading your custom design…" />
        <section className="glass card" role="status">Preparing custom design…</section>
      </>
    );
  if (!design && !(designId === "custom" && custom))
    return (
      <>
        <PageHeader
          title="Checkout"
          subtitle="Choose a published design or finish your custom design first."
        />
        <Link className="btn btn-primary" href="/designs">
          Browse designs
        </Link>
      </>
    );
  const linkedCustomer = !isStaff(user.role)
    ? state.customers.find((candidate) => candidate.auth_user_id === user.id)
    : undefined;
  const selected = state.customers.find((candidate) => candidate.id === customer) || linkedCustomer;
  const name = design?.name || custom!.name,
    price = design?.base_price || 2200;
  return (
    <>
      <PageHeader
        title="Checkout"
        subtitle={
          demoPaymentsEnabled
            ? "Place your order. Optional simulated digital payment is clearly labeled and never charges money."
            : "Place your order. Staff will record payments after verifying receipt."
        }
      />
      <div className="checkout-layout">
        <section className="glass card checkout-summary">
          <h2>Order summary</h2>
          <p>
            <b>{name}</b> · Size {size}
          </p>
          <p>
            {currency(price)} × {quantity}
          </p>
          <h3>{currency(price * quantity)}</h3>
          <p>
            <b>Expected ready / pickup date:</b> {formatOrderDate(defaultDue)}
          </p>
          {custom && designId === "custom" && (
            <>
              <p>
                {custom.category} · {custom.fabric}
              </p>
              <p>{custom.notes}</p>
            </>
          )}
          <p>
            {user.demo
              ? "This order is saved for this session."
              : "This order is saved to your account."}
          </p>
        </section>
        <section className="glass card checkout-form-card">
          <SaveForm
            button="Place order"
            onSave={async (f) => {
              await execute({
                type: "order.create",
                id: requestId,
                customer_id: selected?.id || customer,
                customerName: selected?.full_name || value(f, "customerName"),
                phone: selected?.phone || value(f, "phone"),
                design_id: design?.id || null,
                size,
                quantity,
                jersey_details: jerseyDetails,
                measurement_profile_id: nullable(f, "measurement_profile_id"),
                due_date: value(f, "due_date"),
                notes: value(f, "notes"),
                custom: design ? null : custom,
                method: value(f, "method") as "shop",
                simulate: demoPaymentsEnabled && value(f, "simulate") === "true",
              });
              if (!design) sessionStorage.removeItem(CUSTOM_DRAFT_KEY);
              router.push(`/orders/${requestId}`);
            }}
          >
            <div className="form-grid">
              {isStaff(user.role) && (
                <label className="input-group">
                  <span>Existing customer</span>
                  <select
                    className="select"
                    value={customer}
                    onChange={(e) => setCustomer(e.target.value)}
                  >
                    <option value="">Create new customer</option>
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!selected && (
                <>
                  <Field
                    label="Customer name"
                    name="customerName"
                    value={user.demo ? "" : user.name}
                  />
                  <Field label="Contact number" name="phone" />
                </>
              )}
              <label className="input-group">
                <span>Quantity</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={quantity}
                  onChange={(e) => changeQuantity(e.target.value)}
                  required
                />
              </label>
              {quantity >= 1 && (
                <div className="bulk-jersey-details">
                  <div>
                    <h3>Jersey details</h3>
                    <p className="muted">
                      Enter the size, surname, jersey number, and sex for every jersey in this order.
                    </p>
                  </div>
                  <div className="bulk-jersey-list">
                    {jerseyDetails.map((detail, index) => (
                      <div className="bulk-jersey-row" key={index}>
                        <strong>Jersey {index + 1}</strong>
                        <label className="input-group">
                          <span>Size</span>
                          <select
                            className="select"
                            aria-label={`Jersey ${index + 1} size`}
                            value={detail.size}
                            onChange={(e) => updateJerseyDetail(index, { size: e.target.value as JerseyDetail["size"] })}
                            required
                          >
                            {availableSizes.map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                        </label>
                        <label className="input-group">
                          <span>Surname</span>
                          <input
                            className="input"
                            aria-label={`Jersey ${index + 1} surname`}
                            value={detail.surname}
                            pattern=".*\S.*"
                            maxLength={40}
                            onChange={(e) => updateJerseyDetail(index, { surname: e.target.value })}
                            required
                          />
                        </label>
                        <label className="input-group">
                          <span>Jersey number</span>
                          <input
                            className="input"
                            aria-label={`Jersey ${index + 1} number`}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]{1,2}"
                            maxLength={2}
                            value={detail.jersey_number}
                            onChange={(e) => updateJerseyDetail(index, { jersey_number: e.target.value.replace(/[^0-9]/g, "") })}
                            required
                          />
                        </label>
                        <label className="input-group">
                          <span>Sex</span>
                          <select
                            className="select"
                            aria-label={`Jersey ${index + 1} sex`}
                            value={detail.sex}
                            onChange={(e) => updateJerseyDetail(index, { sex: e.target.value as JerseyDetail["sex"] })}
                            required
                          >
                            {jerseySexes.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
                          </select>
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <Field
                label="Expected ready / pickup date"
                name="due_date"
                type="date"
                value={defaultDue}
                min={shopDate()}
              />
              <Field
                key={customer}
                label="Measurement profile"
                name="measurement_profile_id"
                required={false}
              >
                <option value="">Standard size / measure at fitting</option>
                {state.measurement_profiles
                  .filter(
                    (m) =>
                      m.customer_id ===
                      (customer ||
                        state.customers.find((c) => c.auth_user_id === user.id)
                          ?.id),
                  )
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Field>
              <Field label="Payment method" name="method" value="shop">
                <option value="shop">Pay at shop</option>
                <option value="bank">Bank transfer</option>
                <option value="ewallet">E-wallet</option>
                <option value="card">Card</option>
              </Field>
              {demoPaymentsEnabled && (
                <Field label="Payment simulation" name="simulate" value="false">
                  <option value="false">Leave unpaid</option>
                  <option value="true">
                    Simulate successful digital payment
                  </option>
                </Field>
              )}
              <Field
                label="Order notes"
                name="notes"
                type="textarea"
                required={false}
              />
            </div>
          </SaveForm>
        </section>
      </div>
    </>
  );
}

export function OrderDetails({ id }: { id: string }) {
  const { state, user, execute } = useShop();
  const o = state.orders.find((o) => o.id === id || o.order_number === id);
  if (!o)
    return (
      <>
        <PageHeader
          title="Order not found"
          subtitle="This order does not exist or is not accessible to your account."
        />
        <Link href="/orders" className="btn btn-primary">
          Back to orders
        </Link>
      </>
    );
  const customer = state.customers.find((c) => c.id === o.customer_id),
    totalPaid = paid(state, o.id);
  const next = statuses[statuses.indexOf(o.status) + 1];
  const history = state.order_status_history
    .filter((h) => h.order_id === o.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const orderItems = state.order_items.filter((i) => i.order_id === o.id);
  const individualItems = orderItems.flatMap((item) =>
    Array.from({ length: Math.max(1, item.quantity) }, (_, index) => ({
      size: item.jersey_details?.[index]?.size || item.selected_size,
      surname: item.jersey_details?.[index]?.surname || "Not recorded",
      jersey_number: item.jersey_details?.[index]?.jersey_number || "Not recorded",
      sex: item.jersey_details?.[index]?.sex || "Not recorded",
      itemId: item.id,
      itemNumber: index + 1,
    })),
  );
  return (
    <>
      <PageHeader
        title={o.order_number}
        subtitle={`${customer?.full_name || "Customer"} · ${label(o.status)}`}
        action={
          <button className="btn btn-ghost" onClick={() => window.print()}>
            Print order
          </button>
        }
      />
      <div className="grid-2">
        <section className="glass card">
          <h2>Production history</h2>
          <div className="timeline">
            {history.map((h) => (
              <div key={h.id} className="timeline-row done">
                <div className="timeline-dot">✓</div>
                <b>{label(h.to_status)}</b>
                <span>
                  {new Date(h.created_at).toLocaleString()} · {h.note}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="glass card">
          <h2>Order details</h2>
          <div className="mini-list">
            <div className="mini-row">
              <span>Customer</span>
              <b>
                {customer?.full_name} · {customer?.phone}
              </b>
            </div>
            <div className="mini-row">
              <span>Total</span>
              <b>{currency(o.total)}</b>
            </div>
            <div className="mini-row">
              <span>Received</span>
              <b>{currency(totalPaid)}</b>
            </div>
            <div className="mini-row">
              <span>{o.status==='cancelled'?'Refund due':'Outstanding'}</span>
              <b>{currency(o.status==='cancelled'?totalPaid:o.total-totalPaid)}</b>
            </div>
            <div className="mini-row">
              <span>{o.status==='cancelled'?'Original ready / pickup date':'Expected ready / pickup date'}</span>
              <b>{formatOrderDate(o.due_date)}</b>
            </div>
            <div className="mini-row">
              <span>Preferred payment</span>
              <b>{o.preferred_payment_method ? label(o.preferred_payment_method) : "—"}</b>
            </div>
          </div>
          <p className="muted">
            {o.status==='cancelled'?'This order is cancelled and is not available for pickup.':o.status==='completed'?'This order is completed.':'Pickup is available once the shop marks this order ready. The date above is an estimate.'}
          </p>
          <p>{o.notes}</p>
          {o.status==='cancelled' && totalPaid>0 && <p role="alert">This order is cancelled. {currency(totalPaid)} remains received and needs refund reconciliation. Cancellation does not transfer or refund money.</p>}
        </section>
      </div>
      {orderItems.length > 0 && (
        <section className="glass card editor individual-items-card">
          <h2>Individual item details</h2>
          <p className="muted">Each item in this order is listed below for production and fitting.</p>
          <Table headings={["#", "Surname", "Size", "Jersey number", "Sex"]} empty={false}>
            {individualItems.map((item) => (
              <tr key={`${item.itemId}-jersey-${item.itemNumber}`}>
                <td>{item.itemNumber}</td>
                <td>{item.surname}</td>
                <td>{item.size}</td>
                <td>{item.jersey_number}</td>
                <td>{item.sex[0].toUpperCase() + item.sex.slice(1)}</td>
              </tr>
            ))}
          </Table>
        </section>
      )}
      {orderItems.map((i) => (
          <section className="glass card editor" key={i.id}>
            <h2>
              {i.studio_snapshot?.dressStyle?`${i.garment_type} (${garmentLabel('Dress',i.studio_snapshot.dressStyle)})`:i.garment_type} · {i.selected_size} × {i.quantity}
            </h2>
            <p>{currency(i.unit_price)} per item</p>
            {i.studio_snapshot && <details><summary>View saved design revision {i.studio_snapshot.revision}</summary><p>This preview uses the artwork revision saved with this order.</p><div className="preview-3d"><Garment3D dressStyle={i.studio_snapshot.dressStyle} size={i.selected_size} category={i.studio_snapshot.category || state.designs.find(d=>d.id===i.design_id)?.category} atlasImage={assetUrl(i.studio_snapshot.atlasUrl)} atlasVariants={i.studio_snapshot.variantAtlases} /></div></details>}
            {i.measurement_profile_id && (
              <p>
                Measurements:{" "}
                {
                  state.measurement_profiles.find(
                    (m) => m.id === i.measurement_profile_id,
                  )?.name
                }
              </p>
            )}
            {i.custom_design && (
              <>
                <p>
                  {i.custom_design.fabric} · {i.custom_design.notes}
                </p>
                <div className="artwork-grid">
                  {[i.custom_design.front, i.custom_design.back]
                    .filter(Boolean)
                    .map((src, index) => {
                      const resolved = assetUrl(src, "custom-artwork");
                      return resolved ? (
                        <a key={index} href={resolved} target="_blank" rel="noreferrer">
                          <Image
                            unoptimized
                            width={260}
                            height={280}
                            src={resolved}
                            alt={index ? "Back artwork" : "Front artwork"}
                          />
                        </a>
                      ) : null;
                    })}
                </div>
              </>
            )}
          </section>
        ))}
      {isStaff(user.role) && !["completed", "cancelled"].includes(o.status) && (
        <section className="glass card editor">
          <h2>Update production</h2>
          <p className="muted">Production advances only while fully paid. Cancelling releases remaining stock reservations and scheduled fittings; record any money refunded separately.</p>
          <SaveForm button="Save order details" onSave={async f => execute({ type: "order.update", id: o.id, due_date: value(f,"due_date"), notes: value(f,"notes"), assigned_to: nullable(f,"assigned_to") })}>
            <div className="form-grid">
              <Field label="Ready / pickup date" name="due_date" type="date" value={o.due_date}/>
              <Field label="Assigned tailor" name="assigned_to" value={o.assigned_to || ""} required={false}><option value="">Unassigned</option>{state.profiles.filter(p => isStaff(p.role)).map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}</Field>
              <Field label="Production notes" name="notes" type="textarea" value={o.notes} required={false}/>
            </div>
          </SaveForm>
          <SaveForm
            key={o.status}
            button="Update status"
            onSave={async (f) =>
              execute({
                type: "order.status",
                id: o.id,
                status: value(f, "status") as ShopOrder["status"],
                notes: value(f, "notes"),
              })
            }
          >
            <div className="form-grid">
              <Field label="Next status" name="status">
                <option value={next}>{label(next)}</option>
                <option value="cancelled">Cancelled</option>
              </Field>
              <Field label="Status note" name="notes" required={false} />
            </div>
          </SaveForm>
        </section>
      )}
      <h2>Payments</h2>
      <PaymentTable orderId={o.id} />
      {isStaff(user.role) && <PaymentForm orderId={o.id} />}
      {isStaff(user.role) && <RefundWorkflow orderId={o.id}/>}
      <h2>Fittings</h2>
      {state.fittings
        .filter((f) => f.order_id === o.id)
        .map((f) => (
          <p key={f.id}>
            {new Date(f.scheduled_at).toLocaleString()} · {label(f.status)} ·{" "}
            {f.adjustment_notes}
          </p>
        ))}
      <Link className="btn btn-ghost" href="/fittings">
        View fitting schedule
      </Link>
    </>
  );
}

function PaymentTable({ orderId }: { orderId?: string }) {
  const { state } = useShop();
  const rows = state.payments.filter((p) => !orderId || p.order_id === orderId);
  return (
    <Table
      headings={[
        "Date",
        "Order",
        "Amount",
        "Method",
        "Status",
        "Reference / source",
      ]}
      empty={!rows.length}
    >
      {[...rows].reverse().map((p) => (
        <tr key={p.id}>
          <td>{new Date(p.created_at).toLocaleString()}</td>
          <td>
            <Link href={`/orders/${p.order_id}`}>
              {state.orders.find((o) => o.id === p.order_id)?.order_number}
            </Link>
          </td>
          <td>{currency(p.amount)}</td>
          <td>{label(p.method)}</td>
          <td>{label(p.status)}</td>
          <td>
            {p.reference}
            <div>
              {p.provider === "demo" ? "Simulation" : "Recorded receipt"}
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}
function PaymentForm({ orderId }: { orderId?: string }) {
  const { state, user, execute } = useShop();
  const [version, setVersion] = useState(0);
  return (
    <section className="glass card editor">
      <h2>Record payment or refund</h2>
      <p>
        Record only money already received or refunded. No money is transferred
        by this form.
      </p>
      <p className="muted">Bank, wallet and card records need the verified transaction reference. Reusing a recorded reference is blocked.</p>
      <SaveForm
        key={version}
        button="Save payment record"
        onDone={() => setVersion((v) => v + 1)}
        onSave={async (f) =>
          execute({
            type: "payment.record",
            id: value(f, "_requestId"),
            order_id: value(f, "order_id"),
            amount: number(f, "amount"),
            method: value(f, "method") as "shop",
            status: value(f, "status") as "paid",
            reference: value(f, "reference"),
            provider: user.demo ? "demo" : "manual",
          })
        }
      >
        <div className="form-grid">
          <Field label="Order" name="order_id" value={orderId}>
            <option value="">Select order</option>
            {state.orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} · {o.status==='cancelled'?'Refund due':'Balance'}{" "}
                {currency(o.status==='cancelled'?paid(state,o.id):o.total-paid(state,o.id))}
              </option>
            ))}
          </Field>
          <Field
            label="Amount"
            name="amount"
            type="number"
            min={0.01}
            step="0.01"
          />
          <Field label="Method" name="method">
            {["shop", "bank", "ewallet", "card"].map((m) => (
              <option key={m} value={m}>
                {m === "shop" ? "Cash / shop" : label(m)}
              </option>
            ))}
          </Field>
          <Field label="Record type" name="status">
            <option value="paid">Payment received</option>
            {isAdmin(user.role) && <option value="refunded">Refund issued</option>}
            <option value="failed">Failed attempt</option>
          </Field>
          <Field label="Receipt / reference" name="reference" />
        </div>
      </SaveForm>
    </section>
  );
}
export function Payments() {
  const { state, user } = useShop();
  const [show, setShow] = useState(false);
  return (
    <>
      <PageHeader
        title="Payments"
        subtitle="Recorded receipts, refunds and failed attempts. Simulation entries are labeled."
        action={
          isStaff(user.role) && (
            <button className="btn btn-primary" onClick={() => setShow(!show)}>
              Record payment
            </button>
          )
        }
      />
      <div className="grid-3">
        <section className="glass card">
          <h3>Net received</h3>
          <b>
            {currency(
              state.orders.reduce((sum, o) => sum + paid(state, o.id), 0),
            )}
          </b>
        </section>
        <section className="glass card">
          <h3>Outstanding (active orders)</h3>
          <b>
            {currency(
              state.orders
                .filter((o) => o.status !== "cancelled")
                .reduce((sum, o) => sum + o.total - paid(state, o.id), 0),
            )}
          </b>
        </section>
        <section className="glass card">
          <h3>Records</h3>
          <b>{state.payments.length}</b>
        </section>
      </div>
      {show && <PaymentForm />}
      {isStaff(user.role) && <RefundWorkflow/>}
      <div className="editor">
        <PaymentTable />
      </div>
    </>
  );
}
