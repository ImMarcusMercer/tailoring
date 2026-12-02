import { createClient } from "./supabase/client";

export type AssetKind = "design" | "custom" | "model";
const bucketFor: Record<AssetKind, string> = {
  design: "design-assets",
  custom: "custom-artwork",
  model: "garment-models",
};

function extensionFor(file: File, kind: AssetKind) {
  if (kind === "model") return "glb";
  if (file.type === "image/jpeg") return "jpg";
  if (file.type === "image/webp") return "webp";
  return "png";
}

export async function saveAsset(file: File, kind: AssetKind = "design"): Promise<string> {
  const sb = createClient();
  const limit = kind === "model" ? 10 * 1024 * 1024 : 750 * 1024;
  if (file.size > limit)
    throw new Error(`Choose a file smaller than ${Math.round(limit / 1024)} KB.`);

  const isModel = kind === "model";
  const valid = isModel
    ? file.name.toLowerCase().endsWith(".glb")
    : ["image/png", "image/jpeg", "image/webp"].includes(file.type);
  if (!valid) throw new Error("Unsupported file type.");

  if (!sb) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Cannot read artwork."));
      reader.readAsDataURL(file);
    });
  }

  const { data: claimsData } = await sb.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : "";
  if (!userId) throw new Error("Sign in before uploading.");

  const bucket = bucketFor[kind];
  const path = `${userId}/${crypto.randomUUID()}.${extensionFor(file, kind)}`;
  const contentType = isModel ? "model/gltf-binary" : file.type;
  const { error } = await sb.storage.from(bucket).upload(path, file, {
    contentType,
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return `asset://${bucket}/${path}`;
}

function routeFor(bucket: string, path: string) {
  const encoded = path
    .split("/")
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
  return `/api/assets/${encodeURIComponent(bucket)}/${encoded}`;
}

export function assetUrl(
  value: string | null | undefined,
  defaultBucket = "design-assets",
): string | undefined {
  if (!value) return undefined;
  if (/^(data:|blob:|https:\/\/)/.test(value)) return value;
  if (value.startsWith("/")) return value;
  if (value.startsWith("asset://")) {
    const rest = value.slice("asset://".length);
    const slash = rest.indexOf("/");
    if (slash < 1) return undefined;
    return routeFor(rest.slice(0, slash), rest.slice(slash + 1));
  }
  return routeFor(defaultBucket, value);
}

export const imageUrl = (value: string | null | undefined) =>
  assetUrl(value, "design-assets");
