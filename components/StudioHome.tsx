"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {readStudioTransfer,stageStudioImport} from '@/lib/studio-transfer-browser';
import {Plus,Clock,FolderOpen,RefreshCw,Shirt,TriangleAlert} from 'lucide-react';
import {StudioMembershipSummary,useStudioMembership} from './StudioMembership';
import {hasStudioSlot} from '@/lib/studio-membership';
import {studioSaveCapacity} from '@/lib/studio-membership-browser';
import PageHeader from './PageHeader';
import {useShop} from './ShopProvider';
import {clearStudioRecoveries,localDrafts,type StudioDraft} from '@/lib/studio-store';

type DesignSummary=Pick<StudioDraft,'id'|'owner_id'|'name'|'status'|'revision'|'updated_at'|'assigned_designer_id'|'assignment_notes'|'review_note'>&{category:string};
export default function StudioHome(){
  const {user}=useShop();const router=useRouter(),importInput=useRef<HTMLInputElement>(null);
  const {membership,openPlans}=useStudioMembership();
  const locked=user.role==='customer'&&(!membership||!hasStudioSlot(membership));
  const atCapacity=user.role==='customer'&&membership!==null&&!hasStudioSlot(membership);
  const newDesign=(event:React.MouseEvent<HTMLAnchorElement>)=>{if(locked){event.preventDefault();openPlans();}};
  const [importing,setImporting]=useState(false),[importError,setImportError]=useState(''),[clearingRecoveries,setClearingRecoveries]=useState(false),[recoveryClearError,setRecoveryClearError]=useState('');
  const [drafts,setDrafts]=useState<DesignSummary[]>([]),[recoveries,setRecoveries]=useState<StudioDraft[]>([]);
  const [tab,setTab]=useState<'recent'|'owned'|'assigned'|'review'>(user.role==='designer'?'assigned':'recent'),[search,setSearch]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
  const showAddSlotsCard=user.role==='customer'&&!user.guest&&(tab==='owned'||atCapacity);
  useEffect(()=>{
    let cancelled=false;
    const read=async()=>{
      const allLocal=await localDrafts().catch(error=>{if(user.demo)throw error;return [];});
      const local=allLocal.filter(d=>d.owner_id===user.id);
      if(!cancelled)setRecoveries(local.filter(d=>d.id.startsWith('recovery-')));
      const scoped=tab==='assigned'?allLocal.filter(d=>d.assigned_designer_id===user.id):tab==='review'&&['admin','owner'].includes(user.role)?allLocal.filter(d=>d.status!=='published'):local;
      let rows:DesignSummary[]=scoped.filter(d=>!d.id.startsWith('recovery-')).map(d=>({...d,category:d.document.category}));
      if(!user.demo){
        rows=[];let offset:number|null=0;
        while(offset!==null&&!cancelled){
          const response:Response=await fetch(`/api/studio/drafts?library=1&scope=${tab==='assigned'?'assigned':tab==='review'?'review':'owned'}&offset=${offset}`);
          const data:{drafts:DesignSummary[];nextOffset?:number|null;error?:string}=await response.json();
          if(!response.ok)throw new Error(data.error || 'Could not load your saved designs.');
          rows.push(...data.drafts);
          offset=typeof data.nextOffset==='number'&&data.nextOffset>offset?data.nextOffset:null;
        }
      }
      if(!cancelled){setDrafts(rows.sort((a,b)=>b.updated_at.localeCompare(a.updated_at)));setError('');}
    };
    void read().catch(e=>{if(!cancelled)setError(e.message);}).finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[user.id,user.demo,user.role,reload,tab]);
  const rows=useMemo(()=>{
    const matches=drafts.filter(d=>`${d.name} ${d.category}`.toLowerCase().includes(search.toLowerCase()));
    return tab==='recent'?matches.slice(0,12):matches;
  },[drafts,search,tab]);
  async function clearRecoveries(){
    if(clearingRecoveries||!recoveries.length)return;
    const confirmed=window.confirm(`Clear ${recoveries.length} unsaved browser recovery ${recoveries.length===1?'draft':'drafts'}? Saved account designs will not be affected.`);
    if(!confirmed)return;
    setClearingRecoveries(true);setRecoveryClearError('');
    try{await clearStudioRecoveries(user.id);setRecoveries([]);setReload(n=>n+1);}
    catch(error){setRecoveryClearError(error instanceof Error?error.message:'Could not clear browser recovery drafts.');}
    finally{setClearingRecoveries(false);}
  }
  return <div className="studio-home">
    <PageHeader title="Design Studio" subtitle="Start something new or pick up where you left off."/>
    <input ref={importInput} className="su-visually-hidden" type="file" tabIndex={-1} aria-label="Import design model from Studio home" accept=".glb,.json" disabled={importing} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||importing)return;setImporting(true);setImportError('');try{await studioSaveCapacity(user);const transfer=await readStudioTransfer(file),id=await stageStudioImport(user.id,transfer);router.push(`/designs/studio/editor?import=${id}`);}catch(error){setImportError(error instanceof Error?error.message:'Cannot import model.');setImporting(false);}}}/>
    {importing&&<p role="status">Validating and opening the shared model...</p>}{importError&&<p role="alert">{importError}</p>}
    <div className="studio-home-start">
      <Link className="glass card studio-home-new" href="/designs/studio/editor?new=1" onClick={newDesign}><Plus size={28}/><h2>Create a new design</h2><p>Choose your clothing, add colors, artwork and text, and preview it in 3D.</p></Link>
      <Link className="glass card" href="/designs"><Shirt size={28}/><h2>Explore the catalog</h2><p>Find a published design and customize a private copy.</p></Link>
      <button className="glass card studio-home-import" disabled={importing} onClick={()=>locked?openPlans():importInput.current?.click()}><FolderOpen size={28}/><h2>Import a design model</h2><p>Open a shared Studio GLB or editable JSON file as your own design.</p></button>
    </div>
    {recoveries.length>0 && <section className="studio-home-recovery" aria-label="Browser drafts"><div className="studio-home-recovery-heading"><div><h2>Continue on this device</h2><p className="muted">Unsaved work recovered in this browser. Account designs are listed below.</p></div><button className="btn btn-ghost" type="button" onClick={()=>void clearRecoveries()} disabled={clearingRecoveries}>{clearingRecoveries?'Clearing…':'Clear recovery drafts'}</button></div>{recoveryClearError&&<p role="alert">{recoveryClearError}</p>}<div className="studio-home-recovery-grid">{recoveries.map(d=>{
      const slot=d.id===`recovery-${user.id}`?'upper':d.id.endsWith('-outfit-shorts')?'Shorts':d.id.endsWith('-outfit-pants')?'Pants':d.id.startsWith(`recovery-${user.id}-archive-`)?d.id.slice(`recovery-${user.id}-`.length):null;
      return slot&&<Link className="glass card" key={d.id} href={`/designs/studio/editor?recovery=${slot}`}><Clock size={18}/><strong>{d.name || 'Untitled design'}</strong><span>{d.document.category} · {new Date(d.updated_at).toLocaleString()}</span><b>Continue editing →</b></Link>;
    })}</div></section>}
    <section aria-label="Your saved designs">
      <div className="studio-home-toolbar"><div role="group" aria-label="Design library filter"><button className={`btn ${tab==='recent'?'btn-accent':'btn-ghost'}`} aria-pressed={tab==='recent'} onClick={()=>setTab('recent')}><Clock size={17}/>Recent</button><button className={`btn ${tab==='owned'?'btn-accent':'btn-ghost'}`} aria-pressed={tab==='owned'} onClick={()=>setTab('owned')}><FolderOpen size={17}/>My designs</button>{user.role==='designer' && <button className={`btn ${tab==='assigned'?'btn-accent':'btn-ghost'}`} aria-pressed={tab==='assigned'} onClick={()=>setTab('assigned')}>Assigned work</button>}{['admin','owner'].includes(user.role) && <button className={`btn ${tab==='review'?'btn-accent':'btn-ghost'}`} aria-pressed={tab==='review'} onClick={()=>setTab('review')}>Shop design work</button>}</div><input className="input" aria-label="Search my designs" placeholder="Search your designs" value={search} onChange={e=>setSearch(e.target.value)}/><button className="btn btn-ghost" onClick={()=>setReload(n=>n+1)} aria-label="Refresh design library"><RefreshCw size={17}/></button></div>
      {tab==='owned'&&user.role==='customer'&&!user.guest&&<StudioMembershipSummary hideAction hideWarning/>}
      {loading?<p role="status">Loading your designs…</p>:error?<p role="alert">{error}</p>:<>
        {!rows.length&&<div className="glass card empty-state"><h2>{search?'No matching designs':'Your next idea starts here'}</h2><p>{search?'Try another name or clothing type.':'Create a design and save a draft to find it here.'}</p></div>}
        <div className="studio-home-designs">{rows.map(d=><article key={d.id} className="glass card studio-home-design"><div className="studio-home-design-icon"><Shirt size={40}/><span>{d.category}</span></div><h2>{d.name}</h2><span className="muted">{d.status} · Revision {d.revision}</span>{d.assignment_notes && <p>Specifications: {d.assignment_notes}</p>}{d.review_note && <p>Shop review: {d.review_note}</p>}<time dateTime={d.updated_at}>{new Date(d.updated_at).toLocaleString()}</time><Link className="btn btn-accent" href={`/designs/studio/editor?draft=${encodeURIComponent(d.id)}`}>Open design</Link></article>)}{showAddSlotsCard&&<button className={`glass card studio-home-design studio-home-add-slots${atCapacity?' is-full':''}`} type="button" onClick={openPlans} aria-label={atCapacity?'All design slots are full. Add more slots':'Add more design slots'}><div className="studio-home-design-icon">{atCapacity?<TriangleAlert size={40}/>:<Plus size={40}/>}<span>{atCapacity?'Slots full':'Design capacity'}</span></div><h2>{atCapacity?'All slots used':'Add More Slots'}</h2><span className={atCapacity?'studio-home-slot-warning':'muted'}>{atCapacity?`All ${membership?.limit} slots are in use. Choose a plan to save more designs.`:'View plans and save more designs'}</span></button>}</div>
      </>}
    </section>
  </div>;
}
