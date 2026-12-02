import { z } from "zod";

export const customDesignGenerationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(5).max(1200),
  colors: z.string().trim().max(300).default(""),
  fabric: z.string().trim().max(120).default(""),
  details: z.string().trim().max(1200).default(""),
});

export type CustomDesignGeneration = z.infer<typeof customDesignGenerationSchema>;

export function compileCustomDesignPrompt(request: CustomDesignGeneration) {
  return [
    "Create a professional fashion design concept for a tailoring shop.",
    "Show a clean, centered front-facing garment on a plain light background.",
    "The result is a design reference for staff review, not a photograph of a person.",
    "Do not add logos, brand names, watermarks, random words, extra garments, or unrelated objects.",
    `Garment name: ${request.name}`,
    `Garment category: ${request.category}`,
    `Design description: ${request.description}`,
    `Requested colors: ${request.colors || "Use colors appropriate to the description."}`,
    `Fabric: ${request.fabric || "Not specified; choose a realistic tailoring fabric."}`,
    `Additional design details: ${request.details || "None."}`,
    "Preserve the requested garment category and make seams, panels, collars, sleeves, and pockets visually clear.",
  ].join("\n");
}

export const customDesignNegativePrompt =
  "blurry, low resolution, distorted garment, mannequin body, person, hands, extra limbs, duplicate clothing, unreadable text, watermark, logo, busy background";
