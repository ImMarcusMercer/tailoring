import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyCommand,
  seedState,
  balance,
  paid,
  type Command,
  type Profile,
} from "../lib/shop";
const actor: Profile = {
  id: "demo-owner",
  display_name: "Owner",
  role: "owner",
};
const newOrder = (): Extract<Command, { type: "order.create" }> => ({
  type: "order.create",
  id: crypto.randomUUID(),
  customer_id: "CUS-1001",
  customerName: "Juan Dela Cruz",
  phone: "09175550142",
  design_id: "des-002",
  size: "XL",
  quantity: 2,
  measurement_profile_id: null,
  due_date: "2099-12-31",
  notes: "Test",
  custom: null,
  method: "shop",
  simulate: false,
});
test("order creation links customer/items/history and is idempotent", () => {
  const c = newOrder(),
    s = applyCommand(seedState(), c, actor),
    o = s.orders.find((o) => o.id === c.id)!;
  assert.equal(o.total, 2780);
  assert.equal(o.customer_id, "CUS-1001");
  assert.equal(
    s.order_items.find((i) => i.order_id === o.id)?.selected_size,
    "XL",
  );
  assert.equal(
    s.order_status_history.filter((h) => h.order_id === o.id).length,
    1,
  );
  assert.equal(applyCommand(s, c, actor).orders.length, s.orders.length);
});
test("payments cannot overpay or over-refund; workflow requires payment", () => {
  const order = newOrder();
  let s = applyCommand(seedState(), order, actor);
  const stage: Command = {
    type: "order.status",
    id: order.id,
    status: "payment_received",
    notes: "",
  };
  assert.throws(() => applyCommand(s, stage, actor), /payment/);
  const payment: Command = {
    type: "payment.record",
    id: crypto.randomUUID(),
    order_id: order.id,
    amount: 2780,
    method: "shop",
    reference: "receipt",
    status: "paid",
    provider: "demo",
  };
  s = applyCommand(s, payment, actor);
  assert.equal(paid(s, order.id), 2780);
  assert.equal(
    applyCommand(s, payment, actor).payments.length,
    s.payments.length,
  );
  assert.throws(
    () =>
      applyCommand(
        s,
        { ...payment, id: crypto.randomUUID(), amount: 1 },
        actor,
      ),
    /exceeds/,
  );
  assert.throws(
    () =>
      applyCommand(
        s,
        {
          ...payment,
          id: crypto.randomUUID(),
          amount: 2781,
          status: "refunded",
        },
        actor,
      ),
    /exceeds/,
  );
  s = applyCommand(s, stage, actor);
  assert.equal(
    s.orders.find((o) => o.id === order.id)?.status,
    "payment_received",
  );
});
test("stock is reserved per order; cancellation releases reservations", () => {
  let s = seedState();
  const id = s.orders[1].id,
    item = s.inventory_items[0].id;
  const cmd: Command = {
    type: "stock.record",
    id: crypto.randomUUID(),
    inventory_item_id: item,
    order_id: id,
    transaction_type: "reserve",
    quantity: 3,
    unit_cost: 0,
    notes: "Test",
  };
  const before = balance(s, item).available;
  s = applyCommand(s, cmd, actor);
  assert.equal(balance(s, item).available, before - 3);
  assert.throws(
    () =>
      applyCommand(
        s,
        {
          ...cmd,
          id: crypto.randomUUID(),
          transaction_type: "consume",
          quantity: 4,
        },
        actor,
      ),
    /Insufficient/,
  );
  s = applyCommand(
    s,
    {
      ...cmd,
      id: crypto.randomUUID(),
      transaction_type: "consume",
      quantity: 1,
    },
    actor,
  );
  assert.equal(balance(s, item, id).reserved, 2);
  s = applyCommand(
    s,
    { type: "order.status", id, status: "cancelled", notes: "Cancel" },
    actor,
  );
  assert.equal(balance(s, item, id).reserved, 0);
});
test("customers cannot mutate operations or order for another customer", () => {
  const customer: Profile = {
    id: "customer-account",
    role: "customer",
    display_name: "Customer",
  };
  assert.throws(
    () =>
      applyCommand(
        seedState(),
        { type: "delete", table: "customers", id: "CUS-1001" },
        customer,
      ),
    /Staff/,
  );
  assert.throws(
    () => applyCommand(seedState(), newOrder(), customer),
    /yourself/,
  );
});
