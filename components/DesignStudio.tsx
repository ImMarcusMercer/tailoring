"use client";

import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import StudioEditor,{type EditorSession,type OutfitPreview} from './StudioEditor';
import {useShop} from './ShopProvider';
import {createStudioDocument,type StudioDocument} from '@/lib/studio-document';
import {studioTutorialKey} from '@/lib/studio-tutorial';
import {composeStudio} from '@/lib/studio-compositor';
import {useRouter} from 'next/navigation';
import {localDraft,saveStudioRecovery} from '@/lib/studio-store';
import {archiveStudioRecoveries} from '@/lib/studio-transfer-browser';
import {validateStudioTransfer,studioTransferFormat,type StudioTransfer} from '@/lib/studio-transfer';

type Slot='upper'|'Shorts'|'Pants';
type Lower='none'|'Shorts'|'Pants';
function initialLower(category:'Shorts'|'Pants'){
  return {...createStudioDocument(category),name:`Untitled ${category.toLowerCase()} design`,baseColor:'#334155'};
}
function useOutfitAtlas(doc:StudioDocument|undefined){
  const [rendered,setRendered]=useState<{doc:StudioDocument;canvas:HTMLCanvasElement}>();
  const [failed,setFailed]=useState<{doc:StudioDocument;message:string}>();
  useEffect(()=>{
    if(!doc)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>void composeStudio(doc,1024,controller.signal).then(result=>{
      if(!controller.signal.aborted)setRendered({doc,canvas:result.canvas});
    }).catch(error=>{if(!controller.signal.aborted)setFailed({doc,message:error instanceof Error?error.message:'Could not update the outfit preview.'});}),100);
    return()=>{clearTimeout(timer);controller.abort();};
  },[doc]);
  return {canvas:rendered && rendered.doc===doc?rendered.canvas:undefined,error:failed?.doc===doc?failed?.message:undefined};
}

/** One active editor, three retained sessions, and one combined 3D scene.
 * Drafts/publication remain individual garments under the existing business RPCs.
 */
