// Run with node --import tsx scripts/check-model-poses.mjs. No database writes.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Group} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {applyModelPose} from '../lib/model-pose.ts';
// Texture decoding is browser-tested separately; this check needs real geometry only.
const loader=new GLTFLoader().register(()=>({name:'POSE_GEOMETRY_ONLY',loadTexture:()=>Promise.resolve(null)})),bodyCache=new Map(),rows=[];
const hash=attribute=>createHash('sha256').update(new Uint8Array(attribute.array.buffer,attribute.array.byteOffset,attribute.array.byteLength)).digest('hex');
const load=async path=>{const b=await fs.readFile(path);return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;};
for(const directory of ['v2','additions','dresses']) {
 const base=`public/assets/3d/${directory}/glb`;
 for(const name of (await fs.readdir(base)).filter(name=>name.endsWith('.glb')&&!name.startsWith('mannequin_'))) {
  const match=name.match(/_(male|female)_(XS|S|M|L|XL|XXL)\.glb$/);if(!match)continue;
  const [,sex,size]=match,key=`${sex}_${size}`;
  if(!bodyCache.has(key))bodyCache.set(key,await load(`public/assets/3d/v2/glb/mannequin_${key}.glb`));
  const source=await load(`${base}/${name}`),original=[];
  source.traverse(mesh=>{if(mesh.isMesh)original.push({mesh,position:hash(mesh.geometry.getAttribute('position')),uv:hash(mesh.geometry.getAttribute('uv'))});});
  for(const pose of ['relaxed','staggered']) {
   const body=bodyCache.get(key).clone(true),garment=source.clone(true),root=new Group();root.add(body,garment);
   const owned=applyModelPose(root,body,pose);assert.ok(owned.length>0,`${name}: no pose geometry`);
   let meshIndex=0,changed=0;
   garment.traverse(mesh=>{
    if(!(mesh.isMesh))return;
    const before=original[meshIndex++],positions=mesh.geometry.getAttribute('position');
    assert.ok(Array.from(positions.array).every(Number.isFinite),`${name}: nonfinite positions`);
    assert.ok(Array.from(mesh.geometry.getAttribute('normal').array).every(Number.isFinite),`${name}: nonfinite normals`);
    assert.equal(hash(mesh.geometry.getAttribute('uv')),before.uv,`${name}: UV changed`);
    assert.equal(hash(before.mesh.geometry.getAttribute('position')),before.position,`${name}: source modified`);
    if(hash(positions)!==before.position)changed++;
   });
   // Lower garments intentionally stay still for arms-only relaxation.
   rows.push({asset:name,sex,size,pose,meshes:meshIndex,changedMeshes:changed,uvPreserved:true,finite:true});
   owned.forEach(geometry=>geometry.dispose());
  }
  source.traverse(mesh=>{if(mesh.isMesh)mesh.geometry.dispose();});
 }
}
await fs.mkdir('artifacts/model-poses',{recursive:true});
await fs.writeFile('artifacts/model-poses/coverage.json',JSON.stringify(rows,null,2));
await fs.writeFile('artifacts/model-poses/coverage.csv','asset,sex,size,pose,meshes,changedMeshes,uvPreserved,finite\n'+rows.map(row=>Object.values(row).join(',')).join('\n')+'\n');
console.log(`PASS ${rows.length} posed asset cases (${rows.length/2} garments, both sexes where available, XS–XXL): finite geometry/normals, unchanged UVs and cached source positions.`);
