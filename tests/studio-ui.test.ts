import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioDocument, studioDocumentSchema, type StudioLayer } from '../lib/studio-document';
import { baseArtworkIds, changeBaseMethod, defaultLogoPlacement, fitLayerInside, friendlyArtworkName } from '../lib/studio-ui';
import { layerCrossesSeam, panelCentimeters } from '../lib/studio-compositor';

test('new logo defaults retain ratio, stay chest-sized and fit the real supported parts', () => {
    for (const category of ['Jersey','Pants','Dress Shirt'] as const) for (const sex of ['male','female'] as const) for (const size of ['XS','XXL'] as const) {
        const doc={...createStudioDocument(category),sex,size}; const result=defaultLogoPlacement(doc,'front',.75),[pw,ph]=panelCentimeters(doc,'front');
        assert.ok(result.widthCm<=8); assert.equal(result.heightCm/result.widthCm,.75); assert.ok(result.widthCm<pw && result.heightCm<ph);
        assert.equal(result.x,.72);assert.equal(result.y,category==='Pants'?.55:.28);
    }
});
test('explicit base replacement keeps overlays, source originals and old package compatibility',()=>{
    const doc=createStudioDocument();doc.mode='B';
    const make=(purpose?:'base'|'overlay'):StudioLayer=>({id:crypto.randomUUID(),name:'Artwork',type:'shape',purpose,text:'',color:'#ffffff',panel:'front',x:.5,y:.5,widthCm:8,heightCm:5,rotation:0,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'});
    const base=make('base'),overlay=make('overlay');doc.layers=[base,overlay];
    assert.deepEqual(baseArtworkIds(doc),[base.id]); const replaced=changeBaseMethod(doc,'C',true);assert.deepEqual(replaced.layers,[overlay]);assert.equal(replaced.sources,doc.sources);assert.equal(doc.layers.length,2);
    assert.equal(changeBaseMethod(doc,'A',false).layers,doc.layers);
    const old=make(); assert.ok(studioDocumentSchema.parse({...doc,layers:[old]}).layers[0].purpose===undefined);
});
test('fit-inside correction handles rotated oversized art without changing its proportions',()=>{
    const doc=createStudioDocument(),layer:StudioLayer={id:crypto.randomUUID(),name:'Oversized',type:'shape',text:'',color:'#ffffff',panel:'front',x:.99,y:.02,widthCm:92,heightCm:90,rotation:35,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'};
    assert.equal(layerCrossesSeam(doc,layer),true);const fit={...layer,...fitLayerInside(doc,layer)};assert.equal(layerCrossesSeam(doc,fit),false);assert.ok(Math.abs(fit.widthCm/fit.heightCm-92/90)<1e-8);
    assert.equal(friendlyArtworkName('5eabf292-7ae5-409c-8e0e-071fe18149d4.png'),'Uploaded artwork');assert.equal(friendlyArtworkName('My team.png'),'My team.png');
});