export default function DesignStudio({openDraftId,importId}:{openDraftId?:string;importId?:string}){
  const {user}=useShop();
  const router=useRouter();
  const [generation,setGeneration]=useState(0),[importReady,setImportReady]=useState(!importId),[importError,setImportError]=useState('');
  const importJob=useRef<Promise<void>|null>(null);
  const [tutorialOpen,setTutorialOpen]=useState(false);
  const tutorialHandled=useRef(false),tutorialKey=studioTutorialKey(user.id);
  useEffect(()=>{
    tutorialHandled.current=false;
    const timer=setTimeout(()=>{
      if(tutorialHandled.current)return;
      try{if(localStorage.getItem(tutorialKey)==='seen')return;}catch{}
      setTutorialOpen(true);
    },350);
    return()=>clearTimeout(timer);
  },[tutorialKey]);
  const closeTutorial=useCallback(()=>{tutorialHandled.current=true;try{localStorage.setItem(tutorialKey,'seen');}catch{}setTutorialOpen(false);},[tutorialKey]);
  const [active,setActive]=useState<Slot>('upper'),[lower,setLower]=useState<Lower>('none');
  const [sessions,setSessions]=useState<Record<Slot,Partial<EditorSession>&{doc:StudioDocument}>>(()=>({
    upper:{doc:createStudioDocument()},Shorts:{doc:initialLower('Shorts')},Pants:{doc:initialLower('Pants')}
  }));
  const preferenceKey=`salapang-studio-outfit-${user.id}`;
  const importTransfer=useCallback(async(input:StudioTransfer)=>{
    const transfer=validateStudioTransfer(input),[main,lower]=transfer.documents;
    await archiveStudioRecoveries(user.id);
    const shorts=lower?.category==='Shorts'?lower:initialLower('Shorts'),pants=lower?.category==='Pants'?lower:initialLower('Pants');
    await saveStudioRecovery(`recovery-${user.id}`,user.id,main);
    await saveStudioRecovery(`recovery-${user.id}-outfit-shorts`,user.id,shorts);
    await saveStudioRecovery(`recovery-${user.id}-outfit-pants`,user.id,pants);
    const session=(doc:StudioDocument)=>({doc,savedDocument:createStudioDocument(doc.category),draft:null,resumed:true,view:'3d' as const});
    setSessions({upper:session(main),Shorts:session(shorts),Pants:session(pants)});setActive('upper');setLower(lower?.category==='Shorts'?'Shorts':lower?.category==='Pants'?'Pants':'none');setGeneration(n=>n+1);
    try{localStorage.setItem(preferenceKey,lower?.category||'none');}catch{}
    setImportReady(true);router.replace('/designs/studio/editor');
  },[user.id,preferenceKey,router]);
  useEffect(()=>{
    if(!importId)return;let alive=true;
    importJob.current||=(async()=>{
      if(!/^[0-9a-f-]{36}$/i.test(importId))throw new Error('Invalid imported model.');
      const saved=await localDraft(`recovery-${user.id}-archive-${importId}`);
      if(!saved||saved.owner_id!==user.id)throw new Error('The imported model is unavailable in this browser. Import the file again from Studio home.');
      await importTransfer(validateStudioTransfer({format:studioTransferFormat,version:1,documents:[saved.document,...(saved.importedOutfit?[saved.importedOutfit]:[])]}));
    })();
    void importJob.current.then(()=>{if(alive)setImportReady(true);}).catch(e=>{if(alive)setImportError(e.message);});
    return()=>{alive=false;};
  },[importId,user.id,importTransfer]);
  useEffect(()=>{
    const timer=setTimeout(()=>{
      try{const stored=localStorage.getItem(preferenceKey);if(stored==='Shorts'||stored==='Pants')setLower(stored);}catch{}
    },0);
    return()=>clearTimeout(timer);
  },[preferenceKey]);
  const updateSession=useCallback((session:EditorSession)=>setSessions(previous=>({...previous,[active]:session})),[active]);
  const upper=sessions.upper.doc,canCombine=!['Pants','Shorts','Dress'].includes(upper.category);
  const selectedLower=canCombine?lower:'none';
  const selectedDocument=selectedLower==='none'?undefined:sessions[selectedLower].doc;
  const lowerDocument=useMemo(()=>selectedDocument?{...selectedDocument,sex:upper.sex,size:upper.size}:undefined,[selectedDocument,upper.sex,upper.size]);
  const upperPreview=useOutfitAtlas(active==='upper'?undefined:upper),lowerPreview=useOutfitAtlas(lowerDocument);
  const chooseLower=useCallback((next:Lower)=>{
    setLower(next);try{localStorage.setItem(preferenceKey,next);}catch{}
    if(active!=='upper')setActive(next==='none'?'upper':next);
  },[active,preferenceKey]);
  const initialSession=active==='upper'?sessions.upper:{...sessions[active],doc:{...sessions[active].doc,sex:upper.sex,size:upper.size}};
  const outfit:OutfitPreview={upper,lowerDocument,upperAtlas:active==='upper'?sessions.upper.atlas:upperPreview.canvas,lower:selectedLower,lowerAtlas:lowerPreview.canvas,editingLower:active!=='upper',onLowerChange:chooseLower,previewError:upperPreview.error||lowerPreview.error};
  if(!importReady)return <section className="glass card"><p role={importError?'alert':'status'}>{importError||'Opening imported model...'}</p>{importError&&<a href="/designs/studio">Back to Studio home</a>}</section>;
  return <StudioEditor onImportTransfer={importTransfer} openDraftId={active==='upper'&&generation===0?openDraftId:undefined} tutorialOpen={tutorialOpen} onTutorialRequested={()=>setTutorialOpen(true)} onTutorialClose={closeTutorial} key={`${active}-${generation}`} initialSession={initialSession} recoverySuffix={active==='upper'?'':`-outfit-${active.toLowerCase()}`} onSession={updateSession} outfit={outfit}
    outfitControls={busy=>canCombine&&selectedLower!=='none'?<div className="su-outfit-bar" role="group" aria-label="Outfit editing">
      <strong>Editing</strong>
      <button disabled={busy} aria-pressed={active==='upper'} onClick={()=>setActive('upper')}>Edit upper</button>
      <button disabled={busy} aria-pressed={active!=='upper'} onClick={()=>setActive(selectedLower)}>Edit {selectedLower.toLowerCase()}</button>
      <span>Artwork and saved drafts are separate for each garment.</span>
    </div>:null}/>;
}
