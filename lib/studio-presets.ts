import {layerSchema,type PanelName,type StudioDocument,type StudioLayer} from './studio-document';
import {panelCentimeters} from './studio-compositor';
import {defaultLogoPlacement} from './studio-ui';
import {studioShapes,studioPatterns,studioLayouts,type StudioShapeKind,type StudioPatternKind,type StudioLayoutKind} from './studio-artwork';

export function presetShapeLayer(doc:StudioDocument,panel:PanelName,shape:StudioShapeKind,color:string):StudioLayer{
  const defaults=defaultLogoPlacement(doc,panel,1/studioShapes[shape].ratio);
  return layerSchema.parse({id:crypto.randomUUID(),name:studioShapes[shape].name,purpose:'overlay',type:'shape',shape,color,panel,...defaults});
}
export function presetLayoutLayers(doc:StudioDocument,panels:PanelName[],layout:StudioLayoutKind,color:string,accent:string):StudioLayer[]{
  return panels.flatMap(panel=>{
    const [width,height]=panelCentimeters(doc,panel);
    return studioLayouts[layout].items.map((item,index)=>layerSchema.parse({id:crypto.randomUUID(),name:`${studioLayouts[layout].name} ${index+1}`,purpose:'overlay',type:'shape',shape:item.shape,color:item.accent?accent:color,panel,x:item.x,y:item.y,widthCm:Math.max(.1,Math.min(150,width*item.w)),heightCm:Math.max(.1,Math.min(200,height*item.h)),rotation:item.rotation||0}));
  });
}
export function patternTile(preset:StudioPatternKind,color:string){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const context=canvas.getContext('2d')!;context.scale(5.12,5.12);context.fillStyle=context.strokeStyle=color;
  const motif=studioPatterns[preset],path=new Path2D(motif.path);context.lineCap='round';context.lineJoin='round';
  if(motif.stroke){context.lineWidth=motif.stroke;context.stroke(path);}else context.fill(path);
  return canvas.toDataURL('image/png');
}
export function withPresetPattern(doc:StudioDocument,preset:StudioPatternKind,color:string):StudioDocument{
  const old=doc.pattern.preset?doc.sources.find(source=>source.id===doc.pattern.sourceId&&source.provenance==='generated'&&source.name.startsWith('Built-in ')):undefined;
  const reusable=old&&!old.crop&&!doc.layers.some(layer=>layer.sourceId===old.id)&&doc.atlasSourceId!==old.id;
  if(!reusable&&doc.sources.length>=24)throw new Error('This document supports at most 24 sources. Remove an unused upload before adding a pattern.');
  const url=patternTile(preset,color),source={id:reusable?old.id:crypto.randomUUID(),name:`Built-in ${studioPatterns[preset].name}`,url,originalUrl:url,width:512,height:512,provenance:'generated' as const};
  return {...doc,mode:'C',sources:reusable?doc.sources.map(item=>item.id===source.id?source:item):[...doc.sources,source],pattern:{...doc.pattern,sourceId:source.id,preset,color,repeatCm:doc.pattern.preset===preset?doc.pattern.repeatCm:studioPatterns[preset].repeatCm}};
}
