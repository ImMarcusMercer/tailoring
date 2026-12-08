import {cleanSharedDocument,parseStudioModelGlb,parseStudioTransferJson,studioTransferFormat,studioTransferLimit,validateStudioTransfer,type StudioTransfer} from './studio-transfer';
import type {StudioDocument} from './studio-document';
import {readStudioFile,studioImageBlob} from './studio-images';
import {studioBlobDataUrl,yieldStudioWork} from './studio-render-scheduling';
import {localDraft,saveLocalDraft} from './studio-store';

export async function portableStudioTransfer(documents:StudioDocument[],progress?:(message:string)=>void):Promise<StudioTransfer>{
 const copies=documents.map(cleanSharedDocument),cache=new Map<string,string>();let total=0;
 for(const doc of copies)for(const source of doc.sources)for(const key of ['url','originalUrl'] as const){
  const url=source[key];if(cache.has(url)){source[key]=cache.get(url)!;continue;}
  progress?.(`Embedding artwork ${cache.size+1}...`);
  if(!url.startsWith('data:')&&!/^\/api\/studio\/assets\/[a-f0-9-]{36}$/i.test(url))throw new Error('Artwork must be uploaded to Studio before it can be shared.');
  const blob=await studioImageBlob(url);if(blob.size>8388608)throw new Error('An artwork source exceeds 8 MB.');
  const embedded=url.startsWith('data:')?url:await studioBlobDataUrl(blob);total+=embedded.length;
  if(total>studioTransferLimit*.7)throw new Error('Embedded artwork is too large for a shared model. Reduce source sizes first.');
  cache.set(url,embedded);source[key]=embedded;await yieldStudioWork();
 }
 const result=validateStudioTransfer({format:studioTransferFormat,version:1,documents:copies});
 if(new Blob([JSON.stringify(result)]).size>studioTransferLimit)throw new Error('Studio model exceeds 64 MB.');
 return result;
}
export async function readStudioTransfer(file:File):Promise<StudioTransfer>{
 if(file.size>studioTransferLimit)throw new Error('Studio model exceeds 64 MB.');
 const bytes=await file.arrayBuffer(),glb=bytes.byteLength>=4&&new DataView(bytes).getUint32(0,true)===0x46546c67;
 const result=glb?parseStudioModelGlb(bytes):parseStudioTransferJson(new TextDecoder().decode(bytes));
 const validated=new Map<string,{width:number;height:number}>();
 for(const doc of result.documents)for(const source of doc.sources)for(const key of ['url','originalUrl'] as const){
  const url=source[key];let size=validated.get(url);
  if(!size){const blob=await studioImageBlob(url);const image=await readStudioFile(new File([blob],source.name,{type:blob.type}));size={width:image.width,height:image.height};validated.set(url,size);await yieldStudioWork();}
  if(key==='url'&&(size.width!==source.width||size.height!==source.height))throw new Error('Artwork dimensions do not match the shared design.');
  if(key==='originalUrl'&&((source.originalWidth!==undefined&&size.width!==source.originalWidth)||(source.originalHeight!==undefined&&size.height!==source.originalHeight)))throw new Error('Original artwork dimensions do not match the shared design.');
 }
 return result;
}
export async function archiveStudioRecoveries(userId:string){
 for(const suffix of ['','-outfit-shorts','-outfit-pants']){
  const previous=await localDraft(`recovery-${userId}${suffix}`);
  if(previous)await saveLocalDraft({...previous,id:`recovery-${userId}-archive-${crypto.randomUUID()}`,revision:1,updated_at:new Date().toISOString()});
 }
}
export async function stageStudioImport(userId:string,transfer:StudioTransfer){
 const id=crypto.randomUUID(),[main,lower]=transfer.documents;
 await saveLocalDraft({id:`recovery-${userId}-archive-${id}`,owner_id:userId,revision:1,name:main.name,status:'draft',document:main,importedOutfit:lower,updated_at:new Date().toISOString()});
 return id;
}
export function downloadStudioBlob(name:string,blob:Blob){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
