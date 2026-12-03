"use client";
/* Local alpha previews must stay unoptimized and on this device. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { initialCrop, type CropState, type StudioDocument } from "@/lib/studio-document";
import { loadStudioImage, processStudioCrop } from "@/lib/studio-images";
type Source = StudioDocument["sources"][number];
export default function StudioCropper({ source, onApply, onClose }: {
    source: Source;
    onApply: (crop: CropState, result: {
        url: string;
        width: number;
        height: number;
        alpha: boolean;
    }) => void;
    onClose: () => void;
}) {
    const dialogRef=useRef<HTMLElement>(null), closeRef=useRef(onClose),applyVersion=useRef(0);
    useEffect(()=>{closeRef.current=onClose;},[onClose]);
    useEffect(()=>{const previous=document.activeElement as HTMLElement|null;const dialog=dialogRef.current;dialog?.querySelector<HTMLElement>('select,button,input')?.focus();const keys=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();applyVersion.current++;closeRef.current();}if(event.key==='Tab'&&dialog){const elements=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]'));const first=elements[0],last=elements.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};document.addEventListener('keydown',keys);return()=>{
// This numeric cancellation token invalidates pending local work, not a DOM node.
// eslint-disable-next-line react-hooks/exhaustive-deps
applyVersion.current++;document.removeEventListener('keydown',keys);previous?.focus();};},[]);
    const [crop, setCrop] = useState<CropState>(source.crop || initialCrop), [past, setPast] = useState<CropState[]>([]), [future, setFuture] = useState<CropState[]>([]), [preview, setPreview] = useState(""), [error, setError] = useState(""), [tool, setTool] = useState("crop"), [radius, setRadius] = useState(.025), [surface, setSurface] = useState("checker");
    const canvas = useRef<HTMLCanvasElement>(null), drag = useRef<{
        x: number;
        y: number;
        state: CropState;
        kind: string;
    } | null>(null);
    function change(next: CropState) { setPast(p => [...p.slice(-29), crop]); setFuture([]); setCrop(next); }
    useEffect(() => { let cancelled = false; void loadStudioImage(source.originalUrl).then(im => { if (cancelled || !canvas.current)
        return; const c = canvas.current; c.width = im.width; c.height = im.height; c.getContext("2d")!.drawImage(im, 0, 0); }); return () => { cancelled = true; }; }, [source.originalUrl]);
    useEffect(() => { let cancelled = false; const timer = setTimeout(() => { void processStudioCrop(source.originalUrl, crop).then(result => { if (!cancelled)
        setPreview(result.url); }).catch(e => { if (!cancelled)
        setError(String(e)); }); }, 150); return () => { cancelled = true; clearTimeout(timer); }; }, [source.originalUrl, crop]);
    function position(e: React.PointerEvent) { const r = canvas.current!.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.x) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.y) / r.height)) }; }
    function down(e: React.PointerEvent, kind = tool) { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const p = position(e); drag.current = { ...p, state: crop, kind }; setPast(p => [...p.slice(-29), crop]); setFuture([]); if (kind === "pick") {
        const c = canvas.current!, pixel = c.getContext("2d")!.getImageData(Math.min(c.width - 1, Math.floor(p.x * c.width)), Math.min(c.height - 1, Math.floor(p.y * c.height)), 1, 1).data;
        setCrop({ ...crop, background: '#' + [...pixel.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('') });
        drag.current = null;
    }
    else if (kind === "erase" || kind === "restore")
        setCrop({ ...crop, strokes: [...crop.strokes, { restore: kind === "restore", radius, points: [[p.x, p.y]] }] }); }
    function move(e: React.PointerEvent) { const d = drag.current; if (!d)
        return; const p = position(e); if (d.kind === "erase" || d.kind === "restore") {
        setCrop(c => ({ ...c, strokes: c.strokes.map((s, i) => i === c.strokes.length - 1 ? { ...s, points: [...s.points.slice(-498), [p.x, p.y]] } : s) }));
        return;
    } const dx = p.x - d.x, dy = p.y - d.y; if (d.kind === "pan")
        setCrop({ ...d.state, panX: Math.max(-1, Math.min(1, d.state.panX + dx)), panY: Math.max(-1, Math.min(1, d.state.panY + dy)) });
    else if (d.kind === "resize") {
        const width = Math.max(.02, Math.min(1 - d.state.x, d.state.width + dx));
        setCrop({ ...d.state, width, height: d.state.shape === "rectangle" ? Math.max(.02, Math.min(1 - d.state.y, d.state.height + dy)) : Math.min(1 - d.state.y, width * (source.originalWidth || source.width) / (source.originalHeight || source.height)) });
    }
    else
        setCrop({ ...d.state, x: Math.max(0, Math.min(1 - d.state.width, d.state.x + dx)), y: Math.max(0, Math.min(1 - d.state.height, d.state.y + dy)) }); }
    return <section ref={dialogRef} className="studio-crop-dialog glass card" role="dialog" aria-modal="true" aria-label="Prepare logo"><h2>Prepare your logo</h2><p>For simple round or square logos, use the crop tool. If your logo has detailed or irregular edges, we recommend uploading a transparent PNG for the best results.</p><p className="su-note">A shape keeps the background inside it. Remove background only removes matching edge-connected pixels. Enclosed white details are preserved.</p>
    <div className="studio-crop-grid"><div><div className="studio-crop-source checker" onPointerDown={e => down(e)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} style={{ touchAction: "none" }}><canvas ref={canvas} aria-label="Original logo crop workspace"/><div className="crop-box" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%`, borderRadius: crop.shape === "circle" ? "50%" : 0, pointerEvents: tool === "crop" ? "auto" : "none" }}><button type="button" aria-label="Resize crop" className="crop-handle" onPointerDown={e => down(e, "resize")} onPointerMove={move} onPointerUp={() => { drag.current = null; }}>↘</button></div></div><p>Original: {(source.originalWidth || source.width)} × {(source.originalHeight || source.height)} px. Drag crop to move, corner to resize. Use Pan to move artwork inside the crop.</p></div><div className={`studio-crop-result ${surface}`}><p>Processed preview</p>{preview && <img src={preview} alt="Processed logo with alpha mask"/>}</div></div>
    <div className="studio-properties"><label>Crop shape<select aria-label="Crop shape" value={crop.shape} onChange={e => { const shape = e.target.value as CropState['shape']; const side = Math.min(crop.width * (source.originalWidth || source.width), crop.height * (source.originalHeight || source.height)); change({ ...crop, shape, ...(shape !== "rectangle" ? { width: side / (source.originalWidth || source.width), height: side / (source.originalHeight || source.height) } : {}) }); }}><option value="rectangle">Rectangle / keep original</option><option value="square">Square</option><option value="circle">Circle</option></select></label><label>Tool<select aria-label="Crop tool" value={tool} onChange={e => setTool(e.target.value)}><option value="crop">Move crop</option><option value="pan">Pan image</option><option value="pick">Pick background color</option><option value="erase">Erase brush</option><option value="restore">Restore brush</option></select></label>
    {([['x', 0, 1, .01], ['y', 0, 1, .01], ['width', .02, 1, .01], ['height', .02, 1, .01], ['zoom', 1, 8, .1], ['panX', -1, 1, .01], ['panY', -1, 1, .01], ['rotation', -180, 180, 1], ['tolerance', 0, 150, 1]] as const).map(([key, min, max, step]) => <label key={key}>{key}<input aria-label={`Crop ${key}`} type="number" min={min} max={max} step={step} value={crop[key]} onChange={e => { const value = Math.max(min, Math.min(max, Number(e.target.value))); const next = { ...crop, [key]: value }; if (crop.shape !== "rectangle" && key === "width")
        next.height = Math.min(1, value * (source.originalWidth || source.width) / (source.originalHeight || source.height)); if (crop.shape !== "rectangle" && key === "height")
        next.width = Math.min(1, value * (source.originalHeight || source.height) / (source.originalWidth || source.width)); change(next); }}/></label>)}
    <label>Background color<input aria-label="Background removal color" type="color" value={crop.background || "#ffffff"} onChange={e => change({ ...crop, background: e.target.value })}/></label><label>Brush size<input aria-label="Brush size" type="range" min=".005" max=".15" step=".005" value={radius} onChange={e => setRadius(Number(e.target.value))}/></label><label>Preview surface<select aria-label="Preview surface" value={surface} onChange={e => setSurface(e.target.value)}><option value="checker">Checkerboard</option><option value="light">Light fabric</option><option value="dark">Dark fabric</option></select></label></div>
    <p>Local color removal works best with a plain background. JPEG artifacts and similar foreground/background colors need manual erase/restore. No image is sent to an AI service.</p><div className="studio-actions"><button onClick={() => change({ ...crop, background: crop.background || "#ffffff" })}>Remove background</button><button onClick={() => change({ ...crop, background: null, strokes: [] })}>Keep original background</button><button disabled={!past.length} onClick={() => { setFuture(f => [crop, ...f]); setCrop(past[past.length - 1]); setPast(p => p.slice(0, -1)); }}>Undo crop</button><button disabled={!future.length} onClick={() => { setPast(p => [...p, crop]); setCrop(future[0]); setFuture(f => f.slice(1)); }}>Redo crop</button><button onClick={() => change(initialCrop)}>Reset crop</button><button onClick={()=>{applyVersion.current++;onClose();}}>Cancel</button><button className="btn-accent" onClick={() => { const version=++applyVersion.current; void processStudioCrop(source.originalUrl, crop).then(result => {if(version===applyVersion.current)onApply(crop, result);}).catch(e => setError(String(e))); }}>Apply crop</button></div>{error && <p role="alert">{error}</p>}
  </section>;
}
