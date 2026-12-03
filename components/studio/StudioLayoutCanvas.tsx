"use client";
import { useEffect, useRef } from 'react';
import { layerBounds, panelRect, uvToPanel } from '@/lib/studio-compositor';
import type { PanelName, StudioDocument, StudioLayer } from '@/lib/studio-document';

type Props = { doc: StudioDocument; atlas?: HTMLCanvasElement; selected: string; panel: PanelName; fullAtlas: boolean; guide: boolean; snap: boolean; readOnly: boolean; onSelect: (layer: StudioLayer) => void; onChange: (doc: StudioDocument, checkpoint?: boolean) => void; onSourceDrop: (u: number, v: number, source: string) => void; onFile: (file: File, panel: PanelName) => void };
export default function StudioLayoutCanvas({ doc, atlas, selected, panel, fullAtlas, guide, snap, readOnly, onSelect, onChange, onSourceDrop, onFile }: Props) {
    const canvas = useRef<HTMLCanvasElement>(null), drag = useRef<{ layer: StudioLayer; u: number; v: number; kind: 'move' | 'size' | 'rotate'; first: boolean } | null>(null);
    const rect = panelRect(doc.category, panel), span = Math.max(rect[2], rect[3]) * 1.16;
    const box = fullAtlas ? [0, 0, 1, 1] : [rect[0] + rect[2] / 2 - span / 2, rect[1] + rect[3] / 2 - span / 2, span, span];
    function points(layer: StudioLayer) {
        const b = layerBounds(doc, layer), r = panelRect(doc.category, layer.panel), angle = layer.rotation * Math.PI / 180;
        const convert = (x: number, y: number) => { const u = r[0] + b.x * r[2] + x * Math.cos(angle) - y * Math.sin(angle), v = r[1] + b.y * r[3] + x * Math.sin(angle) + y * Math.cos(angle); return [(u - box[0]) / box[2] * 1024, (v - box[1]) / box[3] * 1024]; };
        return { corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => convert(x * b.w * r[2] / 2, y * b.h * r[3] / 2)), rotate: convert(0, -b.h * r[3] / 2 - box[3] * .045) };
    }
    useEffect(() => {
        const c = canvas.current; if (!c || !atlas) return;
        const ctx = c.getContext('2d')!; ctx.clearRect(0, 0, 1024, 1024); ctx.fillStyle = '#edf2f2'; ctx.fillRect(0, 0, 1024, 1024);
        if (fullAtlas) ctx.drawImage(atlas, 0, 0);
        else ctx.drawImage(atlas, rect[0] * 1024, rect[1] * 1024, rect[2] * 1024, rect[3] * 1024, (rect[0] - box[0]) / box[2] * 1024, (rect[1] - box[1]) / box[3] * 1024, rect[2] / box[2] * 1024, rect[3] / box[3] * 1024);
        if (guide) { ctx.strokeStyle = '#687e83'; ctx.lineWidth = 2; const parts = fullAtlas ? ['front', 'back', 'leftSleeve', 'rightSleeve', 'collar', 'leftCuff', 'rightCuff', 'waistband'] : [panel]; for (const part of parts) { let r; try { r = panelRect(doc.category, part as PanelName); } catch { continue; } if (!r) continue; ctx.strokeRect((r[0] - box[0]) / box[2] * 1024, (r[1] - box[1]) / box[3] * 1024, r[2] / box[2] * 1024, r[3] / box[3] * 1024); } }
        const layer = doc.layers.find(l => l.id === selected && l.visible); if (!layer || (!fullAtlas && layer.panel !== panel)) return;
        const p = points(layer); ctx.strokeStyle = '#1f6f5f'; ctx.lineWidth = 3; ctx.beginPath(); p.corners.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke();
        if (!readOnly && !layer.locked) { const middle = [(p.corners[0][0] + p.corners[1][0]) / 2, (p.corners[0][1] + p.corners[1][1]) / 2]; ctx.beginPath(); ctx.moveTo(...middle as [number, number]); ctx.lineTo(...p.rotate as [number, number]); ctx.stroke(); for (const [x, y] of [...p.corners, p.rotate]) { ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke(); } }
        // The view transform and point helper derive solely from the dependencies below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [atlas, doc, selected, panel, fullAtlas, guide, readOnly]);
    function position(e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) { const r = e.currentTarget.getBoundingClientRect(); return { u: box[0] + (e.clientX - r.left) / r.width * box[2], v: box[1] + (e.clientY - r.top) / r.height * box[3], px: (e.clientX - r.left) / r.width * 1024, py: (e.clientY - r.top) / r.height * 1024, threshold: 22 / r.width * 1024 }; }
    return <canvas ref={canvas} width={1024} height={1024} aria-label="2D garment panel workspace" tabIndex={0} onPointerDown={e => {
        if (readOnly) return; const pos = position(e); let layer = doc.layers.find(l => l.id === selected && !l.locked && l.visible && (fullAtlas || l.panel === panel)), kind: 'move' | 'size' | 'rotate' = 'move';
        if (layer) { const p = points(layer); if (Math.hypot(pos.px - p.rotate[0], pos.py - p.rotate[1]) <= pos.threshold) kind = 'rotate'; else if (p.corners.some(([x, y]) => Math.hypot(pos.px - x, pos.py - y) <= pos.threshold)) kind = 'size'; else layer = undefined; }
        if (!layer) layer = [...doc.layers].reverse().find(l => { if (!l.visible || l.locked || (!fullAtlas && l.panel !== panel)) return false; const b = layerBounds(doc, l), r = panelRect(doc.category, l.panel), x = pos.u - r[0] - b.x * r[2], y = pos.v - r[1] - b.y * r[3], a = l.rotation * Math.PI / 180; return Math.abs(x * Math.cos(a) + y * Math.sin(a)) <= b.w * r[2] / 2 && Math.abs(-x * Math.sin(a) + y * Math.cos(a)) <= b.h * r[3] / 2; });
        if (layer) { onSelect(layer); drag.current = { layer, u: pos.u, v: pos.v, kind, first: true }; e.currentTarget.setPointerCapture(e.pointerId); }
    }} onPointerMove={e => { const d = drag.current; if (!d) return; const pos = position(e), r = panelRect(doc.category, d.layer.panel); let patch: Partial<StudioLayer>;
        if (d.kind === 'move') { let x = Math.max(0, Math.min(1, d.layer.x + (pos.u - d.u) / r[2])), y = Math.max(0, Math.min(1, d.layer.y + (pos.v - d.v) / r[3])); if (snap) { x = Math.round(x * 100) / 100; y = Math.round(y * 100) / 100; } patch = { x, y }; }
        else { const cx = r[0] + d.layer.x * r[2], cy = r[1] + d.layer.y * r[3]; if (d.kind === 'rotate') patch = { rotation: Math.max(-180, Math.min(180, Math.atan2(pos.v - cy, pos.u - cx) * 180 / Math.PI + 90)) }; else { const original = Math.hypot(d.u - cx, d.v - cy), factor = Math.max(.05, Math.hypot(pos.u - cx, pos.v - cy) / Math.max(original, .0001)), bound = Math.min(factor, 150 / d.layer.widthCm, 200 / d.layer.heightCm); patch = { widthCm: Math.max(.1, d.layer.widthCm * bound), heightCm: Math.max(.1, d.layer.heightCm * bound) }; } }
        onChange({ ...doc, layers: doc.layers.map(l => l.id === d.layer.id ? { ...l, ...patch } : l) }, d.first); d.first = false;
    }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (readOnly) return; const pos = position(e), hit = uvToPanel(doc.category, pos.u, pos.v); if (!hit || (!fullAtlas && hit.p.id !== panel)) return; const id = e.dataTransfer.getData('application/x-studio-source'); if (id) onSourceDrop(pos.u, pos.v, id); else if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0], hit.p.id as PanelName); }} onKeyDown={e => { const layer = doc.layers.find(l => l.id === selected); if (readOnly || !layer || layer.locked || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return; e.preventDefault(); const step = e.shiftKey ? .05 : .01; onChange({ ...doc, layers: doc.layers.map(l => l.id === layer.id ? { ...l, x: Math.max(0, Math.min(1, l.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0))), y: Math.max(0, Math.min(1, l.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0))) } : l) }); }}/ >;
}
