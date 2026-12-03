import {composeStudioRaster} from './studio-compositor';
import {studioImageBlob} from './studio-images';
import type {StudioDocument} from './studio-document';

let fontReady:Promise<void>|undefined;
async function ensureFont(){
  if(!fontReady)fontReady=(async()=>{
    const font=await new FontFace('Noto Sans','url(/fonts/NotoSans.ttf)',{weight:'100 900'}).load();
    (globalThis as unknown as {fonts:FontFaceSet}).fonts.add(font);
  })();
  await fontReady;
}
self.onmessage=async(event:MessageEvent<{id:number;doc:StudioDocument;resolution:number;type:string;quality?:number}>)=>{
  const {id,doc,resolution,type,quality}=event.data;
  const needsFont=doc.layers.some(layer=>layer.visible&&layer.type==='text'&&layer.font==='Noto Sans');
  if(typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined'||typeof DOMMatrix==='undefined'||typeof Path2D==='undefined'||(needsFont&&(!('fonts' in globalThis)||typeof FontFace==='undefined'))){
    self.postMessage({id,type:'unsupported'});return;
  }
  const images:ImageBitmap[]=[];let canvas:OffscreenCanvas|undefined;
  try{
    const result=await composeStudioRaster(doc,resolution,{
      createCanvas:(width,height)=>new OffscreenCanvas(width,height),
      loadImage:async url=>{const image=await createImageBitmap(await studioImageBlob(url));images.push(image);return image;},
      ensureFont,
    },undefined,percent=>self.postMessage({id,type:'progress',percent}));
    canvas=result.canvas;
    const blob=await canvas.convertToBlob({type,quality});
    self.postMessage({id,type:'result',blob,milliseconds:result.milliseconds});
  }catch(error){self.postMessage({id,type:'error',message:error instanceof Error?error.message:'Could not render artwork.'});}
  finally{images.forEach(image=>image.close());if(canvas)canvas.width=canvas.height=0;}
};
