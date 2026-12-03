"use client";

import {useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

type Step={title:string;body:string;target?:string;view:'3d'|'2d'};
type Rect={left:number;top:number;width:number;height:number};
type Layout={left:number;top:number;target?:Rect;step:Step};
export default function StudioTutorial({root,outfit,lowerSelected,editingLower,onView,onClose}:{root:RefObject<HTMLDivElement|null>;outfit:boolean;lowerSelected:boolean;editingLower:boolean;onView:(view:'3d'|'2d')=>void;onClose:()=>void}){
  const steps=useMemo<Step[]>(()=>[
    {title:'Welcome to Design Studio',body:'Make your clothing your own, one step at a time. This quick tour shows the real controls. Your artwork and saved designs stay as they are.',view:'3d'},
    {title:'Choose your clothing',body:editingLower?'This lower matches the upper’s fit and size. Use Edit upper when you want to change the shared fit.':'Choose your garment, fit and size here. Start with a plain color or bring your own artwork. You can change the starting method from the Design tool.',target:'.su-garment-settings',view:'3d'},
    {title:'Explore the 3D preview',body:'Drag empty space to rotate. Scroll or pinch to zoom, and use Front, Back or Side to inspect the design. The preview updates as you edit.',target:'.garment-stage',view:'3d'},
    {title:'Add your artwork',body:'Design changes colors and patterns. AI Design creates flat artwork you can preview before applying. Logos adds images, Text adds lettering, and Graphics has ready-made shapes. Select artwork to open Edit. Backspace or Delete removes selected, unlocked artwork when you are not typing.',target:'.su-tool-rail',view:'3d'},
    ...(outfit?[{title:'Customize an outfit',body:'Choose Shorts or Pants under Lower, then use Edit upper or Edit lower above the workspace. Each garment keeps its own artwork, undo history and saved draft.',target:lowerSelected?'.su-outfit-bar':'[aria-label="Preview lower garment"]',view:'3d' as const}]:[]),
    {title:'Use the 2D layout',body:'The solid outline shows where this clothing part ends. Side handles change artwork width, top and bottom handles change height, and corners keep proportions. The round handle rotates; arrow keys make small adjustments.',target:'[aria-label="2D clothing part"]',view:'2d'},
    {title:'Save and review',body:'Save draft saves the garment you are editing. Save each garment separately. Review lets you check coverage and send it to the shop; submitting a design does not place an order.',target:'.su-header .su-save',view:'3d'},
    {title:'Replay this guide',body:'Open this guide anytime with the circular ? button. More also contains tips, saved designs and advanced exports. You are ready to start customizing.',target:'.su-help-button',view:'3d'},
  ],[outfit,lowerSelected,editingLower]);
  const [index,setIndex]=useState(0),[layout,setLayout]=useState<Layout>();
  const card=useRef<HTMLDivElement>(null),close=useRef(onClose),titleId=useId(),bodyId=useId();
  const currentIndex=Math.min(index,steps.length-1),step=steps[currentIndex];
  useEffect(()=>{close.current=onClose;},[onClose]);
  useEffect(()=>{
    const element=root.current,previous=document.activeElement as HTMLElement|null,wasInert=element?.inert;
    element?.setAttribute('inert','');
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close.current();return;}
      if(event.key!=='Tab')return;
      const buttons=Array.from(card.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')||[]),first=buttons[0],last=buttons.at(-1);
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===card.current)){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    document.addEventListener('keydown',keyboard,true);
    return()=>{
      document.removeEventListener('keydown',keyboard,true);if(element){if(wasInert)element.setAttribute('inert','');else element.removeAttribute('inert');}
      requestAnimationFrame(()=>{if(previous?.isConnected&&previous!==document.body)previous.focus({preventScroll:true});else element?.querySelector<HTMLElement>('.su-help-button')?.focus({preventScroll:true});});
    };
  },[root]);
  useLayoutEffect(()=>{
    onView(step.view);
    let frame=0,focusFrame=0,cancelled=false;
    const measure=()=>{
      if(cancelled||!card.current)return;
      const target=step.target?root.current?.querySelector<HTMLElement>(step.target):undefined;
      const box=target?.getBoundingClientRect(),valid=box&&box.width>0&&box.height>0;
      const targetRect=valid?{left:Math.max(8,box.left-5),top:Math.max(8,box.top-5),width:Math.min(box.width+10,innerWidth-16),height:Math.min(box.height+10,innerHeight-16)}:undefined;
      const {width,height}=card.current.getBoundingClientRect(),clampX=(x:number)=>Math.max(12,Math.min(innerWidth-width-12,x)),clampY=(y:number)=>Math.max(12,Math.min(innerHeight-height-12,y));
      let left=clampX((innerWidth-width)/2),top=clampY((innerHeight-height)/2);
      if(targetRect){
        const r=targetRect,candidates=[[r.left+r.width+14,r.top],[r.left-width-14,r.top],[r.left,r.top+r.height+14],[r.left,r.top-height-14],[innerWidth-width-12,12],[innerWidth-width-12,innerHeight-height-12]];
        const overlap=(x:number,y:number)=>Math.max(0,Math.min(x+width,r.left+r.width)-Math.max(x,r.left))*Math.max(0,Math.min(y+height,r.top+r.height)-Math.max(y,r.top));
        const ordered=candidates.map(([x,y])=>({left:clampX(x),top:clampY(y)})).sort((a,b)=>overlap(a.left,a.top)-overlap(b.left,b.top));
        ({left,top}=ordered[0]);
      }
      setLayout({left,top,target:targetRect,step});
    };
    frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{measure();focusFrame=requestAnimationFrame(()=>card.current?.focus({preventScroll:true}));});});
    const reposition=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
    const observer=new ResizeObserver(reposition);if(root.current)observer.observe(root.current);if(card.current)observer.observe(card.current);
    window.addEventListener('resize',reposition);window.addEventListener('scroll',reposition,true);
    return()=>{cancelled=true;cancelAnimationFrame(frame);cancelAnimationFrame(focusFrame);observer.disconnect();window.removeEventListener('resize',reposition);window.removeEventListener('scroll',reposition,true);};
  },[step,root,onView]);
  return createPortal(<div className="su-tour" data-step={currentIndex+1}>
    {layout?.step===step&&layout.target?<div className="su-tour-spotlight" aria-hidden="true" style={layout.target}/>:<div className="su-tour-dim" aria-hidden="true"/>}
    <div className="su-tour-blocker" aria-hidden="true"/>
    <div className="su-tour-card" ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} style={{left:layout?.left??12,top:layout?.top??12,visibility:layout?.step===step?'visible':'hidden'}}>
      <div className="su-tour-top"><span aria-live="polite">Step {currentIndex+1} of {steps.length}</span><button type="button" className="su-tour-close" aria-label="Close tutorial" onClick={onClose}><X size={19}/></button></div>
      <h2 id={titleId}>{step.title}</h2><p id={bodyId}>{step.body}</p>
      <nav aria-label="Tutorial navigation"><button type="button" disabled={currentIndex===0} onClick={()=>setIndex(currentIndex-1)}>Back</button><button type="button" onClick={onClose}>Skip tutorial</button><button type="button" className="su-tour-next" onClick={()=>currentIndex===steps.length-1?onClose():setIndex(currentIndex+1)}>{currentIndex===steps.length-1?'Finish tutorial':'Next'}</button></nav>
    </div>
  </div>,document.body);
}
