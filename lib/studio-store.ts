import { studioDocumentSchema, type StudioDocument } from "./studio-document";
import { studioImageBlob } from "./studio-images";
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
    updated_at: string;
};
async function database() { return new Promise<IDBDatabase>((resolve, reject) => { const req = indexedDB.open("salapang-studio-v1", 1); req.onupgradeneeded = () => { req.result.createObjectStore("drafts", { keyPath: "id" }); }; req.onsuccess = () => resolve(req.result); req.onerror = () => reject(new Error("Draft storage unavailable.")); }); }
export async function localDrafts() { const db = await database(); try {
    return await new Promise<StudioDraft[]>((resolve, reject) => { const req = db.transaction("drafts").objectStore("drafts").getAll(); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}
finally {
    db.close();
} }
export async function saveLocalDraft(draft: StudioDraft) { const db = await database(); try {
    await new Promise<void>((resolve, reject) => { const tx = db.transaction("drafts", "readwrite"), store = tx.objectStore("drafts"), req = store.get(draft.id); req.onsuccess = () => { const previous = req.result as StudioDraft | undefined; if (previous && previous.revision !== draft.revision - 1) {
        tx.abort();
        return;
    } store.put(draft); }; tx.oncomplete = () => resolve(); tx.onerror = () => reject(new Error("Could not save draft.")); tx.onabort = () => reject(new Error("Revision conflict. Reload the draft before saving.")); });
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
        const previous=(await localDrafts()).find(draft=>draft.id===id);
        await saveLocalDraft({id,owner_id:ownerId,revision:(previous?.revision||0)+1,name:copy.name,status:'draft',document:copy,updated_at:new Date().toISOString()});
    });
    recoveryWrites.set(id,next.catch(()=>{}));
    return next;
}
export async function uploadStudioAsset(url: string, kind = "source") { if (url.startsWith("/api/studio/assets/"))
    return { url, id: url.split("/").pop()! }; const blob = await studioImageBlob(url); const response = await fetch(`/api/studio/assets?kind=${kind}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }); const data = await response.json(); if (!response.ok)
    throw new Error(data.error); return data as {
    url: string;
    id: string;
}; }
export async function persistStudioDocument(doc: StudioDocument) { const copy = studioDocumentSchema.parse(structuredClone(doc)); const cache = new Map<string, string>(); for (const source of copy.sources) {
    for (const key of ["url", "originalUrl"] as const) {
        const input = source[key];
        if (!cache.has(input))
            cache.set(input, (await uploadStudioAsset(input)).url);
        source[key] = cache.get(input)!;
    }
} return copy; }
