import {z} from 'zod';
import {studioDocumentSchema,type StudioDocument} from './studio-document';
export const studioTransferLimit=64*1024*1024;
export const studioTransferFormat='salapang-studio-model';
export const portableRaster=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const studioTransferSchema=z.object({format:z.literal(studioTransferFormat),version:z.literal(1),documents:z.array(studioDocumentSchema).min(1).max(2)}).superRefine((value,ctx)=>{
 if(value.documents.length===2){const [upper,lower]=value.documents;
  if(['Pants','Shorts','Dress'].includes(upper.category)||!['Pants','Shorts'].includes(lower.category)||upper.sex!==lower.sex||upper.size!==lower.size)ctx.addIssue({code:'custom',message:'The shared outfit must contain a compatible upper and lower garment in the same fit and size.'});
 }
 for(const doc of value.documents)for(const source of doc.sources)if(!portableRaster.test(source.url)||!portableRaster.test(source.originalUrl))ctx.addIssue({code:'custom',message:'Shared models must embed their artwork. Private links and external images cannot be imported.'});
});
export type StudioTransfer=z.infer<typeof studioTransferSchema>;
export function cleanSharedDocument(document:StudioDocument):StudioDocument{
 const copy=studioDocumentSchema.parse(document);delete copy.requestId;
 for(const source of copy.sources)delete source.prompt;
 return copy;
}
export function validateStudioTransfer(value:unknown):StudioTransfer{
 const parsed=studioTransferSchema.safeParse(value);
 if(!parsed.success)throw new Error(parsed.error.issues[0]?.message||'Invalid Studio model.');
 return {...parsed.data,documents:parsed.data.documents.map(cleanSharedDocument)};
}
export function parseStudioTransferJson(text:string):StudioTransfer{
 if(new TextEncoder().encode(text).length>studioTransferLimit)throw new Error('Studio model exceeds 64 MB.');
 let value:unknown;try{value=JSON.parse(text);}catch{throw new Error('This is not a valid Studio design file.');}
 if(value&&typeof value==='object'&&'format' in value)return validateStudioTransfer(value);
 return validateStudioTransfer({format:studioTransferFormat,version:1,documents:[value]});
}
/** Read our editor metadata without executing/loading any untrusted GLB resources. */
export function parseStudioModelGlb(buffer:ArrayBuffer):StudioTransfer{
 if(buffer.byteLength>studioTransferLimit)throw new Error('Studio model exceeds 64 MB.');
 if(buffer.byteLength<20)throw new Error('The GLB model is incomplete.');
 const view=new DataView(buffer);
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)throw new Error('Invalid or unsupported GLB model.');
 let offset=12,json:Record<string,unknown>|undefined;
 while(offset<buffer.byteLength){
  if(offset+8>buffer.byteLength)throw new Error('The GLB model is incomplete.');
  const length=view.getUint32(offset,true),type=view.getUint32(offset+4,true);offset+=8;
  if(length%4!==0||offset+length>buffer.byteLength)throw new Error('The GLB model is incomplete.');
  if(type===0x4e4f534a){if(json||offset!==20)throw new Error('Invalid GLB metadata.');try{json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,offset,length)).trim());}catch{throw new Error('Invalid GLB metadata.');}}
  offset+=length;
 }
 if(!json||typeof json!=='object'||!Array.isArray(json.scenes))throw new Error('No Studio design was found in this model.');
 for(const key of ['buffers','images'])if(Array.isArray(json[key])&&(json[key] as {uri?:unknown}[]).some(item=>item?.uri!==undefined))throw new Error('Only self-contained Studio GLB models are supported.');
 const scene=json.scenes[typeof json.scene==='number'?json.scene:0] as {extras?:{salapangStudio?:unknown}}|undefined;
 if(!scene?.extras?.salapangStudio)throw new Error('This GLB has no editable Studio design. Import a model exported from Salapang Studio.');
 return validateStudioTransfer(scene.extras.salapangStudio);
}
export function studioExportName(name:string){return (name.normalize('NFKC').replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-|-$/g,'').slice(0,80)||'salapang-design');}
