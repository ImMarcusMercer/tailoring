/** Project-authored vector artwork. These paths never contain uploaded SVG. */
export const studioShapeIds=['rectangle','circle','triangle','diamond','star','heart','hexagon','shield','lightning','chevron','arrow','line'] as const;
export type StudioShapeKind=typeof studioShapeIds[number];
export const studioShapes:Record<StudioShapeKind,{name:string;path:string;ratio:number}>={
  rectangle:{name:'Rectangle',path:'M-.5-.5H.5V.5H-.5Z',ratio:1.5},
  circle:{name:'Circle',path:'M.5 0A.5 .5 0 1 1-.5 0A.5 .5 0 1 1 .5 0Z',ratio:1},
  triangle:{name:'Triangle',path:'M0-.5L.5 .5H-.5Z',ratio:1},
  diamond:{name:'Diamond',path:'M0-.5L.5 0L0 .5L-.5 0Z',ratio:1},
  star:{name:'Star',path:'M0-.5L.118-.162L.476-.155L.19 .062L.294 .405L0 .2L-.294 .405L-.19 .062L-.476-.155L-.118-.162Z',ratio:1},
  heart:{name:'Heart',path:'M0 .48C-.1 .35-.5 .08-.5-.18C-.5-.52-.12-.58 0-.28C.12-.58 .5-.52 .5-.18C.5 .08 .1 .35 0 .48Z',ratio:1},
  hexagon:{name:'Hexagon',path:'M-.25-.5H.25L.5 0L.25 .5H-.25L-.5 0Z',ratio:1},
  shield:{name:'Shield',path:'M-.5-.5H.5V-.08C.5 .22 .24 .42 0 .5C-.24 .42-.5 .22-.5-.08Z',ratio:1},
  lightning:{name:'Lightning bolt',path:'M.04-.5L-.42 .1H-.08L-.19 .5L.44-.16H.1L.28-.5Z',ratio:.65},
  chevron:{name:'Chevron',path:'M-.5-.5L0 .04L.5-.5V-.04L0 .5L-.5-.04Z',ratio:2},
  arrow:{name:'Arrow',path:'M-.5-.18H.08V-.5L.5 0L.08 .5V.18H-.5Z',ratio:1.8},
  line:{name:'Stripe',path:'M-.5-.5H.5V.5H-.5Z',ratio:12},
};
export function drawStudioShape(ctx:CanvasRenderingContext2D,kind:StudioShapeKind|undefined,width:number,height:number){
  if(!kind||kind==='rectangle'){ctx.fillRect(-width/2,-height/2,width,height);return;}
  ctx.save();ctx.scale(width,height);ctx.fill(new Path2D(studioShapes[kind].path));ctx.restore();
}

