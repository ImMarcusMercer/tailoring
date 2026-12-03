export function cloudflareImageInput(model:string,prompt:string,negativePrompt:string,seed?:number){
  const optionalSeed=seed===undefined?{}:{seed};
  if(model==='@cf/black-forest-labs/flux-1-schnell'){
    if(prompt.length>2048)throw new Error('Shorten the design description: FLUX accepts up to 2048 prompt characters.');
    return {prompt,steps:8,...optionalSeed};
  }
  return {prompt,negative_prompt:negativePrompt,width:1024,height:1024,num_steps:8,guidance:7,...optionalSeed};
}

export async function readCloudflareImage(response:Response){
  let bytes:Buffer;
  if(response.headers.get('content-type')?.startsWith('image/'))bytes=Buffer.from(await response.arrayBuffer());
  else{
    const payload=await response.json() as {result?:string|{image?:string};image?:string};
    const value=typeof payload.result==='string'?payload.result:payload.result?.image||payload.image;
    if(!value)return '';
    bytes=Buffer.from(value.replace(/^data:image\/[^;]+(?:;charset=[^;]+)?;base64,/,''),'base64');
  }
  const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?'image/webp':null;
  return mime?`data:${mime};base64,${bytes.toString('base64')}`:'';
}
