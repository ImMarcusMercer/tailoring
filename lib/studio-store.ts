import { studioDocumentSchema, type StudioDocument } from "./studio-document";
import { studioImageBlob } from "./studio-images";
import {StudioSlotLimitError} from './studio-membership';
export type StudioDraft = {
    id: string;
    owner_id: string;
    revision: number;
    name: string;
    status: "draft" | "submitted" | "approved" | "rejected" | "published";
    document: StudioDocument;
    atlas_id?: string;
    atlasUrl?: string;
    review_note?: string;
    assigned_designer_id?: string|null;
    assignment_notes?: string;
    assigned_by?: string|null;
    assigned_at?: string|null;
    importedOutfit?: StudioDocument;
    updated_at: string;
};
async function database() { return new Promise<IDBDatabase>((resolve, reject) => { const req = indexedDB.open("salapang-studio-v1", 1); req.onupgradeneeded = () => { req.result.createObjectStore("drafts", { keyPath: "id" }); }; req.onsuccess = () => resolve(req.result); req.onerror = () => reject(new Error("Draft storage unavailable.")); }); }
export async function localDrafts() { const db = await database(); try {
    return await new Promise<StudioDraft[]>((resolve, reject) => { const req = db.transaction("drafts").objectStore("drafts").getAll(); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}
finally {
    db.close();
} }
export async function localDraft(id:string){
    const db=await database();try{
        return await new Promise<StudioDraft|undefined>((resolve,reject)=>{
            const request=db.transaction('drafts').objectStore('drafts').get(id);
            request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
        });
    }finally{db.close();}
}
export async function clearStudioRecoveries(ownerId:string){
    const db=await database();try{return await new Promise<number>((resolve,reject)=>{
        const tx=db.transaction('drafts','readwrite'),request=tx.objectStore('drafts').openCursor();let removed=0;
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{const cursor=request.result;if(!cursor)return;const id=String(cursor.key),prefix=`recovery-${ownerId}`;
            if((id===prefix||id.startsWith(`${prefix}-`))&&cursor.value.owner_id===ownerId){cursor.delete();removed++;}
            cursor.continue();
        };
        tx.oncomplete=()=>resolve(removed);tx.onerror=()=>reject(new Error('Could not clear browser recovery drafts.'));tx.onabort=()=>reject(new Error('Could not clear browser recovery drafts.'));
    });}finally{db.close();}
}
export async function countLocalStudioDesigns(ownerId:string){
    const db=await database();try{return await new Promise<number>((resolve,reject)=>{
        let count=0;const request=db.transaction('drafts').objectStore('drafts').openCursor();
        request.onerror=()=>reject(request.error);request.onsuccess=()=>{const cursor=request.result;if(!cursor){resolve(count);return;}if(!String(cursor.key).startsWith('recovery-')&&cursor.value.owner_id===ownerId)count++;cursor.continue();};
    });}finally{db.close();}
}
export async function saveLocalDraft(draft: StudioDraft, capacity?:number|null) { const db = await database(); try {
    await new Promise<void>((resolve, reject) => {
        const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts'),req=store.get(draft.id);
        let failure:Error=new Error('Revision conflict. Reload the draft before saving.');
        req.onsuccess=()=>{
            const previous=req.result as StudioDraft|undefined;
            if(previous&&previous.revision!==draft.revision-1){tx.abort();return;}
            if(!previous&&!draft.id.startsWith('recovery-')&&capacity!==undefined&&capacity!==null){
                let used=0;const all=store.openCursor();all.onsuccess=()=>{
                    const cursor=all.result;
                    if(!cursor){store.put(draft);return;}
                    if(!String(cursor.key).startsWith('recovery-')&&cursor.value.owner_id===draft.owner_id)used++;
                    if(used>=capacity){failure=new StudioSlotLimitError();tx.abort();return;}
                    cursor.continue();
                };
            }else store.put(draft);
        };
        tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error('Could not save draft.'));tx.onabort=()=>reject(failure);
    });
    if(!draft.id.startsWith('recovery-'))window.dispatchEvent(new Event('quijada-studio-membership-changed'));
}
finally {
    db.close();
} }
const recoveryWrites = new Map<string, Promise<void>>();
export function saveStudioRecovery(id:string,ownerId:string,document:StudioDocument){
    const copy=structuredClone(document);
    // Keep artwork recoverable if the browser closes midway through renaming.
    if(copy.name.trim().length<2)copy.name='Untitled design';
    const next=(recoveryWrites.get(id)||Promise.resolve()).catch(()=>{}).then(async()=>{
        const previous=await localDraft(id);
        await saveLocalDraft({id,owner_id:ownerId,revision:(previous?.revision||0)+1,name:copy.name,status:'draft',document:copy,updated_at:new Date().toISOString()});
    });
    recoveryWrites.set(id,next.catch(()=>{}));
    return next;
}
export async function uploadStudioAsset(url: string|Blob, kind = "source") { if (typeof url==='string'&&url.startsWith("/api/studio/assets/"))
    return { url, id: url.split("/").pop()! }; const blob = typeof url==='string'?await studioImageBlob(url):url; const response = await fetch(`/api/studio/assets?kind=${kind}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }); const data = await response.json(); if (!response.ok)
    throw new Error(data.error); return data as {
    url: string;
    id: string;
}; }
export async function persistStudioDocument(doc:StudioDocument,onProgress?:(completed:number,total:number)=>void,copyRemoteSources=false){
    const copy=studioDocumentSchema.parse(structuredClone(doc));
    const inputs=[...new Set(copy.sources.flatMap(source=>[source.url,source.originalUrl]))];
    const cache=new Map<string,string>();let cursor=0,completed=0,failed=false;
    // Keep originals deduplicated, with a small bounded pool rather than serial uploads.
    await Promise.all(Array.from({length:Math.min(3,inputs.length)},async()=>{
        while(cursor<inputs.length&&!failed){
            const input=inputs[cursor++];
            try{cache.set(input,(await uploadStudioAsset(copyRemoteSources&&input.startsWith('/api/studio/assets/')?await studioImageBlob(input):input)).url);onProgress?.(++completed,inputs.length);}
            catch(error){failed=true;throw error;}
        }
    }));
    for(const source of copy.sources){source.url=cache.get(source.url)!;source.originalUrl=cache.get(source.originalUrl)!;}
    return copy;
}
