import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CylinderGeometry,Group,Mesh,MeshStandardMaterial} from 'three';
import {fitPreviewOutfit} from '../lib/preview-outfit';

test('outfit ease clears overlapping fabric without changing UVs or cached geometry',()=>{
  const fabric=new MeshStandardMaterial();fabric.name='Fabric_Atlas';
  const source=new CylinderGeometry(.3,.3,.8,48,32,true);
  const upper=new Mesh(source,fabric),lower=new Mesh(new CylinderGeometry(.32,.32,.4,48,16,true),fabric);
  lower.position.y=-.1;
  const group=new Group();group.add(upper,lower);group.updateWorldMatrix(true,true);
  const before=Array.from(source.getAttribute('position').array),uv=Array.from(source.getAttribute('uv').array);
  const owned=fitPreviewOutfit(upper,lower);
  assert.equal(owned.length,1);assert.notEqual(upper.geometry,source);
  assert.deepEqual(Array.from(source.getAttribute('position').array),before);
  assert.deepEqual(Array.from(upper.geometry.getAttribute('uv').array),uv);
  const positions=upper.geometry.getAttribute('position');
  for(let i=0;i<positions.count;i++)if(positions.getY(i)>-.25&&positions.getY(i)<.05)assert.ok(Math.hypot(positions.getX(i),positions.getZ(i))>=.326);
  owned.forEach(geometry=>geometry.dispose());source.dispose();lower.geometry.dispose();fabric.dispose();
});

test('outfit adjustment retains separation between the inner and outer cloth shells',()=>{
  const fabric=new MeshStandardMaterial();fabric.name='Fabric_Atlas';
  const outside=new Mesh(new CylinderGeometry(.3,.3,.8,48,32,true),fabric);
  const inside=new Mesh(new CylinderGeometry(.2993,.2993,.8,48,32,true),fabric);
  const indices=inside.geometry.index!;
  for(let i=0;i<indices.count;i+=3){const a=indices.getX(i);indices.setX(i,indices.getX(i+2));indices.setX(i+2,a);}
  inside.geometry.computeVertexNormals();
  const upper=new Group();upper.add(outside,inside);
  const lower=new Mesh(new CylinderGeometry(.32,.32,.4,48,16,true),fabric);lower.position.y=-.1;
  const owned=fitPreviewOutfit(upper,lower);
  const outer=outside.geometry.getAttribute('position'),inner=inside.geometry.getAttribute('position');
  for(let i=0;i<outer.count;i++)if(outer.getY(i)>-.25&&outer.getY(i)<.05){
    const gap=Math.hypot(outer.getX(i),outer.getZ(i))-Math.hypot(inner.getX(i),inner.getZ(i));
    assert.ok(gap>.0006,'collapsed cloth shells would flicker in the preview');
  }
  owned.forEach(geometry=>geometry.dispose());lower.geometry.dispose();fabric.dispose();
});
