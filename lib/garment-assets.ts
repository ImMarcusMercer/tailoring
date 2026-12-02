const categorySlugs: Record<string, string> = {
  "Dress Shirt": "dress-shirt",
  Polo: "polo",
  "T-Shirt": "t-shirt",
  Jersey: "jersey",
  Blazer: "blazer",
  Pants: "pants",
  Dress: "dress",
};

export function garmentTemplatePath(category: string | undefined, size: string, gender = "male") {
  const slug = categorySlugs[category || ""];
  if (!slug || !["XS", "S", "M", "L", "XL", "XXL"].includes(size)) return undefined;
  return `/assets/3d/glb/garment_${slug}_${gender}_${size}.glb`;
}
