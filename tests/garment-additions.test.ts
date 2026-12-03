import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {garmentTemplatePath,previewSizes} from '../lib/garment-assets';
import {applicablePanels,createStudioDocument,studioDocumentSchema} from '../lib/studio-document';
import {templateFor} from '../lib/studio-compositor';

test('24 added garments have exact fit mappings, UVs, material separation and collision proofs',async()=>{
  const manifest=JSON.parse(await readFile('public/assets/3d/additions/manifest.json','utf8'));
  assert.equal(manifest.variants.length,24);
  const hashes=new Set();
  for(const category of ['Sleeveless Jersey','Shorts'] as const)for(const sex of ['male','female'] as const)for(const size of previewSizes){
    const path=garmentTemplatePath(category,size,sex)!;
    const bytes=await readFile('public'+path);
    const hash=createHash('sha256').update(bytes).digest('hex');hashes.add(hash);
    const record=manifest.variants.find((r:{category:string;sex:string;size:string})=>r.category===category&&r.sex===sex&&r.size===size);
    assert.equal(record.asset.sha256,hash);
    assert.equal(record.validation.technical_pass,true);
    assert.equal(record.validation.inside_samples,0);
    const fit=(templateFor(category).variants as Record<string,{asset:string;sha256:string;panelCm:Record<string,number[]>}>)[sex+'_'+size];
    assert.equal(fit.asset,path);assert.equal(fit.sha256,hash);
    for(const panel of applicablePanels(category))assert.ok(fit.panelCm[panel].every(cm=>Number.isFinite(cm)&&cm>1));
    const glb=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    if(category==='Sleeveless Jersey'){
      assert.equal(record.uvRevision,3);
      const accessor=(index:number):number[][]=>{
        const item=glb.accessors[index],view=glb.bufferViews[item.bufferView];
        const width=({SCALAR:1,VEC2:2,VEC3:3} as Record<string,number>)[item.type];
        const scalar=item.componentType===5126?4:item.componentType===5125?4:2;
        const start=28+bytes.readUInt32LE(12)+(view.byteOffset||0)+(item.byteOffset||0),stride=view.byteStride||width*scalar;
        return Array.from({length:item.count},(_,i)=>Array.from({length:width},(_,c)=>item.componentType===5126?bytes.readFloatLE(start+i*stride+c*scalar):scalar===4?bytes.readUInt32LE(start+i*stride+c*scalar):bytes.readUInt16LE(start+i*stride+c*scalar)));
      };
      let samples=0,collapsed=0;
      for(const mesh of glb.meshes)for(const primitive of mesh.primitives){
        const pos=accessor(primitive.attributes.POSITION),uv=accessor(primitive.attributes.TEXCOORD_0),normal=accessor(primitive.attributes.NORMAL),indices=accessor(primitive.indices).flat();
        const top=Math.max(...pos.map(point=>point[1]));
        for(let i=0;i<indices.length;i+=3){
          const ids=indices.slice(i,i+3);
          if(ids.reduce((s,id)=>s+pos[id][1],0)/3<top-.08||Math.abs(ids.reduce((s,id)=>s+pos[id][0],0)/3)<.08||ids.reduce((s,id)=>s+normal[id][1],0)/3<.5)continue;
          const [a,b,c]=ids.map(id=>uv[id]);samples++;
          if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<1e-12)collapsed++;
        }
      }
      assert.ok(samples>200);
      // Tiny solidified binding-edge triangles may share UVs; the broad sewn
      // shoulder connectors must retain two-dimensional printable coordinates.
      assert.ok(collapsed/samples<.025,`${sex} ${size}: shoulder artwork must not collapse into a UV line`);
    }
    assert.ok(glb.nodes.some((node:{extras?:{category:string}})=>node.extras?.category===category));
    for(const mesh of glb.meshes){
      assert.doesNotMatch(mesh.name,/^(Mannequin|Print_|Display_Floor)/);
      for(const primitive of mesh.primitives){
        assert.ok(primitive.attributes.TEXCOORD_0!==undefined);
        assert.ok(primitive.attributes.NORMAL!==undefined);
      }
    }
    assert.ok(glb.materials.some((material:{name:string})=>/^Fabric_/.test(material.name)));
  }
  assert.equal(hashes.size,24,'every fit must contain individually graded geometry');
});

test('new templates validate the actual printable parts and preserve old document defaults',()=>{
  assert.deepEqual(applicablePanels('Sleeveless Jersey'),['front','back','collar']);
  assert.deepEqual(applicablePanels('Shorts'),['front','back','waistband']);
  const doc=createStudioDocument('Sleeveless Jersey');
  const layer={id:crypto.randomUUID(),name:'Sleeve',type:'shape',panel:'leftSleeve',x:.5,y:.5,widthCm:8,heightCm:4};
  assert.equal(studioDocumentSchema.safeParse({...doc,layers:[layer]}).success,false);
  assert.equal(studioDocumentSchema.parse(createStudioDocument()).category,'Jersey');
});
