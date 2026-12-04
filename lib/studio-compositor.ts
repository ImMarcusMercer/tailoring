import {drawStudioShape} from "./studio-artwork";
import {studioRenderCheckpoint,yieldStudioWork} from './studio-render-scheduling';
import registry from "../public/assets/3d/studio/registry.json";
import { applicablePanels, type PanelName, type StudioDocument, type StudioLayer } from "./studio-document";
import { loadStudioImage } from "./studio-images";
import dressRegistry from "../public/assets/3d/dresses/registry.json";
type StudioTemplate = Omit<typeof registry.templates[number],'variants'> & {dressStyle?:string;variants:Record<string,{asset:string;sha256:string;panelCm:Record<string,number[]>;triangles:number}>};
export const studioTemplates:StudioTemplate[] = [...registry.templates,...(dressRegistry.templates as unknown as StudioTemplate[])];
let fontReady:Promise<void>|undefined;
async function ensureStudioFont(){
    if(!fontReady)fontReady=(async()=>{const font=await new FontFace('Noto Sans','url(/fonts/NotoSans.ttf)',{weight:'100 900'}).load();document.fonts.add(font);})();
    await fontReady;
}
export function templateFor(category: string,style?:string) { const result = studioTemplates.find(t => t.category === category && t.dressStyle===style); if (!result)
    throw new Error("Unsupported garment template."); return result; }
