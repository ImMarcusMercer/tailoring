"use client";
/* AI artwork is decoded locally and remains private until explicitly applied. */
/* eslint-disable @next/next/no-img-element */
import {useState} from 'react';
import {readStudioFile,studioImageBlob} from '@/lib/studio-images';
import type {PanelName,StudioDocument} from '@/lib/studio-document';
import {partNames} from './StudioControls';

export type GeneratedArtwork={source:StudioDocument['sources'][number];kind:'fabric-pattern'|'panel-artwork';category:StudioDocument['category'];panel:PanelName};
export default function StudioAIGenerator({doc,panel,panels,disabled,allowed,onBusy,onApply}:{doc:StudioDocument;panel:PanelName;panels:PanelName[];disabled:boolean;allowed:boolean;onBusy:(busy:boolean)=>void;onApply:(art:GeneratedArtwork)=>void}){
  const [prompt,setPrompt]=useState(''),[palette,setPalette]=useState(''),[kind,setKind]=useState<GeneratedArtwork['kind']>('fabric-pattern'),[part,setPart]=useState<PanelName>(panel);
  const [result,setResult]=useState<GeneratedArtwork|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[repeat,setRepeat]=useState(false);
  const target=panels.includes(part)?part:'front';
  async function generate(){
    setBusy(true);onBusy(true);setError('');
    const category=doc.category,selected=target,output=kind;
    try{
      const response=await fetch('/api/custom-design/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:doc.name.trim().length>=2?doc.name:'Untitled design',category,description:prompt.trim(),colors:palette,outputMode:output,panel:selected})});
      const data=await response.json();if(!response.ok||!data.image)throw new Error(data.error||'Could not generate artwork. Try again.');
      const blob=await studioImageBlob(data.image),input=await readStudioFile(new File([blob],'ai-artwork.png',{type:blob.type}));
      setResult({category,panel:selected,kind:output,source:{id:crypto.randomUUID(),name:output==='fabric-pattern'?'AI fabric pattern':`AI ${partNames[selected]} artwork`,url:input.url,originalUrl:input.url,width:input.width,height:input.height,provenance:'generated',prompt:data.prompt||prompt}});
      setRepeat(false);
    }catch(error){setError(error instanceof Error?error.message:'Could not generate artwork.');}
    finally{setBusy(false);onBusy(false);}
  }
  return <div className="su-ai-generator">
    <p>Create flat artwork, then preview it before adding it to your clothing.</p>
    {!allowed&&<p className="su-note">AI generation is available to designers, staff, administrators and the shop owner.</p>}
    <label>Generate<select aria-label="AI artwork type" value={kind} disabled={disabled||busy} onChange={e=>setKind(e.target.value as GeneratedArtwork['kind'])}><option value="fabric-pattern">Repeating fabric pattern</option><option value="panel-artwork">Artwork for one part</option></select></label>
    {kind==='panel-artwork'&&<label>Clothing part<select aria-label="AI clothing part" value={target} disabled={disabled||busy} onChange={e=>setPart(e.target.value as PanelName)}>{panels.map(p=><option key={p} value={p}>{partNames[p]}</option>)}</select></label>}
    <label>Describe your artwork<textarea aria-label="AI artwork description" maxLength={1200} rows={4} value={prompt} disabled={disabled||busy} onChange={e=>setPrompt(e.target.value)} placeholder="Floral pattern with red and yellow accents"/></label>
    <label>Colors (optional)<input aria-label="AI artwork colors" maxLength={200} value={palette} disabled={disabled||busy} onChange={e=>setPalette(e.target.value)} placeholder="Use the colors in my description"/></label>
    <button className="su-primary" disabled={disabled||busy||!allowed||prompt.trim().length<5} onClick={()=>void generate()}>{busy?'Generating artwork…':result?'Generate another':'Generate artwork'}</button>
    {busy&&<p role="status">Creating your artwork. Your current design stays unchanged.</p>}
    {error&&<p role="alert" className="su-error">{error}</p>}
    {result&&<section aria-label="Generated artwork preview" className="su-ai-result"><h3>Preview your artwork</h3>{repeat?<div className="su-ai-repeat" role="img" aria-label="Two by two pattern repeat preview" style={{backgroundImage:`url("${result.source.url}")`}}/>:<img src={result.source.url} alt="Generated flat artwork" width={512} height={512}/>}
      {result.kind==='fabric-pattern'&&<label className="su-check"><input type="checkbox" checked={repeat} onChange={e=>setRepeat(e.target.checked)}/>Preview repeat</label>}
      <p className="su-note">Check for unwanted objects and visible joins. Regenerate if the result shows clothing instead of artwork.</p>
      <button className="su-primary" disabled={disabled||busy} onClick={()=>onApply(result)}>{result.kind==='fabric-pattern'?'Apply pattern to clothing':`Apply artwork to ${partNames[result.panel]}`}</button>
      <button disabled={busy} onClick={()=>setResult(null)}>Discard preview</button>
    </section>}
  </div>;
}
