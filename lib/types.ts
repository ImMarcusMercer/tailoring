export type Role = "owner" | "admin" | "staff" | "customer";

export type Design = {
  id: string;
  name: string;
  category: string;
  price: number;
  rating: number;
  reviewCount: number;
  description: string;
  fabric: string;
  turnaround: string;
  glyph: string;
  comments: { id: string; author: string; rating: number; body: string }[];
};

export type OrderStatus =
  | "confirmed"
  | "payment_received"
  | "measurements_confirmed"
  | "cutting"
  | "sewing"
  | "fitting"
  | "finishing"
  | "ready"
  | "completed"
  | "cancelled";
