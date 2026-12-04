import { z } from "zod";
import {dressStyleFor,dressStyles} from "./dress-styles";
import {studioShapeIds,studioPatternIds} from "./studio-artwork";
export const studioCategories = ["Dress Shirt", "Polo", "T-Shirt", "Jersey", "Sleeveless Jersey", "Blazer", "Pants", "Shorts", "Dress"] as const;
export const panelNames = ["front", "back", "leftSleeve", "rightSleeve", "collar", "leftCuff", "rightCuff", "waistband"] as const;
export const panelSchema = z.enum(panelNames);
export type PanelName = z.infer<typeof panelSchema>;
const unit = z.number().finite().min(0).max(1);
export const cropSchema = z.object({ shape: z.enum(["rectangle", "square", "circle"]), x: unit, y: unit, width: unit.min(.001), height: unit.min(.001), zoom: z.number().min(1).max(8), panX: z.number().min(-1).max(1), panY: z.number().min(-1).max(1), rotation: z.number().min(-180).max(180), background: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(), tolerance: z.number().min(0).max(150), strokes: z.array(z.object({ restore: z.boolean(), radius: z.number().min(.001).max(.25), points: z.array(z.tuple([unit, unit])).max(500) })).max(100) });
export type CropState = z.infer<typeof cropSchema>;
export const initialCrop: CropState = { shape: "rectangle", x: 0, y: 0, width: 1, height: 1, zoom: 1, panX: 0, panY: 0, rotation: 0, background: null, tolerance: 32, strokes: [] };
export const sourceSchema = z.object({ id: z.string().uuid(), name: z.string().max(160), url: z.string().max(12000000), originalUrl: z.string().max(12000000), width: z.number().int().min(1).max(4096), height: z.number().int().min(1).max(4096), originalWidth: z.number().int().min(1).max(4096).optional(), originalHeight: z.number().int().min(1).max(4096).optional(), provenance: z.enum(["uploaded", "generated", "derived", "legacy"]), crop: cropSchema.optional(), prompt: z.string().max(4000).optional() });
export const layerSchema = z.object({ id: z.string().uuid(), name: z.string().max(100), purpose: z.enum(["base", "overlay"]).optional(), type: z.enum(["image", "text", "shape"]), shape: z.enum(studioShapeIds).optional(), sourceId: z.string().uuid().optional(), text: z.string().max(200).default(""), color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff"), panel: panelSchema, x: unit, y: unit, widthCm: z.number().min(.1).max(150), heightCm: z.number().min(.1).max(200), rotation: z.number().min(-180).max(180).default(0), opacity: unit.default(1), visible: z.boolean().default(true), locked: z.boolean().default(false), flipX: z.boolean().optional(), fit: z.enum(["contain", "cover", "stretch"]).default("contain"), warp: z.array(z.tuple([unit, unit])).length(4).optional(), font: z.enum(["Arial", "Noto Sans"]).default("Noto Sans") });
export type StudioLayer = z.infer<typeof layerSchema>;
export const studioDocumentSchema = z.object({ version: z.literal(1), requestId: z.string().uuid().optional(), templateVersion: z.literal("retail-panels-v2-uv1"), category: z.enum(studioCategories), dressStyle: z.string().refine(id=>dressStyles.some(style=>style.id===id),"Unknown dress style.").optional(), sex: z.enum(["male", "female"]), size: z.enum(["XS", "S", "M", "L", "XL", "XXL"]), mode: z.enum(["A", "B", "C"]), name: z.string().trim().min(2).max(120), baseColor: z.string().regex(/^#[0-9a-f]{6}$/i), sources: z.array(sourceSchema).max(24), layers: z.array(layerSchema).max(80), atlasSourceId: z.string().uuid().optional(), atlasConfirmed: z.boolean().default(false), atlasCoverage: z.number().min(0).max(1).optional(), pattern: z.object({ preset: z.enum(studioPatternIds).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), sourceId: z.string().uuid().optional(), repeatCm: z.number().min(1).max(100), rotation: z.number().min(-180).max(180), offsetX: z.number().min(-100).max(100), offsetY: z.number().min(-100).max(100), panels: z.array(panelSchema).max(8) }), confirmedBlankPanels: z.array(panelSchema).max(8), inputKind: z.enum(["flat", "photo", "combined", "ai"]).default("flat") }).superRefine((value, context) => {
    if(value.dressStyle && (value.category!=="Dress" || value.sex!=="female")) context.addIssue({code:"custom",message:"Dress styles require the female dress fit."});
    const ids = new Set(value.sources.map(source => source.id));
    if (ids.size !== value.sources.length || new Set(value.layers.map(layer => layer.id)).size !== value.layers.length) context.addIssue({code:"custom",message:"Duplicate source or layer IDs."});
    if (value.atlasSourceId && !ids.has(value.atlasSourceId)) context.addIssue({code:"custom",message:"Missing atlas source."});
    if (value.pattern.sourceId && !ids.has(value.pattern.sourceId)) context.addIssue({code:"custom",message:"Missing fabric source."});
    for (const layer of value.layers) {
        if (layer.type === "image" && (!layer.sourceId || !ids.has(layer.sourceId))) context.addIssue({code:"custom",message:"Image layer references a missing source."});
        if (!applicablePanels(value.category,value.dressStyle).includes(layer.panel)) context.addIssue({code:"custom",message:"Layer panel is incompatible with the selected garment."});
    }
});
export type StudioDocument = z.infer<typeof studioDocumentSchema>;
function sameDocumentValue(a:unknown,b:unknown):boolean{
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
    if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,index)=>sameDocumentValue(value,b[index]));
    const left=a as Record<string,unknown>,right=b as Record<string,unknown>;
    const keys=Object.keys(left).filter(key=>left[key]!==undefined),other=Object.keys(right).filter(key=>right[key]!==undefined);
    return keys.length===other.length&&keys.every(key=>Object.hasOwn(right,key)&&sameDocumentValue(left[key],right[key]));
}
export function studioDocumentsEqual(a:StudioDocument,b:StudioDocument){
    // Live form values can be incomplete while typing. Invalid input remains
    // unsaved, without throwing during React render. Save/import still validate.
    const left=studioDocumentSchema.safeParse(a),right=studioDocumentSchema.safeParse(b);
    // Compare source strings directly rather than serializing entire embedded images.
    return left.success && right.success && sameDocumentValue(left.data,right.data);
}
export function createStudioDocument(category: StudioDocument["category"] = "Jersey"): StudioDocument { return { version: 1, templateVersion: "retail-panels-v2-uv1", category, ...(category==="Dress"?{dressStyle:"sleeveless-basic"}:{}), sex: category==="Dress"?"female":"male", size: "M", mode: "C", atlasConfirmed: false, name: "Untitled design", baseColor: "#e5edf2", sources: [], layers: [], pattern: { repeatCm: 15, rotation: 0, offsetX: 0, offsetY: 0, panels: [...panelNames] }, confirmedBlankPanels: [], inputKind: "flat" }; }
export function applicablePanels(category: string,style?:string): PanelName[] { const dress=category==="Dress"?dressStyleFor(style):undefined;if(dress)return dress.printableRegions as PanelName[]; return (category === "Pants" || category === "Shorts") ? ["front", "back", "waistband"] : (category === "Dress" || category === "Sleeveless Jersey") ? ["front", "back", "collar"] : ["front", "back", "leftSleeve", "rightSleeve", "collar", ...(category === "Dress Shirt" ? ["leftCuff", "rightCuff"] as PanelName[] : [])]; }
export function incompletePanels(doc: StudioDocument) { if (doc.mode !== "B")
    return []; return applicablePanels(doc.category,doc.dressStyle).filter(panel => !doc.confirmedBlankPanels.includes(panel) && !doc.layers.some(layer => layer.panel === panel && layer.visible)); }
export function parseStudioPackage(text: string) { if (text.length > 24 * 1024 * 1024)
    throw new Error("Design package exceeds 24 MB."); const parsed = studioDocumentSchema.parse(JSON.parse(text)); const allowed = /^(data:image\/(png|jpeg|webp);base64,|\/api\/studio\/assets\/[a-f0-9-]+$)/i; if (parsed.sources.some(s => !allowed.test(s.url) || !allowed.test(s.originalUrl)))
    throw new Error("Package contains an unsafe or private external source. Use an exported portable package."); return parsed; }
