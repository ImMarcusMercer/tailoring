import type {StudioDocument} from './studio-document';
import {composeStudio} from './studio-compositor';
import {studioCanvasBlob} from './studio-render-scheduling';

class BackgroundUnavailable extends Error{}
let worker:Worker|undefined,disabled=false,sequence=0;
type Pending={resolve:(blob:Blob)=>void;reject:(error:Error)=>void;onProgress?:(percent:number)=>void;timer:ReturnType<typeof setTimeout>};
const pending=new Map<number,Pending>();
function disableWorker(){
  disabled=true;worker?.terminate();worker=undefined;
  for(const request of pending.values()){clearTimeout(request.timer);request.reject(new BackgroundUnavailable());}
  pending.clear();
}
function getWorker(){
  if(disabled||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')throw new BackgroundUnavailable();
  if(!worker){
    try{worker=new Worker(new URL('./studio-save.worker.ts',import.meta.url),{type:'module'});}catch{disabled=true;throw new BackgroundUnavailable();}
    worker.onerror=disableWorker;
    worker.onmessage=event=>{
      const message=event.data,request=pending.get(message.id);if(!request)return;
      if(message.type==='progress'){request.onProgress?.(message.percent);return;}
      clearTimeout(request.timer);pending.delete(message.id);
      if(message.type==='unsupported'){disabled=true;worker?.terminate();worker=undefined;request.reject(new BackgroundUnavailable());}
      else if(message.type==='error')request.reject(new Error(message.message));
      else request.resolve(message.blob);
    };
  }
  return worker;
}

/** Save/publish share the exact same renderer as preview, running off the UI thread. */
export async function renderStudioBlob(doc:StudioDocument,resolution=2048,type='image/png',quality?:number,onProgress?:(percent:number)=>void){
  const start=performance.now();
  let engine='worker',blob:Blob;
  try{
    const active=getWorker(),id=++sequence;
    blob=await new Promise<Blob>((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Artwork rendering took too long. Your edits are kept; retry saving.'));},120000);
      pending.set(id,{resolve,reject,onProgress,timer});
      try{active.postMessage({id,doc,resolution,type,quality});}catch{clearTimeout(timer);pending.delete(id);reject(new BackgroundUnavailable());}
    });
  }catch(error){
    if(!(error instanceof BackgroundUnavailable))throw error;
    engine='cooperative-main';
    const result=await composeStudio(doc,resolution,undefined,onProgress);
    try{blob=await studioCanvasBlob(result.canvas,type,quality);}finally{result.canvas.width=result.canvas.height=0;}
  }
  window.dispatchEvent(new CustomEvent('salapang-save-render',{detail:{engine,milliseconds:performance.now()-start,resolution}}));
  return blob;
}
