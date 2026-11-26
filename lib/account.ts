import { z } from "zod";

export const profileSchema = z.object({
  display_name: z.string().trim().min(2, "Enter at least 2 characters for your name.").max(120, "Keep your name within 120 characters."),
  phone: z.string().trim().max(40).refine(
    phone => phone === "" || (/^[+\d\s().-]+$/.test(phone) && phone.replace(/\D/g, "").length >= 7),
    "Enter a valid phone number with at least 7 digits, or leave it blank.",
  ),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const preferencesSchema = z.object({
  density: z.enum(["comfortable", "compact"]).default("comfortable"),
  motion: z.enum(["system", "reduced"]).default("system"),
  contrast: z.enum(["standard", "high"]).default("standard"),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaultPreferences = preferencesSchema.parse({});

export function readPreferences(raw: string | null): Preferences {
  try {
    const result = preferencesSchema.safeParse(raw ? JSON.parse(raw) : {});
    return result.success ? result.data : defaultPreferences;
  } catch { return defaultPreferences; }
}

export function initials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join("").toUpperCase() || "ST";
}
