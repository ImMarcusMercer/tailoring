"use client";
import {useEffect,useState} from 'react';
import {studioShapeIds,studioShapes,studioPatternIds,studioPatterns,studioLayoutIds,studioLayouts,type StudioShapeKind,type StudioPatternKind,type StudioLayoutKind} from '@/lib/studio-artwork';
import type {PanelName,StudioDocument} from '@/lib/studio-document';
import {partNames} from './StudioControls';

type Props={doc:StudioDocument;panel:PanelName;panels:PanelName[];disabled:boolean;onPanel:(panel:PanelName)=>void;onShape:(kind:StudioShapeKind,color:string)=>void;onPattern:(kind:StudioPatternKind,color:string)=>void;onLayout:(kind:StudioLayoutKind,color:string,accent:string,both:boolean)=>void};
export default function StudioPresetLibrary({doc,panel,panels,disabled,onPanel,onShape,onPattern,onLayout}:Props){
  const [tab,setTab]=useState<'shapes'|'patterns'|'designs'>('shapes'),[search,setSearch]=useState(''),[color,setColor]=useState(doc.pattern.color||'#1f6f5f'),[accent,setAccent]=useState('#e4b15e'),[both,setBoth]=useState(false);
  useEffect(()=>{if(tab!=='patterns'||!doc.pattern.sourceId||!doc.pattern.preset||!doc.pattern.color)return;const timer=setTimeout(()=>setColor(doc.pattern.color!),0);return()=>clearTimeout(timer);},[tab,doc.pattern.sourceId,doc.pattern.preset,doc.pattern.color]);
  const match=(name:string)=>name.toLowerCase().includes(search.trim().toLowerCase());
  const count=tab==='shapes'?studioShapeIds.filter(id=>match(studioShapes[id].name)).length:tab==='patterns'?studioPatternIds.filter(id=>match(studioPatterns[id].name)).length:studioLayoutIds.filter(id=>match(studioLayouts[id].name)).length;
  function chooseColor(next:string){setColor(next);if(tab==='patterns'&&doc.mode==='C'&&doc.pattern.preset&&doc.pattern.sourceId)onPattern(doc.pattern.preset,next);}
  return <div className="su-preset-library">
    <h3>Ready-made artwork</h3><p>Start with a shape, fabric pattern or editable design layout.</p>
    <div className="su-preset-tabs" role="group" aria-label="Artwork library categories">{(['shapes','patterns','designs'] as const).map(value=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>setTab(value)}>{value==='designs'?'Design layouts':value==='shapes'?'Shapes':'Patterns'}</button>)}</div>
    <label>Search artwork<input type="search" aria-label="Search premade artwork" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Try star, stripes, chevron..."/></label>
    <div className="su-preset-colors"><label>{tab==='patterns'?'Pattern color':'Primary color'}<input type="color" aria-label="Premade primary color" value={color} disabled={disabled} onChange={event=>chooseColor(event.target.value)}/></label>{tab==='designs'&&<label>Accent color<input type="color" aria-label="Premade accent color" value={accent} disabled={disabled} onChange={event=>setAccent(event.target.value)}/></label>}</div>
    {tab!=='patterns'&&<label>Add to clothing part<select aria-label="Premade clothing part" value={panel} disabled={disabled || (tab==='designs'&&both)} onChange={event=>onPanel(event.target.value as PanelName)}>{panels.map(part=><option key={part} value={part}>{partNames[part]}</option>)}</select></label>}
    {tab==='designs'&&<label className="su-check"><input type="checkbox" aria-label="Apply layout to front and back" checked={both} disabled={disabled} onChange={event=>setBoth(event.target.checked)}/>Add to front and back</label>}
    <div className="su-preset-grid">
      {tab==='shapes'&&studioShapeIds.filter(id=>match(studioShapes[id].name)).map(id=><button type="button" key={id} disabled={disabled} aria-label={`Add ${studioShapes[id].name.toLowerCase()} shape`} onClick={()=>onShape(id,color)}><svg viewBox="-.6 -.6 1.2 1.2" aria-hidden="true"><g transform={`scale(${Math.min(1,studioShapes[id].ratio)} ${Math.min(1,1/studioShapes[id].ratio)})`}><path d={studioShapes[id].path} fill={color}/></g></svg><span>{studioShapes[id].name}</span></button>)}
      {tab==='patterns'&&studioPatternIds.filter(id=>match(studioPatterns[id].name)).map(id=><button type="button" key={id} disabled={disabled} aria-label={`Apply ${studioPatterns[id].name.toLowerCase()} pattern`} aria-pressed={doc.mode==='C'&&doc.pattern.preset===id&&!!doc.pattern.sourceId} onClick={()=>onPattern(id,color)}><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill={doc.baseColor}/><path d={studioPatterns[id].path} fill={studioPatterns[id].stroke?'none':color} stroke={studioPatterns[id].stroke?color:'none'} strokeWidth={studioPatterns[id].stroke} strokeLinecap="round" strokeLinejoin="round"/></svg><span>{studioPatterns[id].name}</span></button>)}
      {tab==='designs'&&studioLayoutIds.filter(id=>match(studioLayouts[id].name)).map(id=><button type="button" key={id} disabled={disabled} aria-label={`Add ${studioLayouts[id].name.toLowerCase()} design`} onClick={()=>onLayout(id,color,accent,both)}><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill={doc.baseColor}/>{studioLayouts[id].items.map((item,index)=><g key={index} transform={`translate(${item.x*100} ${item.y*100}) rotate(${item.rotation||0}) scale(${item.w*100} ${item.h*100})`}><path d={studioShapes[item.shape].path} fill={item.accent?accent:color}/></g>)}</svg><span>{studioLayouts[id].name}</span></button>)}
    </div>
    {!count&&<p role="status">No matching artwork. Try another search.</p>}
    <p className="su-note">{tab==='patterns'?'Patterns use your fabric color behind the motif. Adjust repeat size and rotation in Design.':'Every item is an editable layer. Move, resize, recolor or remove it in Edit.'}</p>
  </div>;
}
