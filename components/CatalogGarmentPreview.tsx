"use client";
/* Captures are browser-generated PNGs, not remotely optimized images. */
/* eslint-disable @next/next/no-img-element */
import {useCallback,useEffect,useRef,useState} from 'react';
import Garment3D from './Garment3D';
import type {ShopDesign} from '@/lib/shop';
import {imageUrl} from '@/lib/assets';

const captures=new Map<string,string>();
let queue=Promise.resolve();

/** Render visible cards one at a time, then release their WebGL contexts.
 * Both views use the real garment UVs; raw production atlases are never cards.
 */
export default function CatalogGarmentPreview({design,mode}:{design:ShopDesign;mode:'2d'|'3d'}){
  const size=design.available_sizes.includes('M')?'M':design.available_sizes[0]||'M';
  const key=JSON.stringify([mode,design.catalog_pose,size,design.category,design.front_asset_path,design.back_asset_path,design.model_asset_path,design.studio_snapshot]);
  const [result,setResult]=useState<{key:string;url:string}>(()=>({key,url:captures.get(key)||""}));
  const capture=result.key===key?result.url:undefined;
  const setCapture=useCallback((url:string)=>setResult({key,url}),[key]);
  const [active,setActive]=useState(false),[failed,setFailed]=useState(false);
  const root=useRef<HTMLDivElement>(null),release=useRef<()=>void>(()=>{});
  useEffect(()=>{
    let cancelled=false,queued=false,timer:ReturnType<typeof setTimeout>|undefined;
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting)||queued)return;
      const cached=captures.get(key);
      if(cached){setCapture(cached);return;}
      queued=true;
      queue=queue.catch(()=>{}).then(()=>new Promise<void>(resolve=>{
        if(cancelled){resolve();return;}
        const cached=captures.get(key);
        if(cached){setCapture(cached);resolve();return;}
        release.current=()=>{clearTimeout(timer);resolve();};setActive(true);
        timer=setTimeout(()=>{if(!cancelled){setFailed(true);setActive(false);}resolve();},30000);
      }));
    },{rootMargin:'100px'});
    if(root.current)observer.observe(root.current);
    return()=>{cancelled=true;observer.disconnect();clearTimeout(timer);release.current();};
  },[key,setCapture]);
  const snapshot=useCallback((url:string)=>{
    captures.set(key,url);
    if(captures.size>80)captures.delete(captures.keys().next().value!);
    setCapture(url);setActive(false);release.current();
  },[key,setCapture]);
  return <div ref={root} className="catalog-garment" data-preview-mode={mode} aria-busy={!capture&&!failed}>
    {capture ? <img src={capture} alt={`${design.name} finished ${mode==='2d'?'2D cutout':'3D model'}`} width={480} height={280}/> : active ?
      <div className="catalog-render-stage" aria-hidden="true" inert><Garment3D pose={design.catalog_pose} dressStyle={design.studio_snapshot?.dressStyle} size={size} category={design.category} frontImage={imageUrl(design.front_asset_path)} backImage={imageUrl(design.back_asset_path)} modelPath={design.model_asset_path} atlasImage={design.studio_snapshot?imageUrl(design.studio_snapshot.atlasUrl):undefined} atlasVariants={design.studio_snapshot?.variantAtlases} previewMode={mode} thumbnail onSnapshot={snapshot}/></div> :
      <span className="muted">{failed?'Preview unavailable. Open details to retry.':'Preparing garment preview…'}</span>}
  </div>;
}
