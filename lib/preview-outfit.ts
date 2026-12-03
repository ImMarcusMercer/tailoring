import {BufferGeometry,Mesh,MeshStandardMaterial,Vector3,type Object3D} from 'three';

/** Preview-only ease over a second garment. UVs and cached/source GLBs stay intact.
 * Profiles are measured in the shared model space, rather than scaling an entire
 * shirt (which would move sleeves, collars and artwork away from the wearer).
 */
export function fitPreviewOutfit(upper:Object3D,lower:Object3D):BufferGeometry[]{
  upper.updateWorldMatrix(true,true);lower.updateWorldMatrix(true,true);
  const printable=(object:Object3D):object is Mesh=>object instanceof Mesh&&(Array.isArray(object.material)?object.material:[object.material]).some(material=>material instanceof MeshStandardMaterial&&/^Fabric_/.test(material.name));
  const rows=new Map<number,Float32Array>(),point=new Vector3(),normal=new Vector3(),step=.012,angles=96;
  let top=-Infinity,bottom=Infinity;
  const angleIndex=(x:number,z:number)=>(Math.floor((Math.atan2(z,x)+Math.PI)/(Math.PI*2)*angles)+angles)%angles;
  lower.traverse(object=>{
    if(!printable(object))return;
    const positions=object.geometry.getAttribute('position');
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld);
      const y=Math.round(point.y/step),a=angleIndex(point.x,point.z),radius=Math.hypot(point.x,point.z);
      const profile=rows.get(y)||new Float32Array(angles);profile[a]=Math.max(profile[a],radius);rows.set(y,profile);
      top=Math.max(top,point.y);bottom=Math.min(bottom,point.y);
    }
  });
  const owned:BufferGeometry[]=[];
  upper.traverse(object=>{
    if(!printable(object))return;
    const geometry=object.geometry.clone(),positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal'),inverse=object.matrixWorld.clone().invert();let changed=false;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld);
      if(point.y<bottom-.02||point.y>top+.05)continue;
      const row=Math.round(Math.min(point.y,top-.006)/step),a=angleIndex(point.x,point.z);
      let radius=0;
      for(let dy=-2;dy<=2;dy++)for(let da=-2;da<=2;da++)radius=Math.max(radius,rows.get(row+dy)?.[(a+da+angles)%angles]||0);
      const current=Math.hypot(point.x,point.z);
      if(!radius||current<.005)continue;
      // Keep the inner and outer cloth shells apart. Moving both onto the
      // identical envelope would collapse fabric thickness and cause flicker.
      if(normals)normal.fromBufferAttribute(normals,i).transformDirection(object.matrixWorld);
      const shell=normals?(normal.x*point.x+normal.z*point.z)/current:0;
      const target=radius+.007+shell*.0004;
      if(current>=target)continue;
      const blend=point.y<=top?1:Math.max(0,1-(point.y-top)/.05);
      const scale=1+(target-current)*blend/current;
      point.x*=scale;point.z*=scale;point.applyMatrix4(inverse);positions.setXYZ(i,point.x,point.y,point.z);changed=true;
    }
    if(changed){positions.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();object.geometry=geometry;owned.push(geometry);}else geometry.dispose();
  });
  return owned;
}
