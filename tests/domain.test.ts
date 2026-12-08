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
  jersey_details: [
    { size: "L", surname: "Dela Cruz", jersey_number: "8", sex: "unisex" },
    { size: "XL", surname: "Dela Cruz", jersey_number: "9", sex: "unisex" },
  ],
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
test("bulk orders retain each jersey's size, surname, number and sex", () => {
  const order = {
    ...newOrder(),
    id: crypto.randomUUID(),
    quantity: 3,
    jersey_details: [
      { size: "S" as const, surname: "Santos", jersey_number: "7", sex: "female" as const },
      { size: "M" as const, surname: "Reyes", jersey_number: "10", sex: "male" as const },
      { size: "L" as const, surname: "Lim", jersey_number: "99", sex: "unisex" as const },
    ],
  };
  const state = applyCommand(seedState(), order, actor);
  const item = state.order_items.find((entry) => entry.order_id === order.id)!;
  assert.deepEqual(item.jersey_details, order.jersey_details);
  assert.equal(item.quantity, 3);
  assert.equal(state.orders.find((entry) => entry.id === order.id)?.total, 4170);
});
test("bulk orders require details for every jersey", () => {
  assert.throws(
    () => applyCommand(seedState(), { ...newOrder(), quantity: 2, jersey_details: [] }, actor),
    /every jersey/i,
  );
});
test("single-quantity orders retain the jersey details", () => {
  const order = {
    ...newOrder(),
    id: crypto.randomUUID(),
    quantity: 1,
    jersey_details: [
      { size: "M" as const, surname: "Single", jersey_number: "12", sex: "male" as const },
    ],
  };
  const state = applyCommand(seedState(), order, actor);
  assert.deepEqual(
    state.order_items.find((item) => item.order_id === order.id)?.jersey_details,
    order.jersey_details,
  );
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
        { ...payment, id: crypto.randomUUID(), amount: 1, reference:'UNIQUE-OVERPAY-RECEIPT' },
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
