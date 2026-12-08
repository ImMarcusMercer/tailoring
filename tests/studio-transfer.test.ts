import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudioDocument,initialCrop} from '../lib/studio-document';
import {parseStudioModelGlb,parseStudioTransferJson,studioTransferFormat,validateStudioTransfer,studioExportName} from '../lib/studio-transfer';
function glb(value:object){
 const json=new TextEncoder().encode(JSON.stringify(value)),length=Math.ceil(json.length/4)*4,buffer=new ArrayBuffer(20+length),view=new DataView(buffer);
 view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,buffer.byteLength,true);view.setUint32(12,length,true);view.setUint32(16,0x4e4f534a,true);new Uint8Array(buffer,20).fill(32);new Uint8Array(buffer,20,json.length).set(json);return buffer;
}
function fixture(){
 const doc=createStudioDocument();doc.requestId=crypto.randomUUID();const id=crypto.randomUUID();
 doc.sources=[{id,name:'Logo',url:'data:image/png;base64,AQID',originalUrl:'data:image/png;base64,AQID',width:1,height:1,provenance:'generated',prompt:'Private request details',crop:{...initialCrop,shape:'circle'}}];
 doc.layers=[{id:crypto.randomUUID(),name:'Logo',sourceId:id,type:'image',text:'',color:'#ffffff',panel:'front',x:.4,y:.3,widthCm:12,heightCm:8,rotation:12,opacity:.8,visible:true,locked:false,fit:'contain',font:'Noto Sans'}];return doc;
}
test('portable packages preserve editable artwork/crops and remove private workflow context',()=>{
 const doc=fixture(),shared=parseStudioTransferJson(JSON.stringify(doc));
 assert.equal(shared.documents[0].requestId,undefined);assert.equal(shared.documents[0].sources[0].prompt,undefined);
 assert.deepEqual(shared.documents[0].layers,doc.layers);assert.deepEqual(shared.documents[0].sources[0].crop,doc.sources[0].crop);
 assert.ok(doc.requestId);assert.equal(doc.sources[0].prompt,'Private request details');
});
test('a GLB restores both garments and does not restore account roles, approvals or assignments',()=>{
 const doc=fixture(),lower=createStudioDocument('Shorts');
 const shared=parseStudioModelGlb(glb({asset:{version:'2.0'},scene:0,scenes:[{extras:{salapangStudio:{format:studioTransferFormat,version:1,documents:[doc,lower],owner_id:'foreign-owner',status:'approved',assigned_designer_id:'foreign-designer'}}}]}));
 assert.equal(shared.documents.length,2);assert.equal(shared.documents[1].category,'Shorts');assert.equal('owner_id' in shared,false);assert.equal('status' in shared,false);
});
test('malformed, foreign and external-resource models are rejected',()=>{
 const data=glb({scenes:[{}]});assert.throws(()=>parseStudioModelGlb(data),/no editable Studio/);
 assert.throws(()=>parseStudioModelGlb(data.slice(0,19)),/incomplete/);
 const invalid=data.slice(0);new DataView(invalid).setUint32(8,9999999,true);assert.throws(()=>parseStudioModelGlb(invalid),/Invalid/);
 const payload={format:studioTransferFormat,version:1,documents:[fixture()]};
 for(const resources of [{buffers:[{uri:'https://evil.example/model.bin'}]},{images:[{uri:'https://evil.example/private.png'}]}])assert.throws(()=>parseStudioModelGlb(glb({scenes:[{extras:{salapangStudio:payload}}],...resources})),/self-contained/);
 assert.throws(()=>parseStudioTransferJson('{broken'),/not a valid/);
 assert.throws(()=>validateStudioTransfer({...payload,version:2}));
});
test('shared source links and incompatible outfits cannot cross workspace boundaries',()=>{
 const doc=fixture();doc.sources[0].url='/api/studio/assets/'+crypto.randomUUID();
 assert.throws(()=>parseStudioTransferJson(JSON.stringify(doc)),/embed their artwork/);
 const main=createStudioDocument('Pants'),lower=createStudioDocument('Shorts');
 assert.throws(()=>validateStudioTransfer({format:studioTransferFormat,version:1,documents:[main,lower]}),/compatible upper/);
 const upper=createStudioDocument();lower.sex='female';assert.throws(()=>validateStudioTransfer({format:studioTransferFormat,version:1,documents:[upper,lower]}),/same fit/);
 assert.equal(studioExportName('../../Unsafe design <file>'),'Unsafe-design-file');
});