export function panelRect(category: string, panel: PanelName,style?:string) { return templateFor(category,style).panels.find(p => p.id === panel)!.rect; }
export function panelCentimeters(doc: StudioDocument, panel: PanelName): number[] { const variants = templateFor(doc.category,doc.dressStyle).variants as Record<string, {
    panelCm: Record<string, number[]>;
}>; return variants[`${doc.sex}_${doc.size}`].panelCm[panel]; }
export function uvToPanel(category: string, u: number, v: number,style?:string) { return templateFor(category,style).panels.filter(p => applicablePanels(category,style).includes(p.id as PanelName)).map(p => ({ p, r: p.rect })).find(({ r }) => u >= r[0] && u <= r[0] + r[2] && v >= r[1] && v <= r[1] + r[3]); }
export function layerBounds(doc: StudioDocument, layer: StudioLayer) { const [pw, ph] = panelCentimeters(doc, layer.panel); return { x: layer.x, y: layer.y, w: layer.widthCm / pw, h: layer.heightCm / ph }; }
export function layerCrossesSeam(doc: StudioDocument, layer: StudioLayer) { const b = layerBounds(doc, layer), a = layer.rotation * Math.PI / 180, w = Math.abs(b.w * Math.cos(a)) + Math.abs(b.h * Math.sin(a)), h = Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a)); return b.x - w / 2 < .01 || b.x + w / 2 > .99 || b.y - h / 2 < .01 || b.y + h / 2 > .99; }
export type StudioRasterImage=CanvasImageSource & {width:number;height:number};
export type StudioRasterAdapter<T extends HTMLCanvasElement|OffscreenCanvas>={createCanvas:(width:number,height:number)=>T;loadImage:(url:string)=>Promise<StudioRasterImage>;ensureFont:()=>Promise<void>};
async function drawWarp(ctx: CanvasRenderingContext2D, image: StudioRasterImage, width: number, height: number, corners: number[][],checkpoint:()=>Promise<void>) {
    const p = corners.map(([u, v]) => [u * width - width / 2, v * height - height / 2]);
    const n = 16;
    const point = (u: number, v: number) => [(1 - v) * ((1 - u) * p[0][0] + u * p[1][0]) + v * ((1 - u) * p[3][0] + u * p[2][0]), (1 - v) * ((1 - u) * p[0][1] + u * p[1][1]) + v * ((1 - u) * p[3][1] + u * p[2][1])];
    const triangle = (s: number[][], d: number[][]) => { const [[x0, y0], [x1, y1], [x2, y2]] = s, [[a0, b0], [a1, b1], [a2, b2]] = d, den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1); if (Math.abs(den) < 1e-8)
        return; const coeff = (v0: number, v1: number, v2: number) => [(v0 * (y1 - y2) + v1 * (y2 - y0) + v2 * (y0 - y1)) / den, (v0 * (x2 - x1) + v1 * (x0 - x2) + v2 * (x1 - x0)) / den, (v0 * (x1 * y2 - x2 * y1) + v1 * (x2 * y0 - x0 * y2) + v2 * (x0 * y1 - x1 * y0)) / den]; const a = coeff(a0, a1, a2), b = coeff(b0, b1, b2); ctx.save(); ctx.beginPath(); ctx.moveTo(a0, b0); ctx.lineTo(a1, b1); ctx.lineTo(a2, b2); ctx.closePath(); ctx.clip(); ctx.transform(a[0], b[0], a[1], b[1], a[2], b[2]); ctx.drawImage(image, 0, 0); ctx.restore(); };
    for (let y = 0; y < n; y++){
        await checkpoint();
        for (let x = 0; x < n; x++) {
            const q = [[x / n, y / n], [(x + 1) / n, y / n], [(x + 1) / n, (y + 1) / n], [x / n, (y + 1) / n]];
            for (const ids of [[0, 1, 2], [0, 2, 3]])
                triangle(ids.map(i => [q[i][0] * image.width, q[i][1] * image.height]), ids.map(i => point(...q[i] as [
                    number,
                    number
                ])));
        }
    }
}
export function composeStudio(doc:StudioDocument,resolution=1024,signal?:AbortSignal,onProgress?:(percent:number)=>void){
    return composeStudioRaster(doc,resolution,{createCanvas:(width,height)=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;return canvas;},loadImage:loadStudioImage,ensureFont:ensureStudioFont},signal,onProgress);
}
export async function composeStudioRaster<T extends HTMLCanvasElement|OffscreenCanvas>(doc:StudioDocument,resolution:number,adapter:StudioRasterAdapter<T>,signal?:AbortSignal,onProgress?:(percent:number)=>void){
    const start = performance.now(), template = templateFor(doc.category,doc.dressStyle);
    const checkpoint=studioRenderCheckpoint(signal);
    await yieldStudioWork();
    if(doc.layers.some(layer=>layer.type==='text'&&layer.font==='Noto Sans'))await adapter.ensureFont();
    if (doc.templateVersion !== template.version)
        throw new Error("Incompatible template version. Original design retained.");
    const images = new Map<string, StudioRasterImage>();
    const maskPromise = adapter.loadImage(doc.dressStyle?`/assets/3d/studio/${template.id}/boundaries/${doc.sex}_${doc.size}-bleed-mask.png`:template.mask.replace('mask.png', 'bleed-mask.png'));
    const needed=new Set(doc.layers.filter(l=>l.visible&&l.type==='image').map(l=>l.sourceId));
    if(doc.mode==='A')needed.add(doc.atlasSourceId);
    if(doc.mode==='C')needed.add(doc.pattern.sourceId);
    await Promise.all(doc.sources.filter(source=>needed.has(source.id)).map(async (source) => { images.set(source.id, await adapter.loadImage(source.url)); }));
    const mask = await maskPromise;
    if (signal?.aborted)
        throw new DOMException("Cancelled", "AbortError");
    const canvas = adapter.createCanvas(resolution,resolution);
    canvas.width = canvas.height = resolution;
    const ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = doc.baseColor;
    ctx.fillRect(0, 0, resolution, resolution);
    if (doc.mode === "A" && doc.atlasSourceId) {
        const im = images.get(doc.atlasSourceId);
        if (!im || im.width !== 2048 || im.height !== 2048)
            throw new Error("Mode A requires the selected template's original 2048 × 2048 canvas.");
        ctx.drawImage(im, 0, 0, resolution, resolution);
    }
    const panels=applicablePanels(doc.category,doc.dressStyle);let completed=0;
    for (const panel of panels) {
        await checkpoint();onProgress?.(Math.round(completed/panels.length*100));
        const [rx, ry, rw, rh] = panelRect(doc.category, panel,doc.dressStyle), x = rx * resolution, y = ry * resolution, w = rw * resolution, h = rh * resolution;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        if (doc.mode === "C" && doc.pattern.sourceId && doc.pattern.panels.includes(panel)) {
            const im = images.get(doc.pattern.sourceId);
            if (im) {
                const [pw, ph] = panelCentimeters(doc, panel), tile = adapter.createCanvas(1,1);
                const desiredWidth = Math.max(8, doc.pattern.repeatCm / pw * w), desiredHeight = Math.max(8, desiredWidth * im.height / im.width), tileScale = Math.min(1, 2048 / desiredWidth, 2048 / desiredHeight);
                tile.width = Math.max(1, Math.round(desiredWidth * tileScale));
                tile.height = Math.max(1, Math.round(desiredHeight * tileScale));
                (tile.getContext("2d") as unknown as CanvasRenderingContext2D).drawImage(im, 0, 0, tile.width, tile.height);
                const pattern = ctx.createPattern(tile, "repeat")!;
                pattern.setTransform(new DOMMatrix().translate(x + doc.pattern.offsetX / pw * w, y + doc.pattern.offsetY / ph * h).rotate(doc.pattern.rotation).scale(1 / tileScale));
                ctx.fillStyle = pattern;
                ctx.fillRect(x, y, w, h);
            }
        }
        for (const layer of doc.layers.filter(l => l.panel === panel && l.visible)) {
            await checkpoint();
            const b = layerBounds(doc, layer), lw = b.w * w, lh = b.h * h;
            ctx.save();
            ctx.globalAlpha = layer.opacity;
            ctx.translate(x + b.x * w, y + b.y * h);
            ctx.rotate(layer.rotation * Math.PI / 180);
            if (layer.flipX)
                ctx.scale(-1, 1);
            ctx.fillStyle = layer.color;
            if (layer.type === "text") {
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = `bold ${lh * .82}px "${layer.font}"`;
                ctx.fillText(layer.text, 0, 0, lw);
            }
            else if (layer.type === "shape")
                drawStudioShape(ctx,layer.shape,lw,lh);
            else {
                const im = layer.sourceId ? images.get(layer.sourceId) : undefined;
                if (im) {
                    if (layer.warp)
                        await drawWarp(ctx, im, lw, lh, layer.warp,checkpoint);
                    else {
                        ctx.beginPath();
                        ctx.rect(-lw / 2, -lh / 2, lw, lh);
                        ctx.clip();
                        const scale = layer.fit === "cover" ? Math.max(lw / im.width, lh / im.height) : Math.min(lw / im.width, lh / im.height);
                        ctx.drawImage(im, -(layer.fit === "stretch" ? lw : im.width * scale) / 2, -(layer.fit === "stretch" ? lh : im.height * scale) / 2, layer.fit === "stretch" ? lw : im.width * scale, layer.fit === "stretch" ? lh : im.height * scale);
                    }
                }
            }
            ctx.restore();
        }
        ctx.restore();
        completed++;
    }
    // Actual exported UV mask plus four-pixel bleed, never an illustrative panel silhouette.
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0, resolution, resolution);
    // Opaque cloth stays opaque even when source PNG pixels are transparent.
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = doc.baseColor;
    ctx.fillRect(0, 0, resolution, resolution);
    ctx.globalCompositeOperation = "source-over";
    onProgress?.(100);
    return { canvas, milliseconds: performance.now() - start };
}
