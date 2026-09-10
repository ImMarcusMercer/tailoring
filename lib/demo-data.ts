import { Design } from "./types";

export const designs: Design[] = [
  {
    id: "des-001",
    name: "Classic Oxford",
    category: "Dress Shirt",
    price: 1850,
    rating: 4.8,
    reviewCount: 84,
    description: "A clean tailored dress shirt with a structured collar and balanced everyday silhouette.",
    fabric: "Premium cotton",
    turnaround: "5–7 days",
    glyph: "👔",
    comments: [
      { id: "c1", author: "Mika R.", rating: 5, body: "The shoulder fit was excellent and the finish felt premium." },
      { id: "c2", author: "Paolo D.", rating: 5, body: "Accurate sizing and the fitting notes were followed well." },
      { id: "c3", author: "Aria S.", rating: 4, body: "Very clean silhouette. I would order another in a lighter fabric." }
    ]
  },
  {
    id: "des-002",
    name: "Modern Polo",
    category: "Polo",
    price: 1390,
    rating: 4.6,
    reviewCount: 51,
    description: "A refined casual polo with a trimmer torso and softly structured collar.",
    fabric: "Cotton piqué",
    turnaround: "4–6 days",
    glyph: "👕",
    comments: [
      { id: "c4", author: "Nico V.", rating: 5, body: "Comfortable and sharp enough for office casual days." },
      { id: "c5", author: "Jen P.", rating: 4, body: "Nice fabric weight and the custom length option helped a lot." }
    ]
  },
  {
    id: "des-003",
    name: "Studio Blazer",
    category: "Blazer",
    price: 4290,
    rating: 4.9,
    reviewCount: 37,
    description: "Single-breasted tailored blazer with a modern lapel, clean shoulder and semi-structured body.",
    fabric: "Wool blend",
    turnaround: "8–12 days",
    glyph: "🧥",
    comments: [
      { id: "c6", author: "Carlo M.", rating: 5, body: "The 3D preview made it easier to choose proportions before fitting." },
      { id: "c7", author: "Lena A.", rating: 5, body: "Excellent shape and finishing. The alteration notes were tracked clearly." }
    ]
  }
];

export const customers = [
  { id: "CUS-1001", name: "Juan Dela Cruz", contact: "+63 917 555 0142", profile: "Shirt / Pants", lastOrder: "Sep 08, 2026", orders: 6 },
  { id: "CUS-1002", name: "Andrea Santos", contact: "+63 905 113 2281", profile: "Dress", lastOrder: "Sep 05, 2026", orders: 3 },
  { id: "CUS-1003", name: "Miguel Reyes", contact: "+63 922 830 9240", profile: "Suit", lastOrder: "Aug 29, 2026", orders: 4 },
  { id: "CUS-1004", name: "Sofia Lim", contact: "+63 917 442 8901", profile: "Blouse / Skirt", lastOrder: "Aug 24, 2026", orders: 2 }
];

export const orders = [
  { id: "ORD-2026-0018", customer: "Juan Dela Cruz", design: "Classic Oxford", size: "L", amount: 1850, status: "Sewing", due: "Sep 15, 2026" },
  { id: "ORD-2026-0019", customer: "Andrea Santos", design: "Custom Formal Dress", size: "M", amount: 6200, status: "Fitting", due: "Sep 17, 2026" },
  { id: "ORD-2026-0020", customer: "Miguel Reyes", design: "Studio Blazer", size: "XL", amount: 4290, status: "Cutting", due: "Sep 20, 2026" },
  { id: "ORD-2026-0021", customer: "Sofia Lim", design: "Modern Polo", size: "S", amount: 1390, status: "Confirmed", due: "Sep 18, 2026" }
];

export const inventory = [
  { sku: "FAB-COT-WHT", name: "Premium Cotton — White", category: "Fabric", onHand: 86.4, reserved: 12.6, unit: "m", reorder: 25 },
  { sku: "FAB-WOOL-NVY", name: "Wool Blend — Navy", category: "Fabric", onHand: 18.5, reserved: 8.5, unit: "m", reorder: 20 },
  { sku: "BTN-PEARL-10", name: "Pearl Button 10mm", category: "Buttons", onHand: 440, reserved: 78, unit: "pcs", reorder: 150 },
  { sku: "THR-POLY-BLK", name: "Poly Thread — Black", category: "Thread", onHand: 31, reserved: 7, unit: "spools", reorder: 12 }
];

export const suppliers = [
  { name: "Manila Textile Depot", contact: "Elise Ramos", phone: "+63 2 8123 4420", items: "Cotton, lining, interfacing", lead: "2–4 days" },
  { name: "Pacific Wool & Co.", contact: "Marco Uy", phone: "+63 917 221 1055", items: "Wool blends, suit fabric", lead: "4–7 days" },
  { name: "TrimWorks PH", contact: "Ana Cruz", phone: "+63 998 400 0182", items: "Buttons, zippers, thread", lead: "1–3 days" }
];
