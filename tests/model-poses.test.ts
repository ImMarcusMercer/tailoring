import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,BoxGeometry,MeshStandardMaterial} from 'three';
import {applyModelPose} from '../lib/model-pose';
import {applyCommand,seedState,commandSchema} from '../lib/shop';
import {publicDesign} from '../lib/public-catalog';

test('poses clone geometry, preserve UVs and keep the original reset intact',()=>{
 const root=new Group(),body=new Group();
 body.userData.preview_landmarks=JSON.stringify({'upperarm01.L':[.2,0,1.4],'upperarm01.R':[-.2,0,1.4],'upperleg01.L':[.1,0,.96]});
 const geometry=new BoxGeometry(.15,.3,.1);geometry.translate(.45,1.2,0);
 const mesh=new Mesh(geometry,new MeshStandardMaterial());body.add(mesh);root.add(body);
 const original=Array.from(geometry.getAttribute('position').array),uv=Array.from(geometry.getAttribute('uv').array);
 assert.deepEqual(applyModelPose(root,body,'neutral'),[]);
 const owned=applyModelPose(root,body,'relaxed');assert.equal(owned.length,1);
 assert.notDeepEqual(Array.from(mesh.geometry.getAttribute('position').array),original);
 assert.deepEqual(Array.from(geometry.getAttribute('position').array),original);
 assert.deepEqual(Array.from(mesh.geometry.getAttribute('uv').array),uv);
 assert.ok(Array.from(mesh.geometry.getAttribute('position').array).every(Number.isFinite));
 owned.forEach(g=>g.dispose());geometry.dispose();(mesh.material as MeshStandardMaterial).dispose();
});

test('only administrators can persist valid catalog poses; public catalog includes the pose',()=>{
 const state=seedState(),id=state.designs[0].id;
 for(const role of ['customer','designer','staff'] as const) assert.throws(()=>applyCommand(state,{type:'design.pose',id,pose:'relaxed'},{id:'test',role,display_name:'Test'}),/Administrator/);
 for(const role of ['admin','owner'] as const) {
  const saved=applyCommand(state,{type:'design.pose',id,pose:'staggered'},{id:'test',role,display_name:'Test'});
  assert.equal(saved.designs[0].catalog_pose,'staggered');assert.equal(publicDesign(saved.designs[0]).catalog_pose,'staggered');
  assert.equal(state.designs[0].catalog_pose,undefined);
 }
 assert.equal(commandSchema.safeParse({type:'design.pose',id,pose:'arbitrary'}).success,false);
 state.designs[0].model_asset_path='asset://garment-models/custom.glb';
 assert.throws(()=>applyCommand(state,{type:'design.pose',id,pose:'relaxed'},{id:'test',role:'owner',display_name:'Test'}),/Uploaded models/);
});
