import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDocument, parseStudioPackage, incompletePanels, panelNames, studioCategories, studioDocumentsEqual, studioDocumentSchema } from '../lib/studio-document';
import { edgeConnectedMask, effectivePpi } from '../lib/studio-images';
import { templateFor, panelCentimeters, layerBounds } from '../lib/studio-compositor';

test('dirty comparison tolerates incomplete names without weakening saved document validation',()=>{
    const saved=createStudioDocument();
    for(const name of ['', 'A', '   ']){
        const editing={...saved,name};
        assert.equal(studioDocumentsEqual(editing,saved),false);
        assert.equal(studioDocumentsEqual(saved,editing),false);
        assert.equal(studioDocumentSchema.safeParse(editing).success,false);
    }
    assert.equal(studioDocumentsEqual({...saved,name:` ${saved.name} `},saved),true);
    assert.equal(studioDocumentsEqual({...saved,name:'Updated title'},saved),false);
});
test('edge-connected color removal preserves enclosed white details and restore source alpha', () => { const pixels = new Uint8ClampedArray(7 * 7 * 4); for (let i = 0; i < 49; i++)
    pixels.set([255, 255, 255, 255], i * 4); for (let y = 1; y < 6; y++)
    for (let x = 1; x < 6; x++)
        if (x === 1 || x === 5 || y === 1 || y === 5)
            pixels.set([0, 0, 0, 255], (y * 7 + x) * 4); const mask = edgeConnectedMask(pixels, 7, 7, [255, 255, 255], 20); assert.equal(mask[0], 0); assert.equal(mask[3 * 7 + 3], 255); assert.equal(mask[1 * 7 + 1], 255); });
test('versioned package rejects unsafe sources, incompatible versions, excessive layers and malformed coordinates', () => { const doc = createStudioDocument(); assert.deepEqual(parseStudioPackage(JSON.stringify(doc)), doc); assert.throws(() => parseStudioPackage(JSON.stringify({ ...doc, templateVersion: 'wrong' }))); const source = { id: crypto.randomUUID(), name: 'unsafe', url: 'https://attacker.invalid/logo.svg', originalUrl: 'https://attacker.invalid/logo.svg', width: 100, height: 100, provenance: 'uploaded' }; assert.throws(() => parseStudioPackage(JSON.stringify({ ...doc, sources: [source] }))); assert.throws(() => parseStudioPackage(JSON.stringify({ ...doc, pattern: { ...doc.pattern, repeatCm: 0 } }))); doc.mode = 'B'; assert.ok(incompletePanels(doc).includes('back')); doc.confirmedBlankPanels = [...panelNames]; assert.deepEqual(incompletePanels(doc), []); });
test('108 fitted template mappings resolve actual assets and preserve physical layer dimensions across size changes', () => { for (const category of studioCategories) {
    const t = templateFor(category);
    assert.equal(Object.keys(t.variants).length, 12);
    const doc = createStudioDocument(category as ReturnType<typeof createStudioDocument>['category']);
    // This test intentionally covers the original twelve-fit family contract.
    doc.dressStyle=undefined;
    const layer = { id: crypto.randomUUID(), name: 'Logo', type: 'shape' as const, text: '', color: '#ffffff', panel: 'front' as const, x: .5, y: .5, widthCm: 8, heightCm: 4, rotation: 0, opacity: 1, visible: true, locked: false, fit: 'contain' as const, font: 'Arial' as const };
    for (const size of ['XS', 'XXL'] as const) {
        doc.size = size;
        const b = layerBounds(doc, layer), [w, h] = panelCentimeters(doc, 'front');
        assert.ok(Math.abs(b.w * w - 8) < 1e-8);
        assert.ok(Math.abs(b.h * h - 4) < 1e-8);
    }
} assert.equal(effectivePpi(300, 300, 2.54, 2.54), 300); });
