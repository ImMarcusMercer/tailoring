import { z } from "zod";
import {
  designs as sampleDesigns,
  customers as sampleCustomers,
  orders as sampleOrders,
  inventory as sampleInventory,
  suppliers as sampleSuppliers,
} from "./demo-data";
import {accountRoles,type Role} from "./types";
import {shopDate,validCalendarDate} from './shop-date';
import {paymentReferenceKey} from './payment-reference';
import {modelPoses} from './model-pose-options';

export const statuses = [
  "confirmed",
  "payment_received",
  "measurements_confirmed",
  "cutting",
  "sewing",
  "fitting",
  "finishing",
  "ready",
  "completed",
  "cancelled",
] as const;
export const sizes = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const jerseySexes = ["male", "female", "unisex"] as const;
const id = z.string().min(1);
const text = z.string().trim().min(2).max(200);
const notes = z.string().trim().max(2000).default("");
const money = z.coerce.number().finite().min(0).max(10000000).multipleOf(0.01);
const calendarDate=z.string().refine(validCalendarDate,'Enter a valid calendar date.');
export const customerSchema = z.object({
  id,
  full_name: text,
  phone: z.string().trim().min(7).max(40),
  email: z.string().email().or(z.literal("")).default(""),
  address: notes,
  auth_user_id: z.string().nullable().default(null),
});
export const measurementSchema = z.object({
  id,
  customer_id: id,
  name: text,
  garment_type: text,
  measurements: z.object({
    chest: z.coerce.number().min(20).max(80),
    waist: z.coerce.number().min(18).max(80),
    shoulder: z.coerce.number().min(8).max(35),
    sleeve: z.coerce.number().min(10).max(45),
    length: z.coerce.number().min(15).max(70),
  }),
  notes,
});
export const supplierSchema = z.object({
  id,
  name: text,
  contact_person: z.string().max(200),
  phone: z.string().max(40),
  email: z.string().email().or(z.literal("")),
  lead_time_days: z.coerce.number().int().min(0).max(365),
  notes,
});
export const inventorySchema = z.object({
  id,
  sku: text,
  name: text,
  category: text,
  unit: z.string().trim().min(1).max(20),
  reorder_level: z.coerce.number().min(0),
  default_cost: money,
  supplier_id: z.string().nullable(),
  is_active: z.boolean().default(true),
});
export const designSchema = z.object({
  catalog_pose: z.enum(modelPoses).optional(),
  id,
  name: text,
  category: text,
  description: z.string().trim().min(10).max(2000),
  base_price: money.positive(),
  fabric: text,
  front_asset_path: z.string().nullable(),
  back_asset_path: z.string().nullable(),
  model_asset_path: z.string().nullable().default(null),
  studio_snapshot: z.object({ draftId:z.string(), revision:z.number(), templateVersion:z.string(), category:z.string().optional(), dressStyle:z.string().optional(), atlasUrl:z.string(), variantAtlases:z.record(z.string(),z.string()).optional(), document:z.unknown().optional() }).nullable().optional(),
  is_published: z.boolean(),
  available_sizes: z
    .array(z.enum(sizes))
    .min(1)
    .default([...sizes]),
});
export const fittingSchema = z.object({
  id,
  order_id: id,
  scheduled_at: z.string().datetime(),
  status: z.enum(["scheduled", "completed", "cancelled", "no_show"]),
  notes,
  adjustment_notes: notes,
});
const artwork = z
  .string()
  .max(1500000)
  .regex(
    /^(https:\/\/|data:image\/(?:png|jpeg|webp);base64,|asset:\/\/custom-artwork\/[A-Za-z0-9._/-]+$)/,
    "Invalid artwork reference.",
  )
  .refine((value) => !value.includes(".."), "Invalid artwork path.");
