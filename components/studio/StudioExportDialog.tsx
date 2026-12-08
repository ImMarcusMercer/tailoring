"use client";
import {useState} from 'react';
import {StudioDialog} from './StudioControls';
export default function StudioExportDialog({hasOutfit,onClose,onExport}:{hasOutfit:boolean;onClose:()=>void;onExport:(type:'image'|'model',includeOutfit:boolean,notes:string)=>Promise<void>}){
 const [type,setType]=useState<'image'|'model'>('image'),[outfit,setOutfit]=useState(hasOutfit),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <StudioDialog title="Export design" onClose={()=>{if(!busy)onClose();}}><label className="su-field">Export type<select aria-label="Export type" disabled={busy} value={type} onChange={e=>setType(e.target.value as 'image'|'model')}><option value="image">Image - printing reference (.png)</option><option value="model">Model - editable Studio design (.glb)</option></select></label>
 <p>{type==='image'?'A finished front, back and side reference sheet for the printing department. This image is a visual reference, not the file sent to a printer.':'A textured 3D garment with editable Studio artwork and original images embedded. Another user can import this GLB into their own workspace.'}</p>
 {hasOutfit&&<label className="su-check"><input type="checkbox" checked={outfit} disabled={busy} onChange={e=>setOutfit(e.target.checked)}/>Include the selected upper and lower garments</label>}
 {type==='image'&&<label className="su-field">Printing department notes<textarea aria-label="Printing department notes" maxLength={500} value={notes} disabled={busy} onChange={e=>setNotes(e.target.value)}/></label>}
 <button className="su-primary" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await onExport(type,outfit,notes);}catch(e){setError(e instanceof Error?e.message:'Export failed.');}finally{setBusy(false);}}}>{busy?'Preparing export...':type==='image'?'Download reference image':'Download Studio model'}</button>
 {busy&&<p role="status">Preparing the finished design. Keep this window open.</p>}{error&&<p role="alert">{error}</p>}
 </StudioDialog>;
}
