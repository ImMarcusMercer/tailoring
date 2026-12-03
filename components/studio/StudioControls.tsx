"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { UploadCloud, X } from 'lucide-react';
import type { PanelName } from '@/lib/studio-document';

export const partNames: Record<PanelName, string> = { front: 'Front', back: 'Back', leftSleeve: 'Left sleeve', rightSleeve: 'Right sleeve', collar: 'Collar', leftCuff: 'Left cuff', rightCuff: 'Right cuff', waistband: 'Waistband' };
export const fabricColors = ['#e5edf2', '#ffffff', '#172c3a', '#1f6f5f', '#b93649', '#e4b15e', '#5483b3', '#24282d'];

/** Formatting is presentation only. Unedited values retain their saved precision. */
export function StudioNumber({ label, value, min, max, step = .1, onChange, disabled = false }: { label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void; disabled?: boolean }) {
    const [editing, setEditing] = useState(false), [text, setText] = useState(String(Number(value.toFixed(2))));
    const id = useId();
    useEffect(() => { if (!editing) { const timer = setTimeout(() => setText(String(Number(value.toFixed(2)))), 0); return () => clearTimeout(timer); } }, [value, editing]);
    const valid = text !== '' && Number.isFinite(Number(text)) && Number(text) >= min && Number(text) <= max;
    return <label className="su-field" htmlFor={id}><span>{label}</span><input id={id} aria-label={label} type="number" inputMode="decimal" min={min} max={max} step={step} value={text} disabled={disabled} aria-invalid={!valid} onFocus={() => setEditing(true)} onChange={event => { const next = event.target.value; setText(next); if (next !== '' && Number.isFinite(Number(next)) && Number(next) >= min && Number(next) <= max) onChange(Number(next)); }} onBlur={() => { setEditing(false); setText(String(Number(value.toFixed(2)))); }}/>{!valid && <small>Enter a value from {min} to {max}.</small>}</label>;
}

export function StudioUpload({ label, inputLabel = label, onFile, disabled, hint = 'PNG, JPG or WebP · up to 8 MB', accept = 'image/png,image/jpeg,image/webp' }: { label: string; inputLabel?: string; onFile: (file: File) => void; disabled?: boolean; hint?: string; accept?: string }) {
    const ref = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
    return <div className={`su-upload ${over ? 'is-over' : ''}`} onDragOver={e => { e.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); if (!disabled && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); }}><UploadCloud size={26} aria-hidden="true"/><strong>{label}</strong><span>{hint}</span><button type="button" disabled={disabled} onClick={() => ref.current?.click()} aria-label={`Browse files for ${label}`}>Browse files</button><input ref={ref} className="su-visually-hidden" tabIndex={-1} type="file" aria-label={inputLabel} accept={accept} disabled={disabled} onChange={e => { if (e.target.files?.[0]) onFile(e.target.files[0]); e.target.value = ''; }}/></div>;
}

export function StudioDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null), close = useRef(onClose), id = useId();
    useEffect(() => { close.current = onClose; }, [onClose]);
    useEffect(() => { const previous = document.activeElement as HTMLElement | null; ref.current?.querySelector<HTMLElement>('button,input,select')?.focus(); const handle = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); } if (e.key === 'Tab') { const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)') || []), first = nodes[0], last = nodes.at(-1); if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); } } }; document.addEventListener('keydown', handle); return () => { document.removeEventListener('keydown', handle); previous?.focus(); }; }, []);
    return <div className="studio-modal-backdrop"><div className="su-dialog" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}><header><h2 id={id}>{title}</h2><button type="button" className="su-icon" aria-label={`Close ${title}`} onClick={onClose}><X size={20}/></button></header>{children}</div></div>;
}