export const customSchema = z.object({
  name: text,
  fabric: text,
  front: artwork,
  back: artwork,
  notes,
  category: text,
});
export const jerseyDetailSchema = z.object({
  size: z.enum(sizes),
  surname: z.string().trim().min(1).max(40),
  jersey_number: z.string().trim().regex(/^\d{1,2}$/, "Use a jersey number from 0 to 99."),
  sex: z.enum(jerseySexes),
});
const commandUnion = z.discriminatedUnion("type", [
  z.object({ type: z.literal("customer.save"), data: customerSchema }),
  z.object({ type: z.literal("measurement.save"), data: measurementSchema }),
  z.object({ type: z.literal("supplier.save"), data: supplierSchema }),
  z.object({ type: z.literal("inventory.save"), data: inventorySchema }),
  z.object({ type: z.literal("design.save"), data: designSchema }),
  z.object({ type: z.literal("design.pose"), id, pose: z.enum(modelPoses) }),
  z.object({ type: z.literal("fitting.save"), data: fittingSchema }),
  z.object({
    type: z.literal("delete"),
    table: z.enum([
      "customers",
      "measurement_profiles",
      "suppliers",
      "fittings",
    ]),
    id,
  }),
  z.object({
    type: z.literal("order.create"),
    id,
    customer_id: z.string().default(""),
    customerName: text,
    phone: z.string().min(7).max(40),
    design_id: z.string().nullable(),
    size: z.enum(sizes),
    quantity: z.coerce.number().int().min(1).max(100),
    jersey_details: z.array(jerseyDetailSchema).max(100).optional(),
    measurement_profile_id: z.string().nullable(),
    due_date: calendarDate,
    notes,
    custom: customSchema.nullable(),
    method: z.enum(["shop", "bank", "ewallet", "card"]),
    simulate: z.boolean(),
  }),
  z.object({
    type: z.literal("order.status"),
    id,
    status: z.enum(statuses),
    notes,
  }),
  z.object({ type: z.literal("order.update"), id, due_date: calendarDate, notes, assigned_to: z.string().nullable() }),
  z.object({
    type: z.literal("payment.record"),
    id,
    order_id: id,
    amount: money.positive(),
    method: z.enum(["shop", "bank", "ewallet", "card"]),
    reference: z.string().max(200),
    status: z.enum(["paid", "failed", "refunded"]),
    provider: z.enum(["manual", "demo"]),
    refund_request_id: z.string().nullable().optional(),
  }),
  z.object({type:z.literal('refund.request'),id,order_id:id,amount:money.positive(),method:z.enum(['shop','bank','ewallet','card']),reason:z.string().trim().min(5).max(2000)}),
  z.object({type:z.literal('refund.review'),id,decision:z.enum(['approved','rejected']),note:z.string().max(2000).default('')}),
  z.object({
    type: z.literal("stock.record"),
    id,
    inventory_item_id: id,
    order_id: z.string().nullable(),
    transaction_type: z.enum([
      "purchase",
      "reserve",
      "release",
      "consume",
      "adjustment_in",
      "adjustment_out",
      "return",
    ]),
    quantity: z.coerce.number().finite().positive().max(1000000).multipleOf(0.001),
    unit_cost: money,
    notes,
  }),
  z.object({
    type: z.literal("review.save"),
    id,
    design_id: id,
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(3).max(1200),
  }),
  z.object({
    type: z.literal("review.moderate"),
    id,
    is_visible: z.boolean(),
  }),
  z.object({
    type: z.literal("profile.role"),
    id,
    role: z.enum(accountRoles),
  }),
]);
export const commandSchema = commandUnion.superRefine((command, ctx) => {
  if (command.type === "order.create" && command.jersey_details?.length !== command.quantity) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["jersey_details"],
      message: "Enter size, surname, jersey number, and sex for every jersey.",
    });
  }
});
export type Command = z.infer<typeof commandSchema>;
export type Customer = z.infer<typeof customerSchema>;
export type Measurement = z.infer<typeof measurementSchema>;
export type Supplier = z.infer<typeof supplierSchema>;
export type InventoryItem = z.infer<typeof inventorySchema>;
export type ShopDesign = z.infer<typeof designSchema>;
export type Fitting = z.infer<typeof fittingSchema>;
export type CustomDesign = z.infer<typeof customSchema>;
export type JerseyDetail = z.infer<typeof jerseyDetailSchema>;
export type ShopOrder = {
  assigned_to?: string | null;
  preferred_payment_method?: string | null;
  id: string;
  order_number: string;
  customer_id: string;
  status: (typeof statuses)[number];
  subtotal: number;
  total: number;
  due_date: string;
  notes: string;
  created_at: string;
};
export type OrderItem = {
  studio_snapshot?: ShopDesign["studio_snapshot"];
  id: string;
  order_id: string;
  design_id: string | null;
  garment_type: string;
  selected_size: string;
  measurement_profile_id: string | null;
  quantity: number;
  unit_price: number;
  custom_design: CustomDesign | null;
  jersey_details: JerseyDetail[] | null;
  instructions: string;
};
export type Payment = {
  id: string;
  order_id: string;
  amount: number;
  method: string;
  reference: string;
  status: string;
  provider: string;
  created_at: string;
};
export type Stock = {
  id: string;
  inventory_item_id: string;
  order_id: string | null;
  transaction_type: string;
  quantity: number;
  unit_cost: number;
  notes: string;
  created_at: string;
};
export type History = {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  note: string;
  created_at: string;
};
export type Review = {
  id: string;
  design_id: string;
  author_id: string;
  rating: number;
  comment: string;
  is_visible: boolean;
};
export type Profile = { id: string; display_name: string; role: Role; phone?: string };
export type Audit = {
  id: string;
  actor_id: string;
  action: string;
  entity_table: string;
  entity_id: string;
  new_data: unknown;
  old_data: unknown;
  created_at: string;
};
export type RefundRequest={id:string;order_id:string;requested_by:string;amount:number;method:'shop'|'bank'|'ewallet'|'card';reason:string;status:'pending'|'approved'|'rejected'|'recorded';reviewed_by?:string|null;review_note:string;reviewed_at?:string|null;payment_id?:string|null;created_at:string};
export type ShopState = {
  customers: Customer[];
  measurement_profiles: Measurement[];
  suppliers: Supplier[];
  inventory_items: InventoryItem[];
  designs: ShopDesign[];
  fittings: Fitting[];
  orders: ShopOrder[];
  order_items: OrderItem[];
  payments: Payment[];
  refund_requests?: RefundRequest[];
  inventory_transactions: Stock[];
  order_status_history: History[];
  design_reviews: Review[];
  profiles: Profile[];
  audit_logs: Audit[];
  transaction_requests?: Record<string,{actor_id:string;command:Command}>;
};
export const tables = [
  "customers",
  "measurement_profiles",
  "suppliers",
  "inventory_items",
  "designs",
  "fittings",
  "orders",
  "order_items",
  "payments",
  "refund_requests",
  "inventory_transactions",
  "order_status_history",
  "design_reviews",
  "profiles",
  "audit_logs",
] as const;
export const emptyState = (): ShopState => ({
  customers: [],
  measurement_profiles: [],
  suppliers: [],
  inventory_items: [],
  designs: [],
  fittings: [],
  orders: [],
  order_items: [],
  payments: [],
  refund_requests: [],
  inventory_transactions: [],
  order_status_history: [],
  design_reviews: [],
  profiles: [],
  audit_logs: [],
});
export const isStaff = (role: Role) => ["staff","admin","owner"].includes(role);
export const isAdmin = (role: Role) => role === "owner" || role === "admin";
export const currency = (value: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(
    value,
  );
export const label = (value: string) =>
  value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
export const paid = (state: ShopState, orderId: string) =>
  Math.round(
    state.payments
      .filter((p) => p.order_id === orderId)
      .reduce(
        (sum, p) =>
          sum +
          (["paid", "deposit"].includes(p.status)
            ? Number(p.amount)
            : p.status === "refunded"
              ? -Number(p.amount)
              : 0),
        0,
      ) * 100,
  ) / 100;
export function balance(state: ShopState, itemId: string, orderId?: string) {
  let onHand = 0,
    reserved = 0;
  for (const t of state.inventory_transactions.filter(
    (t) =>
      t.inventory_item_id === itemId && (!orderId || t.order_id === orderId),
  )) {
    const q = Number(t.quantity);
    if (
      ["opening", "purchase", "adjustment_in", "return"].includes(
        t.transaction_type,
      )
    )
      onHand += q;
    if (["consume", "adjustment_out"].includes(t.transaction_type)) onHand -= q;
    if (t.transaction_type === "reserve") reserved += q;
    if (["release", "consume"].includes(t.transaction_type)) reserved -= q;
  }
  return {
    onHand: Math.round(onHand * 1000) / 1000,
    reserved: Math.round(reserved * 1000) / 1000,
    available: Math.round((onHand - reserved) * 1000) / 1000,
  };
}

export function seedState(): ShopState {
  const s = emptyState();
  const time = "2026-09-10T08:00:00.000Z";
  s.profiles = [
    { id: "demo-owner", display_name: "Demo Owner", role: "owner" },
  ];
  s.customers = sampleCustomers.map((c) => ({
    id: c.id,
    full_name: c.name,
    phone: c.contact,
    email: "",
    address: "",
    auth_user_id: null,
  }));
  s.designs = sampleDesigns.map((d) => ({
    id: d.id,
    name: d.name,
    category: d.category,
    description: d.description,
    base_price: d.price,
    fabric: d.fabric,
    front_asset_path: null,
    back_asset_path: null,
    model_asset_path: null,
    is_published: true,
    available_sizes: [...sizes],
  }));
  s.design_reviews = sampleDesigns.flatMap((d) =>
    d.comments.map((c) => ({
      id: c.id,
      design_id: d.id,
      author_id: c.author,
      rating: c.rating,
      comment: c.body,
      is_visible: true,
    })),
  );
  s.orders = sampleOrders.map((o, i) => ({
    id: o.id,
    order_number: o.id,
    customer_id: s.customers[i].id,
    status: o.status.toLowerCase() as ShopOrder["status"],
    subtotal: o.amount,
    total: o.amount,
    due_date: `2026-09-${15 + i}`,
    notes: "",
    created_at: time,
  }));
  s.order_items = sampleOrders.map((o, i) => ({
    id: `item-${i}`,
    order_id: o.id,
    design_id: s.designs.find((d) => d.name === o.design)?.id || null,
    garment_type: o.design,
    selected_size: o.size,
    measurement_profile_id: null,
    quantity: 1,
    unit_price: o.amount,
    custom_design: null,
    jersey_details: null,
    instructions: "",
  }));
  s.order_status_history = s.orders.map((o) => ({
    id: o.id,
    order_id: o.id,
    from_status: null,
    to_status: o.status,
    note: "Imported sample order",
    created_at: time,
  }));
  s.suppliers = sampleSuppliers.map((v, i) => ({
    id: `supplier-${i}`,
    name: v.name,
    contact_person: v.contact,
    phone: v.phone,
    email: "",
    lead_time_days: i + 2,
    notes: v.items,
  }));
  s.inventory_items = sampleInventory.map((v, i) => ({
    id: v.sku,
    sku: v.sku,
    name: v.name,
    category: v.category,
    unit: v.unit,
    reorder_level: v.reorder,
    default_cost: 0,
    supplier_id: s.suppliers[i % 3].id,
    is_active: true,
  }));
  s.inventory_transactions = sampleInventory.flatMap((v, i) => [
    {
      id: `${i}-open`,
      inventory_item_id: v.sku,
      order_id: null,
      transaction_type: "opening",
      quantity: v.onHand,
      unit_cost: 0,
      notes: "Opening stock",
      created_at: time,
    },
    {
      id: `${i}-reserve`,
      inventory_item_id: v.sku,
      order_id: s.orders[0].id,
      transaction_type: "reserve",
      quantity: v.reserved,
      unit_cost: 0,
      notes: "Sample reservation",
      created_at: time,
    },
  ]);
  s.payments = [
    {
      id: "payment-1",
      order_id: s.orders[0].id,
      amount: 1850,
      method: "shop",
      reference: "SAMPLE",
      status: "paid",
      provider: "demo",
      created_at: time,
    },
  ];
  return s;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function applyCommand(
  previous: ShopState,
  input: Command,
  actor: Profile,
): ShopState {
  const c = commandSchema.parse(input);
  const s = structuredClone(previous);
  const now = new Date().toISOString();
  const uuid = () => crypto.randomUUID();
  const staff = isStaff(actor.role),
    admin = isAdmin(actor.role);
  const upsert = <T extends { id: string }>(rows: T[], row: T) => {
    const index = rows.findIndex((r) => r.id === row.id);
    if (index < 0) rows.push(row);
    else rows[index] = row;
  };
  const orderFor = (id: string) => {
    const o = s.orders.find((o) => o.id === id);
    assert(o, "Order not found.");
    return o;
  };
  if (
    ["supplier.save", "inventory.save", "design.save", "design.pose", "profile.role", "review.moderate", "refund.review"].includes(
      c.type,
    )
  )
    assert(admin, "Administrator access required.");
  if (
    [
      "customer.save",
      "measurement.save",
      "fitting.save",
      "delete",
      "order.status",
      "order.update",
      "payment.record",
      "stock.record",
      "refund.request",
    ].includes(c.type)
  )
    assert(staff, "Staff access required.");
  const transactional=['order.create','payment.record','stock.record'].includes(c.type);
  const requestKey=`${c.type}:${'id' in c?c.id:''}`;
  if(transactional){
    const saved=s.transaction_requests?.[requestKey];
    if(saved){
      assert(saved.actor_id===actor.id && JSON.stringify(saved.command)===JSON.stringify(c),'Request ID already used for a different request; retry the original request or use a new ID.');
      return previous;
    }
    const sameFields=(row:object,keys:string[])=>keys.every(key=>(row as Record<string,unknown>)[key]===(c as Record<string,unknown>)[key]);
    if(c.type==='payment.record'){
      const existing=s.payments.find(p=>p.id===c.id);
      if(existing){assert(sameFields(existing,['order_id','amount','method','reference','status','provider']),'Request ID already used for a different payment.');return previous;}
    }else if(c.type==='stock.record'){
      const existing=s.inventory_transactions.find(t=>t.id===c.id);
      if(existing){assert(sameFields(existing,['inventory_item_id','order_id','transaction_type','quantity','unit_cost','notes']),'Request ID already used for a different stock movement.');return previous;}
    }else if(c.type==='order.create'){
      const existing=s.orders.find(o=>o.id===c.id);
      if(existing){
        assert(staff || s.customers.some(row=>row.id===existing.customer_id && row.auth_user_id===actor.id),'Order belongs to another customer.');
        const item=s.order_items.find(i=>i.order_id===c.id);
        assert(item && (!c.customer_id || existing.customer_id===c.customer_id) && existing.due_date===c.due_date && existing.notes===c.notes && existing.preferred_payment_method===c.method && item.design_id===c.design_id && item.quantity===c.quantity && item.selected_size===c.size && item.measurement_profile_id===c.measurement_profile_id && JSON.stringify(item.jersey_details)===JSON.stringify(c.jersey_details),'Request ID already used for a different order.');
        return previous;
      }
    }
  }
  switch (c.type) {
    case "customer.save": {
      const existing=s.customers.find(row=>row.id===c.data.id);
      assert(!existing || existing.auth_user_id===c.data.auth_user_id || admin,
        'Changing an existing customer account link requires administrator MFA.');
      assert(!c.data.auth_user_id || s.profiles.some(p=>p.id===c.data.auth_user_id && ['customer','designer'].includes(p.role)), 'Only customer or designer accounts can be linked to customer records.');
      assert(!c.data.auth_user_id || !s.customers.some(row=>row.id!==c.data.id && row.auth_user_id===c.data.auth_user_id),'Account is already linked to a customer.');
      upsert(s.customers, c.data);
      break;
    }
    case "measurement.save":
      assert(
        s.customers.some((x) => x.id === c.data.customer_id),
        "Choose an existing customer.",
      );
      assert(
        !s.order_items.some((i) => i.measurement_profile_id === c.data.id) ||
          !s.measurement_profiles.some(
            (m) => m.id === c.data.id && m.customer_id !== c.data.customer_id,
          ),
        "Cannot reassign measurements used by an order.",
      );
      upsert(s.measurement_profiles, c.data);
      break;
    case "supplier.save":
      upsert(s.suppliers, c.data);
      break;
    case "inventory.save":
      const previousItem=s.inventory_items.find(row=>row.id===c.data.id);
      assert(!previousItem || previousItem.unit===c.data.unit || !s.inventory_transactions.some(row=>row.inventory_item_id===c.data.id),'Cannot change the unit of an item with ledger history; create a new item.');
      assert(c.data.is_active || balance(s,c.data.id).reserved<=0,'Release or consume reserved stock before deactivating the item.');
      assert(
        !s.inventory_items.some(
          (x) => x.sku === c.data.sku && x.id !== c.data.id,
        ),
        "SKU already exists.",
      );
      assert(
        !c.data.supplier_id ||
          s.suppliers.some((x) => x.id === c.data.supplier_id),
        "Supplier not found.",
      );
      upsert(s.inventory_items, c.data);
      break;
    case "design.save":
      upsert(s.designs, { ...c.data, catalog_pose: s.designs.find(d => d.id === c.data.id)?.catalog_pose || c.data.catalog_pose || 'neutral' });
      break;
    case "design.pose": {
      const design = s.designs.find(d => d.id === c.id);
      assert(design, 'Design not found.');
      assert(!design.model_asset_path || c.pose === 'neutral', 'Uploaded models keep their supplied pose.');
      design.catalog_pose = c.pose;
      break;
    }
    case "fitting.save":
      assert(!s.fittings.some(row=>row.id===c.data.id && row.order_id!==c.data.order_id),'A fitting cannot be moved to another order; create a new fitting.');
      assert(c.data.status!=='scheduled' || new Date(c.data.scheduled_at).getTime()>Date.now(),'Scheduled fitting must be in the future.');
      assert(
        !["cancelled", "completed"].includes(
          orderFor(c.data.order_id).status,
        ) || c.data.status !== "scheduled",
        "Cannot schedule a closed order.",
      );
      assert(
        !s.fittings.some(
          (f) =>
            f.id !== c.data.id &&
            f.scheduled_at === c.data.scheduled_at &&
            f.status === "scheduled" &&
            c.data.status === "scheduled",
        ),
        "Another fitting is scheduled at this time.",
      );
      upsert(s.fittings, c.data);
      break;
    case "delete":
      if (c.table === "customers")
        assert(
          !s.orders.some((o) => o.customer_id === c.id) &&
            !s.measurement_profiles.some((m) => m.customer_id === c.id),
          "Customer has orders or measurements. Keep their history.",
        );
      if (c.table === "suppliers") {
        assert(admin, "Administrator access required.");
        assert(
          !s.inventory_items.some((i) => i.supplier_id === c.id),
          "Supplier is assigned to inventory.",
        );
      }
      if (c.table === "measurement_profiles")
        assert(
          !s.order_items.some((i) => i.measurement_profile_id === c.id),
          "Measurements are used by an order.",
        );
      Object.assign(s, { [c.table]: s[c.table].filter((r) => r.id !== c.id) });
      break;
    case "order.create": {
      if (s.orders.some((o) => o.id === c.id)) return previous;
      if (c.custom) assert(admin, "Custom design orders are currently available to administrators only.");
      assert(
        c.due_date >= shopDate(now),
        "Requested due date is in the past.",
      );
      const design = s.designs.find(
        (d) => d.id === c.design_id && d.is_published,
      );
      assert(design || c.custom, "Design unavailable. Select another design.");
      assert(
        !design || design.available_sizes.includes(c.size),
        "Size unavailable.",
      );
      if (c.jersey_details) {
        assert(
          c.jersey_details.length === c.quantity,
          "Enter details for every jersey.",
        );
        assert(
          c.jersey_details.every((jersey) =>
            (!design || design.available_sizes.includes(jersey.size)) &&
            jersey.surname.trim().length > 0 &&
            /^\d{1,2}$/.test(jersey.jersey_number),
          ),
          "Each jersey must have a valid size, surname, and jersey number.",
        );
      }
      let customer = c.customer_id
        ? s.customers.find((x) => x.id === c.customer_id)
        : s.customers.find((x) => !staff && x.auth_user_id === actor.id);
      assert(!c.customer_id || customer, "Customer not found.");
      assert(
        staff || !customer || customer.auth_user_id === actor.id,
        "You can only order for yourself.",
      );
      if (!customer) {
        customer = {
          id: uuid(),
          full_name: c.customerName,
          phone: c.phone,
          email: "",
          address: "",
          auth_user_id: staff ? null : actor.id,
        };
        s.customers.push(customer);
      }
      assert(
        !c.measurement_profile_id ||
          s.measurement_profiles.some(
            (m) =>
              m.id === c.measurement_profile_id &&
              m.customer_id === customer.id,
          ),
        "Measurements must belong to this customer.",
      );
      const price = design?.base_price ?? 2200;
      const total = Math.round(price * c.quantity * 100) / 100;
      assert(!c.simulate || c.method !== "shop", "Choose a digital payment method for payment simulation.");
      const status =
        c.simulate ? "payment_received" : "confirmed";
      s.orders.push({
        id: c.id,
        order_number: `ORD-${now.slice(0, 4)}-${c.id.slice(0, 8).toUpperCase()}`,
        customer_id: customer.id,
        status,
        subtotal: total,
        total,
        due_date: c.due_date,
        notes: c.notes,
        preferred_payment_method: c.method,
        created_at: now,
      });
      s.order_items.push({
        id: uuid(),
        order_id: c.id,
        design_id: design?.id || null,
        garment_type: design?.name || c.custom!.name,
        selected_size: c.size,
        quantity: c.quantity,
        unit_price: price,
        measurement_profile_id: c.measurement_profile_id,
        custom_design: c.custom,
        studio_snapshot: design?.studio_snapshot ? structuredClone(design.studio_snapshot) : null,
        jersey_details: c.jersey_details || null,
        instructions: c.notes,
      });
      s.order_status_history.push({
        id: uuid(),
        order_id: c.id,
        from_status: null,
        to_status: status,
        note: "Order placed",
        created_at: now,
      });
      if (status === "payment_received")
        s.payments.push({
          id: uuid(),
          order_id: c.id,
          amount: total,
          method: c.method,
          reference: `DEMO-${c.id.slice(0, 8)}`,
          status: "paid",
          provider: "demo",
          created_at: now,
        });
      break;
    }
    case "order.update": {
      const o = orderFor(c.id);
      assert(!["completed", "cancelled"].includes(o.status), "Closed orders cannot be edited.");
      assert(c.due_date >= shopDate(now), "Due date cannot be in the past.");
      assert(!c.assigned_to || s.profiles.some(p => p.id === c.assigned_to && isStaff(p.role)), "Choose a staff account.");
      o.due_date = c.due_date; o.notes = c.notes; o.assigned_to = c.assigned_to;
      break;
    }
    case "order.status": {
      const o = orderFor(c.id);
      assert(
        !["completed", "cancelled"].includes(o.status),
        "Closed orders cannot change status.",
      );
      assert(
        c.status === "cancelled" ||
          statuses.indexOf(c.status) === statuses.indexOf(o.status) + 1,
        "Move to the next production stage.",
      );
      if (c.status !== 'cancelled')
        assert(
          paid(s, o.id) >= o.total,
          "Record the outstanding payment first.",
        );
      s.order_status_history.push({
        id: uuid(),
        order_id: o.id,
        from_status: o.status,
        to_status: c.status,
        note: c.notes,
        created_at: now,
      });
      o.status = c.status;
      if (["cancelled", "completed"].includes(c.status)) {
        for (const item of s.inventory_items) {
          const reserved = balance(s, item.id, o.id).reserved;
          if (reserved > 0)
            s.inventory_transactions.push({
              id: uuid(),
              inventory_item_id: item.id,
              order_id: o.id,
              quantity: reserved,
              transaction_type: "release",
              unit_cost: 0,
              notes: "Order closed; remaining reservation released",
              created_at: now,
            });
        }
        s.fittings
          .filter((f) => f.order_id === o.id && f.status === "scheduled")
          .forEach((f) => {
            f.status = "cancelled";
          });
      }
      break;
    }
    case "payment.record": {
      if (s.payments.some((p) => p.id === c.id)) return previous;
      assert(c.provider==='manual' || actor.id==='demo-owner','Only verified manual receipts can be recorded from this form.');
      assert(c.method==='shop' || c.status==='failed' || paymentReferenceKey(c.reference).length>0,'Enter the verified digital payment or refund reference.');
      assert(c.status==='failed' || !paymentReferenceKey(c.reference) || !s.payments.some(p=>p.status===c.status && p.method===c.method && paymentReferenceKey(p.reference||'')===paymentReferenceKey(c.reference)),'Payment reference already recorded for this method and transaction type.');
      const o = orderFor(c.order_id),
        received = paid(s, o.id);
      let approval:RefundRequest|undefined;
      if(c.status==='refunded'){
        assert(actor.role!=='staff' || c.refund_request_id,'Administrator approval required before recording a staff refund.');
        if(c.refund_request_id){
          approval=s.refund_requests?.find(r=>r.id===c.refund_request_id);
          assert(approval && approval.status==='approved' && approval.reviewed_by && approval.order_id===c.order_id && approval.amount===c.amount && approval.method===c.method && (actor.role!=='staff'||approval.requested_by===actor.id),'A matching unused approved refund request is required.');
        }else{
          const allocated=(s.refund_requests||[]).filter(r=>r.order_id===c.order_id && r.status==='approved').reduce((sum,r)=>sum+Number(r.amount),0);
          assert(allocated===0 || c.amount<=Math.round((received-allocated)*100)/100,'Received money is allocated to approved refunds; record or revoke those approvals first.');
        }
      }
      assert(
        c.status === "refunded" || o.status !== "cancelled",
        "Cannot collect payment on a cancelled order.",
      );
      assert(
        c.status === "failed" ||
          c.amount <=
            (c.status === "refunded"
              ? received
              : Math.round((o.total - received) * 100) / 100),
        c.status === "refunded"
          ? "Refund exceeds received payments."
          : "Payment exceeds outstanding balance.",
      );
      s.payments.push({ ...c, created_at: now });
      if(approval){approval.status='recorded';approval.payment_id=c.id;}
      break;
    }
    case 'refund.request': {
      orderFor(c.order_id);s.refund_requests||=[];
      const existing=s.refund_requests.find(r=>r.id===c.id);
      if(existing){assert(existing.requested_by===actor.id && existing.order_id===c.order_id && existing.amount===c.amount && existing.method===c.method && existing.reason===c.reason,'Request ID already used for a different refund.');return previous;}
      const allocated=s.refund_requests.filter(r=>r.order_id===c.order_id&&r.status==='approved').reduce((sum,r)=>sum+Number(r.amount),0);
      assert(c.amount<=Math.round((paid(s,c.order_id)-allocated)*100)/100,'Refund exceeds unallocated received payments.');
      s.refund_requests.push({...c,requested_by:actor.id,status:'pending',review_note:'',created_at:now});break;
    }
    case 'refund.review': {
      const request=s.refund_requests?.find(r=>r.id===c.id);assert(request,'Refund request not found.');
      if(request.status===c.decision&&request.review_note===c.note)return previous;
      assert(request.status==='pending'||(request.status==='approved'&&c.decision==='rejected'&&c.note.trim().length>=5),'Only pending refunds can be reviewed; revoking approval needs a reason.');
      if(c.decision==='approved'){
        const allocated=(s.refund_requests||[]).filter(r=>r.order_id===request.order_id&&r.status==='approved').reduce((sum,r)=>sum+Number(r.amount),0);
        assert(request.amount<=Math.round((paid(s,request.order_id)-allocated)*100)/100,'Refund exceeds unallocated received payments.');
      }
      request.status=c.decision;request.reviewed_by=actor.id;request.review_note=c.note;request.reviewed_at=now;break;
    }
    case "stock.record": {
      if (s.inventory_transactions.some((t) => t.id === c.id)) return previous;
      assert(
        s.inventory_items.some(
          (i) => i.id === c.inventory_item_id && (i.is_active || ['release','return'].includes(c.transaction_type)),
        ),
        "Select an active inventory item.",
      );
      const b = balance(s, c.inventory_item_id);
      if(c.order_id)orderFor(c.order_id);
      if(c.transaction_type==='return'){
        assert(c.order_id,'Choose the order whose consumed stock is being returned.');
        const remaining=s.inventory_transactions.filter(t=>t.inventory_item_id===c.inventory_item_id && t.order_id===c.order_id).reduce((sum,t)=>sum+(t.transaction_type==='consume'?Number(t.quantity):t.transaction_type==='return'?-Number(t.quantity):0),0);
        assert(c.quantity<=Math.round(remaining*1000)/1000,'Return exceeds consumed stock remaining for this order.');
      }
      if (["reserve", "release", "consume"].includes(c.transaction_type)) {
        assert(c.order_id, "Choose an order for this movement.");
        assert(
          !["cancelled", "completed"].includes(orderFor(c.order_id).status),
          "Order is closed.",
        );
        assert(
          c.quantity <=
            (c.transaction_type === "reserve"
              ? b.available
              : balance(s, c.inventory_item_id, c.order_id).reserved),
          "Insufficient available or reserved stock.",
        );
      }
      if (c.transaction_type === "adjustment_out")
        assert(
          c.quantity <= b.available,
          "Cannot remove reserved or unavailable stock.",
        );
      s.inventory_transactions.push({ ...c, created_at: now });
      break;
    }
    case "review.save": {
      assert(
        s.designs.some((d) => d.id === c.design_id && d.is_published),
        "Design not available.",
      );
      const existing = s.design_reviews.find(
        (r) => r.design_id === c.design_id && r.author_id === actor.id,
      );
      assert(!s.design_reviews.some(row=>row.id===c.id && (row.author_id!==actor.id || row.design_id!==c.design_id)),'Review ID belongs to another review.');
      upsert(s.design_reviews, {
        id: existing?.id || c.id,
        design_id: c.design_id,
        author_id: actor.id,
        rating: c.rating,
        comment: c.comment,
        is_visible: existing?.is_visible ?? true,
      });
      break;
    }
    case "review.moderate": {
      const review = s.design_reviews.find((r) => r.id === c.id);
      assert(review, "Review not found.");
      review.is_visible = c.is_visible;
      break;
    }
    case "profile.role":
      assert(
        actor.role === "owner" && c.id !== actor.id,
        "Only an owner can change another user's role.",
      );
      const p = s.profiles.find((p) => p.id === c.id);
      assert(p, "User not found.");
      p.role = c.role;
      break;
  }
  if(transactional)s.transaction_requests={...s.transaction_requests,[requestKey]:{actor_id:actor.id,command:c}};
  s.audit_logs.unshift({
    id: uuid(),
    actor_id: actor.id,
    action: c.type,
    entity_table: "data" in c ? c.type.split(".")[0] : c.type,
    entity_id: "data" in c ? c.data.id : c.id,
    old_data: null,
    // Avoid duplicating large artwork payloads in browser storage.
    new_data: JSON.parse(JSON.stringify(c, (key, value) => ["front", "back", "front_asset_path", "back_asset_path", "model_asset_path"].includes(key) && value ? "[Artwork saved]" : value)),
    created_at: now,
  });
  return s;
}
