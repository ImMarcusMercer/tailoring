/** Lossless image deduplication for the local demo's JSON store. Hosted records
 * already use asset URLs. Keep the first image in place and reference it from
 * repeated catalog fields/order snapshots; decode before business operations.
 * Existing plain JSON stores continue to load without any migration/reset.
 */
const metadataKey='__salapangImageRefs';
const image=/^data:image\/(?:png|jpeg|webp);base64,/i;
type Path=(string|number)[];
export function encodeDemoState(state:object){
  const seen=new Map<string,{id:string;path:Path}>(),paths:Record<string,Path>={};
  function visit(value:unknown,path:Path):unknown{
    if(typeof value==='string'&&value.length>256&&image.test(value)){
      const previous=seen.get(value);
      if(previous){paths[previous.id]=previous.path;return previous.id;}
      seen.set(value,{id:`salapang-local-image:${crypto.randomUUID()}`,path});return value;
    }
    if(Array.isArray(value))return value.map((item,index)=>visit(item,[...path,index]));
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,visit(item,[...path,key])]));
    return value;
  }
  const copy=visit(state,[]) as Record<string,unknown>;
  if(Object.keys(paths).length)copy[metadataKey]={version:1,paths};
  return JSON.stringify(copy);
}

export function decodeDemoState<T>(raw:string):T{
  const state=JSON.parse(raw);
  if(!state||typeof state!=='object'||!Object.hasOwn(state,metadataKey))return state as T;
  const metadata=state[metadataKey];
  if(metadata?.version!==1||!metadata.paths||Array.isArray(metadata.paths)||typeof metadata.paths!=='object')throw new Error('Stored image references are invalid.');
  const images=new Map<string,string>();
  for(const [id,path] of Object.entries(metadata.paths)){
    if(!id.startsWith('salapang-local-image:')||!Array.isArray(path)||path.length>40)throw new Error('Stored image references are invalid.');
    let value:unknown=state;
    for(const key of path){
      if((typeof key!=='string'&&typeof key!=='number')||!value||typeof value!=='object'||!Object.hasOwn(value,key))throw new Error('A stored image is unavailable.');
      value=(value as Record<string,unknown>)[key];
    }
    if(typeof value!=='string'||!image.test(value))throw new Error('A stored image is unavailable.');
    images.set(id,value);
  }
  delete state[metadataKey];
  function restore(value:unknown):unknown{
    if(typeof value==='string')return images.get(value)??value;
    if(Array.isArray(value))return value.map(restore);
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,restore(item)]));
    return value;
  }
  return restore(state) as T;
}
