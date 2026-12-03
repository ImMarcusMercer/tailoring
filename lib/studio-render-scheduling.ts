/** Give input and pending status updates a turn before more canvas work. */
export async function yieldStudioWork(){await new Promise<void>(resolve=>setTimeout(resolve,0));}
export function studioRenderCheckpoint(signal?:AbortSignal){
  let last=performance.now();
  return async()=>{
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
    if(performance.now()-last<8)return;
    await yieldStudioWork();last=performance.now();
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  };
}
export function studioCanvasBlob(canvas:HTMLCanvasElement,type='image/png',quality?:number){
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not encode the artwork. Please try saving again.')),type,quality));
}
export function studioBlobDataUrl(blob:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result as string);
    reader.onerror=()=>reject(new Error('Could not prepare the artwork for saving.'));
    reader.readAsDataURL(blob);
  });
}
