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
  if(request.outputMode==='panel-artwork'||request.outputMode==='fabric-pattern')return [
    request.outputMode==='fabric-pattern'
      ? `Seamless repeating surface pattern illustration: ${request.description}`
      : `Flat graphic illustration: ${request.description}`,
    'Artwork only, full-bleed square digital canvas, viewed straight on. The illustration fills all four edges.',
    request.outputMode==='fabric-pattern'
      ? 'Distribute the motifs evenly across the entire canvas as a continuous all-over repeat. Match opposite edges. No central product or isolated object.'
      : 'One continuous edge-to-edge composition of the requested motifs, ready to print. Do not draw a physical object carrying the illustration.',
    request.colors ? `Additional palette guidance: ${request.colors}. Preserve the motif and accent colors explicitly requested above.` : 'Use the colors requested in the subject; otherwise choose a harmonious palette.',
    request.details ? `Artwork details: ${request.details}` : '',
    'Crisp clean 2D shapes, uniform flat colors and even scale. No fabric texture, lighting, shading, shadows, folds, stitching, pockets, waistbands, drawstrings, mannequins, people, product photography, mockups, text or watermarks.',
    'Output the decorative illustration itself, not a product decorated with it.'
  ].filter(Boolean).join('\n');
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
