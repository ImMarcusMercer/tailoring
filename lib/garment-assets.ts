import {dressStyleFor} from "./dress-styles";
const categorySlugs: Record<string, string> = {
  "Dress Shirt": "dress-shirt",
  Polo: "polo",
  "T-Shirt": "t-shirt",
  Jersey: "jersey",
  "Sleeveless Jersey": "sleeveless-jersey",
  Shorts: "shorts",
  Blazer: "blazer",
  Pants: "pants",
  Dress: "dress",
};

export type PreviewSex = "male" | "female";

export const mannequinAssets: Record<PreviewSex, string> = {
  male: "/assets/3d/models/male-base-mesh-base_male.glb",
  female: "/assets/3d/models/female-base-mesh-base_female.glb",
};

export const previewSizes = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const garmentAssetVersion = "retail-panels-v2";

export function mannequinTemplatePath(sex: PreviewSex, size: string) {
  const supportedSize = (previewSizes as readonly string[]).includes(size) ? size : "M";
  return `/assets/3d/v2/glb/mannequin_${sex}_${supportedSize}.glb`;
}

export function garmentTemplatePath(category: string | undefined, size: string, gender: PreviewSex = "male", dressStyle?: string) {
  if(category==="Dress" && dressStyleFor(dressStyle)){if(gender!=="female" || !(previewSizes as readonly string[]).includes(size))return undefined;return `/assets/3d/dresses/glb/dress_${dressStyle}_female_${size}.glb`;}
  const slug = categorySlugs[category || ""];
  if (!slug || !["XS", "S", "M", "L", "XL", "XXL"].includes(size)) return undefined;
  const directory = ["Sleeveless Jersey", "Shorts"].includes(category || "") ? "additions" : "v2";
  return `/assets/3d/${directory}/glb/garment_${slug}_${gender}_${size}.glb`;
}
