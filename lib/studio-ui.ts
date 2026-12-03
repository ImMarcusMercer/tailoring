import { layerBounds, panelCentimeters } from './studio-compositor';
import type { StudioDocument, StudioLayer, PanelName } from './studio-document';

export function friendlyArtworkName(name: string) {
    const leaf = name.split(/[\\/]/).at(-1) || 'Artwork';
    return /^[a-f0-9-]{32,}(\.[a-z]+)?$/i.test(leaf) ? 'Uploaded artwork' : leaf;
}

export function defaultLogoPlacement(doc: StudioDocument, panel: PanelName, ratio: number) {
    const [pw, ph] = panelCentimeters(doc, panel);
    const chest = panel === 'front' && !['Pants','Shorts'].includes(doc.category);
    const leg = panel === 'front' && ['Pants','Shorts'].includes(doc.category);
    const width = Math.max(.1, Math.min(8, pw * .42, ph * .42 / Math.max(ratio, .001)));
    return { x: chest || leg ? .72 : .5, y: chest ? .28 : leg ? .55 : .5, widthCm: width, heightCm: Math.max(.1, Math.min(200, width * ratio)) };
}

/** Old packages have no purpose tag. Only offer these candidates in an explicit replacement confirmation. */
export function baseArtworkIds(doc: StudioDocument) {
    return doc.layers.filter(layer => layer.purpose === 'base' || (!layer.purpose && doc.mode === 'B' && layer.type === 'image' && layerBounds(doc, layer).w >= .8 && layerBounds(doc, layer).h >= .8)).map(layer => layer.id);
}

export function changeBaseMethod(doc: StudioDocument, mode: StudioDocument['mode'], replace: boolean): StudioDocument {
    const base = new Set(baseArtworkIds(doc));
    return { ...doc, mode, ...(replace ? { layers: doc.layers.filter(layer => !base.has(layer.id)), atlasSourceId: undefined, atlasConfirmed: false, atlasCoverage: undefined, pattern: { ...doc.pattern, sourceId: undefined, preset:undefined, color:undefined }, confirmedBlankPanels: [] } : {}) };
}

export function fitLayerInside(doc: StudioDocument, layer: StudioLayer): Partial<StudioLayer> {
    const b = layerBounds(doc, layer), angle = layer.rotation * Math.PI / 180;
    const rotatedW = Math.abs(b.w * Math.cos(angle)) + Math.abs(b.h * Math.sin(angle));
    const rotatedH = Math.abs(b.w * Math.sin(angle)) + Math.abs(b.h * Math.cos(angle));
    const factor = Math.min(1, .9 / rotatedW, .9 / rotatedH);
    return { widthCm: Math.max(.1, layer.widthCm * factor), heightCm: Math.max(.1, layer.heightCm * factor), x: .5, y: .5 };
}