export const studioPatternIds=['stripes','diagonal','pinstripes','dots','checker','chevrons','diamonds','hexagons','waves','crosses','sprinkles','grid'] as const;
export type StudioPatternKind=typeof studioPatternIds[number];
const sprinkles=Array.from({length:24},(_,i)=>{const x=10+(i*37%80),y=10+(i*53%80),angle=i*2.4;return `M${x} ${y}l${(Math.cos(angle)*7).toFixed(2)} ${(Math.sin(angle)*7).toFixed(2)}`;}).join(' ');
export const studioPatterns:Record<StudioPatternKind,{name:string;path:string;stroke?:number;repeatCm:number}>={
  stripes:{name:'Classic stripes',path:'M0 0H100V25H0ZM0 50H100V75H0Z',repeatCm:8},
  diagonal:{name:'Diagonal stripes',path:'M-25 0H0L100 100H75ZM25 0H50L150 100H125ZM-75 0H-50L50 100H25Z',repeatCm:10},
  pinstripes:{name:'Pinstripes',path:'M0 0H3V100H0ZM50 0H53V100H50Z',repeatCm:8},
  dots:{name:'Polka dots',path:'M33 25A8 8 0 1 1 17 25A8 8 0 1 1 33 25ZM83 75A8 8 0 1 1 67 75A8 8 0 1 1 83 75Z',repeatCm:6},
  checker:{name:'Checkerboard',path:'M0 0H50V50H0ZM50 50H100V100H50Z',repeatCm:8},
  chevrons:{name:'Chevron repeat',path:'M-50 20L0 50L50 20L100 50L150 20V40L100 70L50 40L0 70L-50 40Z',repeatCm:10},
  diamonds:{name:'Diamond repeat',path:'M25 8L42 25L25 42L8 25ZM75 58L92 75L75 92L58 75Z',repeatCm:8},
  hexagons:{name:'Hexagons',path:'M25 9L39 17V33L25 41L11 33V17ZM75 59L89 67V83L75 91L61 83V67Z',stroke:3,repeatCm:8},
  waves:{name:'Waves',path:'M-50 25Q-25 0 0 25T50 25T100 25T150 25M-50 75Q-25 50 0 75T50 75T100 75T150 75',stroke:5,repeatCm:10},
  crosses:{name:'Crosses',path:'M21 13H29V21H37V29H29V37H21V29H13V21H21ZM71 63H79V71H87V79H79V87H71V79H63V71H71Z',repeatCm:8},
  sprinkles:{name:'Sprinkles',path:sprinkles,stroke:3,repeatCm:10},
  grid:{name:'Square grid',path:'M0 0H100V100H0ZM50 0V100M0 50H100',stroke:2,repeatCm:10},
};
export const studioLayoutIds=['double-chevron','diagonal-sash','chest-bands','racing-stripes','geometric-blocks','sunburst','shoulder-bars','badge'] as const;
export type StudioLayoutKind=typeof studioLayoutIds[number];
export type LayoutItem={shape:StudioShapeKind;x:number;y:number;w:number;h:number;rotation?:number;accent?:boolean};
export const studioLayouts:Record<StudioLayoutKind,{name:string;items:LayoutItem[]}>= {
  'double-chevron':{name:'Double chevron',items:[{shape:'chevron',x:.5,y:.42,w:.95,h:.23},{shape:'chevron',x:.5,y:.6,w:.95,h:.23,accent:true}]},
  'diagonal-sash':{name:'Diagonal sash',items:[{shape:'rectangle',x:.5,y:.5,w:.24,h:1.25,rotation:28},{shape:'rectangle',x:.67,y:.5,w:.045,h:1.25,rotation:28,accent:true}]},
  'chest-bands':{name:'Chest bands',items:[{shape:'rectangle',x:.5,y:.39,w:1,h:.16},{shape:'rectangle',x:.5,y:.53,w:1,h:.045,accent:true}]},
  'racing-stripes':{name:'Racing stripes',items:[{shape:'rectangle',x:.37,y:.5,w:.14,h:1},{shape:'rectangle',x:.52,y:.5,w:.055,h:1,accent:true}]},
  'geometric-blocks':{name:'Geometric blocks',items:[{shape:'triangle',x:.28,y:.7,w:.8,h:.7,rotation:180},{shape:'triangle',x:.73,y:.72,w:.7,h:.6,accent:true}]},
  sunburst:{name:'Sunburst',items:Array.from({length:7},(_,i)=>({shape:'rectangle' as const,x:.5,y:.6,w:.055,h:1.25,rotation:i*25,accent:i%2===1}))},
  'shoulder-bars':{name:'Shoulder bars',items:[{shape:'rectangle',x:.18,y:.16,w:.12,h:.25},{shape:'rectangle',x:.82,y:.16,w:.12,h:.25},{shape:'rectangle',x:.18,y:.32,w:.12,h:.035,accent:true},{shape:'rectangle',x:.82,y:.32,w:.12,h:.035,accent:true}]},
  badge:{name:'Shield and star',items:[{shape:'shield',x:.7,y:.28,w:.27,h:.25},{shape:'star',x:.7,y:.27,w:.16,h:.14,accent:true}]},
};
