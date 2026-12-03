import { z } from "zod";

export const customDesignGenerationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(5).max(1200),
  colors: z.string().trim().max(300).default(""),
  fabric: z.string().trim().max(120).default(""),
  details: z.string().trim().max(1200).default(""),
  outputMode: z.enum(["garment-reference", "fabric-pattern", "panel-artwork"]).default("garment-reference"),
  panel:z.string().max(40).optional(),
});

export type CustomDesignGeneration = z.infer<typeof customDesignGenerationSchema>;

export function compileCustomDesignPrompt(request: CustomDesignGeneration) {
  if(request.outputMode === "panel-artwork") return [
    `Create flat orthographic artwork for the ${request.panel || "front"} panel of a ${request.category}.`,
    "Even lighting, exact straight-on view, consistent palette and matching seam continuation for separate front/back and sleeve artwork. No mannequin, person, perspective, garment mockup, background, shadows, folds or baked lighting.",
    `Design: ${request.name}. Description: ${request.description}. Colors: ${request.colors}. Details: ${request.details}.`,
    "This is a draft panel image for deterministic masked composition, not a trusted UV atlas."
  ].join("\n");
  if (request.outputMode === "fabric-pattern") return [
    "Create flat, seamless, all-over textile print artwork for a garment fabric atlas.",
    "Fill the entire square with the repeatable print at an even scale, viewed straight on.",
    "Show only the flat print. Do not depict a garment, sewing template, mannequin, person, perspective, lighting, shadows, folds, photograph, mockup, watermark or text.",
    `Design name (context only; do not print words): ${request.name}`,
    `Intended garment: ${request.category}`,
    `Artwork description: ${request.description}`,
    `Colors: ${request.colors || "Use colors appropriate to the description."}`,
    `Fabric context: ${request.fabric || "Cotton textile."}`,
    `Additional artwork details: ${request.details || "None."}`,
    "The image will be tiled onto front, back, sleeve, collar and cuff UV regions. Keep outlines sharp and avoid baked fabric shading.",
  ].join("\n");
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
