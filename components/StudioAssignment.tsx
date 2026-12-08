"use client";
import {useState} from 'react';
import {useShop} from './ShopProvider';
import {localDraft,saveLocalDraft,type StudioDraft} from '@/lib/studio-store';
export default function StudioAssignment({draft,onAssigned}:{draft:StudioDraft;onAssigned:(draft:StudioDraft)=>void}){
 const {state,user}=useShop();const [designer,setDesigner]=useState(draft.assigned_designer_id||''),[notes,setNotes]=useState(draft.assignment_notes||''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 return <details><summary>Assign design work</summary><p>Designers can edit only their assigned artwork and specifications. Approval and publishing remain administrator actions.</p><form onSubmit={async e=>{
  e.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');try{
   let next:StudioDraft;
   if(user.demo){
    const latest=await localDraft(draft.id);if(!latest)throw new Error('Save the draft before assigning work.');
    if(latest.status==='published')throw new Error('Published designs are immutable.');
    if(designer&&!state.profiles.some(p=>p.id===designer&&p.role==='designer'))throw new Error('Choose a designer account.');
    next={...latest,revision:latest.revision+1,assigned_designer_id:designer||null,assignment_notes:notes,assigned_by:user.id,assigned_at:new Date().toISOString()};await saveLocalDraft(next);
   }else{
    const response=await fetch('/api/studio/assign',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:draft.id,designerId:designer||null,notes})});const data=await response.json();if(!response.ok)throw new Error(data.error);next=data.draft;
   }
   onAssigned(next);setMessage(designer?'Design work assigned.':'Assignment removed.');
  }catch(e){setError(e instanceof Error?e.message:'Could not assign design.');}finally{setBusy(false);}
 }}><label>Designer<select aria-label="Assigned designer" value={designer} disabled={busy} onChange={e=>setDesigner(e.target.value)}><option value="">Unassigned</option>{state.profiles.filter(p=>p.role==='designer').map(p=><option key={p.id} value={p.id}>{p.display_name||p.id}</option>)}</select></label><label>Design specifications<textarea aria-label="Design assignment specifications" value={notes} disabled={busy} maxLength={2000} onChange={e=>setNotes(e.target.value)}/></label><button disabled={busy||draft.status==='published'} type="submit">{busy?'Assigning...':'Save assignment'}</button></form>{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details>;
}
