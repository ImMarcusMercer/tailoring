import {Scene,Mesh,MeshStandardMaterial,CanvasTexture,SRGBColorSpace,WebGLRenderer,OrthographicCamera,Box3,Vector3,HemisphereLight,DirectionalLight,Color,ACESFilmicToneMapping,type BufferGeometry,type Material,type Texture} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {garmentTemplatePath} from './garment-assets';
import {fitPreviewOutfit} from './preview-outfit';
import {renderStudioBlob} from './studio-save-render';
import {studioCanvasBlob,yieldStudioWork} from './studio-render-scheduling';
import {loadStudioImage} from './studio-images';
import {garmentLabel} from './dress-styles';
import {portableStudioTransfer} from './studio-transfer-browser';
import {studioTransferLimit,type StudioTransfer} from './studio-transfer';
import type {StudioDocument} from './studio-document';

export async function buildStudioModel(documents:StudioDocument[],progress?:(message:string)=>void){
 const scene=new Scene(),geometries=new Set<BufferGeometry>(),materials=new Set<Material>(),textures=new Set<Texture>(),canvases:HTMLCanvasElement[]=[];
 const dispose=()=>{scene.clear();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());canvases.forEach(c=>{c.width=c.height=0;});};
 try{
  for(const [index,doc] of documents.entries()){
   progress?.(`Preparing ${index+1} of ${documents.length} garments...`);
   const path=garmentTemplatePath(doc.category,doc.size,doc.sex,doc.dressStyle);if(!path)throw new Error('This garment fit cannot be exported.');
   const model=(await new GLTFLoader().loadAsync(path)).scene;model.name=doc.name;
   scene.add(model);model.traverse(o=>{if(o instanceof Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
   const blob=await renderStudioBlob(doc,2048,'image/png',undefined,p=>progress?.(`Rendering garment ${index+1} artwork ${p}%...`)),url=URL.createObjectURL(blob);
   let image:HTMLImageElement;try{image=await loadStudioImage(url);}finally{URL.revokeObjectURL(url);}
   const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;canvas.getContext('2d')!.drawImage(image,0,0);canvases.push(canvas);
   const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace;texture.flipY=false;textures.add(texture);
   model.traverse(o=>{if(!(o instanceof Mesh))return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(m instanceof MeshStandardMaterial&&/^Fabric_/.test(m.name)){m.map=texture;m.color.set('#ffffff');m.roughness=.88;m.metalness=0;m.needsUpdate=true;}
   }});
   await yieldStudioWork();
  }
  if(scene.children.length===2)fitPreviewOutfit(scene.children[0],scene.children[1]).forEach(g=>geometries.add(g));
  return {scene,dispose};
 }catch(error){dispose();throw error;}
}
export async function exportStudioModel(documents:StudioDocument[],progress?:(message:string)=>void){
 const transfer=await portableStudioTransfer(documents,progress),built=await buildStudioModel(transfer.documents,progress);
 try{
  built.scene.userData.salapangStudio=transfer;progress?.('Packaging the textured model and editable artwork...');await yieldStudioWork();
  const data=await new GLTFExporter().parseAsync(built.scene,{binary:true,onlyVisible:true,maxTextureSize:2048});
  if(!(data instanceof ArrayBuffer))throw new Error('Model encoding failed.');
  if(data.byteLength>studioTransferLimit)throw new Error('The shared model exceeds 64 MB. Reduce artwork source sizes first.');
  return new Blob([data],{type:'model/gltf-binary'});
 }finally{built.dispose();}
}
function wrap(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,lineHeight:number,maxLines:number){
 const words:string[]=[];for(const word of text.split(/\s+/)){
  let part='';for(const character of word){if(part&&ctx.measureText(part+character).width>width){words.push(part);part='';}part+=character;}if(part)words.push(part);
 }
 let line='',count=0;for(const word of words){
  if(ctx.measureText(`${line} ${word}`).width>width&&line){ctx.fillText(line,x,y+count*lineHeight);line='';if(++count>=maxLines)return;}
  line+=(line?' ':'')+word;
 }if(line&&count<maxLines)ctx.fillText(line,x,y+count*lineHeight);
}
export async function exportStudioReference(documents:StudioDocument[],notes:string,progress?:(message:string)=>void){
 await document.fonts.ready;
 const built=await buildStudioModel(documents,progress);let renderer:WebGLRenderer|undefined;
 const sheet=document.createElement('canvas');sheet.width=3000;sheet.height=2100;
 try{
  const ctx=sheet.getContext('2d')!;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,sheet.width,sheet.height);
  ctx.fillStyle='#172c3a';ctx.font='bold 62px "Noto Sans", Arial';ctx.fillText('DESIGN REFERENCE',60,90);
  ctx.font='42px "Noto Sans", Arial';const titleSize=Math.min(42,Math.floor(42*2850/Math.max(1,ctx.measureText(documents[0].name).width)));ctx.font=`${titleSize}px "Noto Sans", Arial`;ctx.fillText(documents[0].name,60,160);
  ctx.fillStyle='#52636b';ctx.font='30px "Noto Sans", Arial';
  ctx.fillText(documents.map(d=>`${garmentLabel(d.category,d.dressStyle)} / ${d.sex} / ${d.size}`).join('  +  '),60,220);
  try{renderer=new WebGLRenderer({alpha:false,antialias:true,preserveDrawingBuffer:true});}catch{throw new Error('Reference image export needs a browser with 3D support. Try another browser or export the Studio model.');}
  renderer.setPixelRatio(1);renderer.setSize(920,1280);renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  built.scene.background=new Color('#edf2f4');built.scene.add(new HemisphereLight('#ffffff','#6e7983',2.6));
  const key=new DirectionalLight('#ffffff',3);key.position.set(3,5,4);built.scene.add(key);const fill=new DirectionalLight('#ffffff',1.5);fill.position.set(-3,2,-4);built.scene.add(fill);
  const bounds=new Box3().setFromObject(built.scene),center=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3()),height=Math.max(size.y,Math.max(size.x,size.z)/(920/1280))*1.18;
  const camera=new OrthographicCamera(-height*920/1280/2,height*920/1280/2,height/2,-height/2,.01,100),distance=size.length()+2;
  for(const [i,name] of ['FRONT','BACK','SIDE'].entries()){
   progress?.(`Rendering ${name.toLowerCase()} reference...`);
   camera.position.copy(center).addScaledVector(i===2?new Vector3(1,0,0):new Vector3(0,0,i===1?-1:1),distance);camera.lookAt(center);camera.updateProjectionMatrix();renderer.render(built.scene,camera);
   ctx.drawImage(renderer.domElement,60+i*980,270);ctx.fillStyle='#172c3a';ctx.font='bold 34px "Noto Sans", Arial';ctx.fillText(name,60+i*980,1620);await yieldStudioWork();
  }
  ctx.font='28px "Noto Sans", Arial';
  documents.forEach((d,i)=>{ctx.fillStyle=d.baseColor;ctx.fillRect(60,1680+i*60,36,36);ctx.strokeStyle='#52636b';ctx.strokeRect(60,1680+i*60,36,36);ctx.fillStyle='#172c3a';wrap(ctx,`${d.name} | Base ${d.baseColor.toUpperCase()} | ${d.layers.filter(l=>l.visible).length} visible artwork layers`,115,1710+i*60,2800,36,1);});
  ctx.fillStyle='#52636b';ctx.font='26px "Noto Sans", Arial';wrap(ctx,notes?`Printing department notes: ${notes}`:'Review placement, wording, colors and garment selection against the approved shop specification.',60,1835,2850,32,5);
  ctx.fillStyle='#172c3a';ctx.font='bold 30px "Noto Sans", Arial';ctx.fillText('REFERENCE ONLY - NOT PRINT-READY ARTWORK',60,2020);
  ctx.font='24px "Noto Sans", Arial';ctx.fillText(`Salapang Tailors | ${new Date().toLocaleString('en-PH',{timeZone:'Asia/Manila'})}`,60,2070);
  progress?.('Encoding reference image...');return await studioCanvasBlob(sheet);
 }finally{renderer?.dispose();renderer?.forceContextLoss();built.dispose();sheet.width=sheet.height=0;}
}
// Kept explicit for consumers documenting the embedded payload format.
export type {StudioTransfer};
