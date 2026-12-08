"use client";
import {dressStyleFor} from "@/lib/dress-styles";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { OrbitControls, useTexture, useGLTF, Center, Html } from "@react-three/drei";
import { SRGBColorSpace, CanvasTexture, ImageLoader, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, Material, Texture, Group, SkinnedMesh, Box3, Vector2, Vector3, PerspectiveCamera, OrthographicCamera, type Object3D } from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { OrbitControls as OrbitControlsInstance } from "three-stdlib";
import { Component, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { assetUrl } from "@/lib/assets";
import { garmentTemplatePath, mannequinTemplatePath, type PreviewSex } from "@/lib/garment-assets";
import { fitPreviewArtwork } from "@/lib/preview-garment";
import { createGarmentAtlas, type ArtworkPlacement } from "@/lib/garment-atlas";
import { applyModelPose, modelPoses, poseLabels, type ModelPose } from "@/lib/model-pose";
import { fitPreviewOutfit } from "@/lib/preview-outfit";

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p style={{ color: "white", padding: 20 }}>3D preview unavailable. You can still select a size and order using the artwork.</p> : this.props.children;
  }
}

const EMPTY_ARTWORK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/8fJ7WQAAAABJRU5ErkJggg==";

function CapturePreview({onSnapshot}:{onSnapshot:(url:string)=>void}){
  const {gl,scene,camera}=useThree();
  useEffect(()=>{
    let second=0;
    const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>{
      gl.render(scene,camera);
      onSnapshot(gl.domElement.toDataURL('image/png'));
    });});
    return()=>{cancelAnimationFrame(first);cancelAnimationFrame(second);};
  },[gl,scene,camera,onSnapshot]);
  return null;
}

function useModelArtwork(model: Object3D, frontImage?: string, backImage?: string) {
  const invalidate = useThree(state => state.invalidate);
  const textures = useTexture([frontImage || EMPTY_ARTWORK, backImage || EMPTY_ARTWORK]);
  const mappedTextures = useMemo(() => textures.map((texture) => {
    const copy = texture.clone();
    copy.colorSpace = SRGBColorSpace;
    copy.flipY = false;
    copy.needsUpdate = true;
    return copy;
  }), [textures]);
  useEffect(() => {
    const [front, back] = mappedTextures;
    model.traverse((object) => {
      if (object.type !== "Mesh") return;
      const texture = object.name === "Print_Back" ? back : object.name === "Print_Front" || object.name === "Print_Left_Leg" ? front : undefined;
      if (!texture) return;
      const mesh = object as Mesh;
      mesh.visible = Boolean(object.name === "Print_Back" ? backImage : frontImage);
      if (mesh.userData.surfacePrintTarget) {
        const image = texture.image as { width: number; height: number };
        texture.flipY = true;
        texture.needsUpdate = true;
        fitPreviewArtwork(model, mesh, image.width / image.height);
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (!material) continue;
        const textured = material as Material & { map?: Texture | null; color?: { set: (value: string) => void } };
        textured.map = texture;
        textured.color?.set("#ffffff");
        textured.needsUpdate = true;
      }
    });
    invalidate();
    return () => { front.dispose(); back.dispose(); };
  }, [model, mappedTextures, frontImage, backImage, invalidate]);
}

function Model({ url, frontImage, backImage }: { url: string; frontImage?: string; backImage?: string }) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => {
    const copy = cloneSkeleton(scene);
    copy.traverse(object => {
      if (object instanceof Mesh) object.material = Array.isArray(object.material) ? object.material.map(material => material.clone()) : object.material.clone();
    });
    return copy;
  }, [scene]);
  useModelArtwork(model, frontImage, backImage);
  useEffect(() => () => {
    model.traverse(object => {
      if (object instanceof Mesh) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
      if (object instanceof SkinnedMesh) object.skeleton.dispose();
    });
  }, [model]);
  return <primitive object={model} dispose={null} />;
}

function TemplateModel({ pose = "neutral", url, lowerUrl, lowerAtlasCanvas, editTarget, sex, size, frontImage, backImage, placement, atlasCanvas, atlasImage:baseAtlasImage, atlasVariants, showBody = true, onSurfacePlace, onPlacementEnd, placing }: PreviewProps & { url?: string; lowerUrl?: string; sex: PreviewSex; placement: ArtworkPlacement }) {
  const placedOnSurface = useRef(false);
  const atlasImage=assetUrl(atlasVariants?.[`${sex}_${size}`]||baseAtlasImage);
  const bodyUrl = mannequinTemplatePath(sex, size);
  const { scene: bodySource } = useGLTF(bodyUrl);
  const { scene: garmentSource } = useGLTF(url || bodyUrl);
  const { scene: lowerSource } = useGLTF(lowerUrl || bodyUrl);
  // Source images are composited on the CPU; only the finished atlas needs a
  // GPU texture. Avoid uploading two additional full-size source textures.
  const sourceImages = useLoader(ImageLoader, [atlasImage || frontImage || EMPTY_ARTWORK, backImage || EMPTY_ARTWORK]);
  const { gl, invalidate, camera } = useThree();
  const { model, body, garment, lower } = useMemo(() => {
    const body = cloneSkeleton(bodySource);
    body.traverse(object => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = object.receiveShadow = true;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const copies = materials.map(material => {
        const copy = material.clone() as Material & { color?: { set: (color: string) => void }; roughness?: number };
        copy.color?.set("#82909b");
        copy.roughness = 0.9;
        return copy;
      });
      object.material = Array.isArray(object.material) ? copies : copies[0];
    });
    const garment = url ? garmentSource.clone(true) : new Group();
    garment.userData.previewGarment = Boolean(url);
    garment.traverse(object => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = object.receiveShadow = true;
      object.material = Array.isArray(object.material) ? object.material.map(material => material.clone()) : object.material.clone();
      object.userData.studioPrintable = editTarget !== "lower" && (Array.isArray(object.material) ? object.material : [object.material]).some(material => /^Fabric_/.test(material.name));
    });
    const model = new Group();
    model.add(body, garment);
    const lower = lowerUrl ? lowerSource.clone(true) : new Group();
    if (lowerUrl) {
      lower.userData.previewGarment = true;
      lower.traverse(object => {
        if (!(object instanceof Mesh)) return;
        object.castShadow = object.receiveShadow = true;
        const copies = (Array.isArray(object.material) ? object.material : [object.material]).map(material => {
          const copy = material.clone();
          if (copy instanceof MeshStandardMaterial && /^Fabric_/.test(copy.name)) {
            copy.map = null;
            copy.color.set('#334155');
            copy.roughness = .88;
          }
          return copy;
        });
        object.material = Array.isArray(object.material) ? copies : copies[0];
        object.userData.studioPrintable = editTarget === "lower" && copies.some(material => /^Fabric_/.test(material.name));
      });
      model.add(lower);
      model.userData.ownedOutfitGeometry = fitPreviewOutfit(garment, lower);
    }
    model.userData.ownedPoseGeometry = applyModelPose(model, body, pose);
    model.userData.pose = pose;
    return { model, body, garment, lower };
  }, [bodySource, garmentSource, lowerSource, lowerUrl, url, editTarget, pose]);
  useEffect(() => {
    const canvas = atlasCanvas || createGarmentAtlas(frontImage ? sourceImages[0] : undefined, backImage ? sourceImages[1] : undefined, placement);
    if (atlasImage && !atlasCanvas) { const context=canvas.getContext("2d")!;context.fillStyle="#ffffff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(sourceImages[0],0,0,canvas.width,canvas.height); }
    const atlas = new CanvasTexture(canvas);
    atlas.colorSpace = SRGBColorSpace;
    atlas.flipY = false;
    atlas.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    atlas.minFilter = LinearMipmapLinearFilter;
    atlas.magFilter = LinearFilter;
    garment.traverse(object => {
      if (!(object instanceof Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!(material instanceof MeshStandardMaterial) || !/^Fabric_/.test(material.name)) continue;
        material.map = atlas;
        material.color.set("#ffffff");
        material.roughness = .88;
        material.metalness = 0;
        if ("sheen" in material) Object.assign(material, { sheen: .22, sheenRoughness: .85 });
        material.needsUpdate = true;
      }
    });
    invalidate();
    return () => { atlas.dispose(); if (!atlasCanvas) canvas.width = canvas.height = 0; };
  }, [garment, sourceImages, frontImage, backImage, placement, atlasCanvas, atlasImage, gl, invalidate]);
  useEffect(() => {
    if (!lowerUrl || !lowerAtlasCanvas) return;
    const texture = new CanvasTexture(lowerAtlasCanvas);
    texture.colorSpace = SRGBColorSpace; texture.flipY = false;
    texture.anisotropy = Math.min(8,gl.capabilities.getMaxAnisotropy());
    lower.traverse(object => {
      if (!(object instanceof Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!(material instanceof MeshStandardMaterial) || !/^Fabric_/.test(material.name)) continue;
        material.map=texture; material.color.set('#ffffff'); material.roughness=.88; material.metalness=0; material.needsUpdate=true;
      }
    });
    invalidate();return()=>{texture.dispose();};
  },[lower,lowerUrl,lowerAtlasCanvas,gl,invalidate]);
  useEffect(() => {
    // These are instance-owned Three.js objects, updated through the renderer.
    // eslint-disable-next-line react-hooks/immutability
    body.visible = showBody;
    invalidate();
  }, [body, showBody, invalidate]);
  useEffect(() => () => {
    model.userData.ownedPoseGeometry?.forEach((geometry: import('three').BufferGeometry) => geometry.dispose());
    model.userData.ownedOutfitGeometry?.forEach((geometry: import('three').BufferGeometry) => geometry.dispose());
    model.traverse(object => {
      if (object instanceof Mesh) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
      if (object instanceof SkinnedMesh) object.skeleton.dispose();
    });
  }, [model, body, garment]);
  return <primitive object={model} dispose={null} onPointerUp={() => { if (placing && placedOnSurface.current) { placedOnSurface.current=false; onPlacementEnd?.(); } }} onPointerDown={(event: import("@react-three/fiber").ThreeEvent<PointerEvent>) => { placedOnSurface.current=false; if (!placing || !onSurfacePlace || !event.uv || !event.object.userData.studioPrintable || event.intersections[0]?.object !== event.object || (event.face && event.face.normal.clone().transformDirection(event.object.matrixWorld).dot(camera.position.clone().sub(event.point)) <= 0)) return; event.stopPropagation(); placedOnSurface.current=true; onSurfacePlace(event.uv.x,event.uv.y); }} onPointerMove={(event: import("@react-three/fiber").ThreeEvent<PointerEvent>) => { if (placing && event.buttons && event.uv && event.object.userData.studioPrintable && event.intersections[0]?.object === event.object && (!event.face || event.face.normal.clone().transformDirection(event.object.matrixWorld).dot(camera.position.clone().sub(event.point)) > 0)) { event.stopPropagation(); placedOnSurface.current=true; onSurfacePlace?.(event.uv.x,event.uv.y); } }} />;
}

function SurfaceDrop({ onPlace }: { onPlace?: (u:number,v:number,sourceId?:string)=>void }) {
  const { gl,camera,raycaster,scene }=useThree();
  useEffect(()=>{const canvas=gl.domElement;const over=(e:DragEvent)=>{if(onPlace)e.preventDefault();};const drop=(e:DragEvent)=>{if(!onPlace)return;e.preventDefault();const bounds=canvas.getBoundingClientRect();raycaster.setFromCamera(new Vector2((e.clientX-bounds.left)/bounds.width*2-1,-(e.clientY-bounds.top)/bounds.height*2+1),camera);const hit=raycaster.intersectObjects(scene.children,true).find(hit=>hit.object.visible && hit.object instanceof Mesh && (()=>{let parent=hit.object.parent;while(parent){if(!parent.visible)return false;parent=parent.parent;}return true;})());if(hit?.uv&&hit.object.userData.studioPrintable&&(!hit.face||hit.face.normal.clone().transformDirection(hit.object.matrixWorld).dot(camera.position.clone().sub(hit.point))>0))onPlace(hit.uv.x,hit.uv.y,e.dataTransfer?.getData("application/x-studio-source"));};canvas.addEventListener("dragover",over);canvas.addEventListener("drop",drop);return()=>{canvas.removeEventListener("dragover",over);canvas.removeEventListener("drop",drop);};},[gl,camera,raycaster,scene,onPlace]);return null;
}
function PreviewMetrics(){
  const {gl,camera,controls}=useThree();
  useEffect(()=>{const report=()=>window.dispatchEvent(new CustomEvent('salapang-preview-metrics',{detail:{triangles:gl.info.render.triangles,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures,camera:camera.position.toArray(),target:(controls as OrbitControlsInstance|null)?.target.toArray()}}));const timer=setTimeout(report,600);window.addEventListener('salapang-preview-inspect',report);return()=>{clearTimeout(timer);window.removeEventListener('salapang-preview-inspect',report);};},[gl,camera,controls]);return null;
}

type View = "Front" | "Back" | "Side";

type PreviewProps = { fullBody?:boolean; pose?:ModelPose; onPoseChange?:(pose:ModelPose)=>void; previewMode?:"2d"|"3d"; onPreviewModeChange?:(mode:"2d"|"3d")=>void; thumbnail?:boolean; onSnapshot?:(url:string)=>void; lowerGarment?:"none"|"Shorts"|"Pants"; onLowerGarmentChange?:(lower:"none"|"Shorts"|"Pants")=>void; lowerAtlasCanvas?:HTMLCanvasElement; editTarget?:"upper"|"lower"; lowerSelectionDisabled?:boolean; size: string; frontImage?: string; backImage?: string; modelPath?: string | null; category?: string; dressStyle?:string; sex?: PreviewSex; onSexChange?: (sex: PreviewSex) => void; atlasCanvas?:HTMLCanvasElement; atlasImage?:string; atlasVariants?:Record<string,string>; showBody?:boolean; placing?:boolean; showSexControls?:boolean; straightOn?:boolean; preserveCameraOnResize?:boolean; onPlacementEnd?:()=>void; onSurfacePlace?:(u:number,v:number,sourceId?:string)=>void };
const previewCamera = { position: [0, 0.9, 6.5] as [number, number, number], fov: 36 };
const straightCamera = { position: [0, 0, 6.5] as [number, number, number], fov: 36 };

function PreviewReady({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

function RotationFrames({ active }: { active: boolean }) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => { if (active) invalidate(); }, [active, invalidate]);
  // Start and sustain rotation even while OrbitControls damping is below its
  // change-event threshold. Paused previews keep the demand-rendering behavior.
  useFrame(() => { if (active) invalidate(); });
  return null;
}

function FrameModel({ identity, children, preserveCameraOnResize, fullBody }: { identity: string; children: ReactNode; preserveCameraOnResize?: boolean; fullBody?: boolean }) {
  const ref = useRef<Group>(null);
  const lastFit = useRef<string | null>(null);
  const { get, size } = useThree();
  const defaultControls = useThree(state => state.controls);
  useLayoutEffect(() => {
    // Camera/controls belong to Three's imperative renderer, not React state.
    const { camera, controls, invalidate } = get();
    if (!defaultControls || !ref.current || !(camera instanceof PerspectiveCamera || camera instanceof OrthographicCamera) || size.width <= 0 || size.height <= 0) return;
    if (preserveCameraOnResize && lastFit.current === identity) return;
    lastFit.current = identity;
    // Center updates its parent transform in a child layout effect. Refresh the
    // whole hierarchy before measuring individual garments in world space.
    ref.current.updateWorldMatrix(true, true);
    const garmentBounds = new Box3();
    ref.current.traverse(object => {
      if (object.userData.previewGarment) garmentBounds.union(new Box3().setFromObject(object));
    });
    const bounds = fullBody || garmentBounds.isEmpty() ? new Box3().setFromObject(ref.current) : garmentBounds;
    if (bounds.isEmpty()) return;
    const dimensions = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const tan = camera instanceof PerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) : 1;
    if(camera instanceof OrthographicCamera){
      const halfHeight=Math.max(dimensions.y,dimensions.x*size.height/size.width)*.65;
      camera.top=halfHeight;camera.bottom=-halfHeight;camera.right=halfHeight*size.width/size.height;camera.left=-camera.right;camera.zoom=1;
    }
    // Fit the body's actual width and height, leaving room for preview controls.
    const distance = Math.max(dimensions.y / (2 * tan), dimensions.x / (2 * tan * size.width / size.height)) * 1.3 + dimensions.z / 2;
    const orbit = controls as OrbitControlsInstance | null;
    const direction = camera.position.clone().sub(orbit?.target || center).normalize();
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.near = distance / 100;
    camera.far = distance * 100;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    if (orbit) { orbit.target.copy(center); orbit.update(); }
    invalidate();
  }, [get, size.width, size.height, identity, preserveCameraOnResize, defaultControls, fullBody]);
  return <group ref={ref}>{children}</group>;
}

function Garment3D(props: PreviewProps) {
  const [webgl,setWebgl]=useState<boolean|null>(null);
  useEffect(()=>{const probe=document.createElement('canvas');let context:WebGLRenderingContext|WebGL2RenderingContext|null=null;try{context=probe.getContext('webgl2')||probe.getContext('webgl');}catch{}const supported=Boolean(context);context?.getExtension('WEBGL_lose_context')?.loseContext();const timer=setTimeout(()=>setWebgl(supported),0);return()=>clearTimeout(timer);},[]);
  const flat=props.previewMode==='2d';
  const [localPose, setLocalPose] = useState<ModelPose>("neutral");
  const pose = flat || props.modelPath ? "neutral" : props.pose ?? localPose;
  const [localLower, setLocalLower] = useState<"none" | "Shorts" | "Pants">("none");
  const lower = props.lowerGarment ?? localLower;
  const [localSex, setLocalSex] = useState<PreviewSex>("male");
  const dress=dressStyleFor(props.category==="Dress"?props.dressStyle:undefined);
  const sex = dress ? "female" : props.sex || localSex;
  const uploadedModelUrl = assetUrl(props.modelPath, "garment-models");
  const templateUrl = garmentTemplatePath(props.category, props.size, sex,props.dressStyle);
  const canAddLower = Boolean(templateUrl) && !uploadedModelUrl && !["Pants", "Shorts", "Dress"].includes(props.category || "");
  const lowerUrl = canAddLower && lower !== "none" ? garmentTemplatePath(lower, props.size, sex) : undefined;
  const [placement, setPlacement] = useState<ArtworkPlacement>("pattern");
  const version = useMemo(() => ({ pose, sex, lowerUrl, size: props.size, category: props.category, dressStyle:props.dressStyle, model: props.modelPath, front: props.frontImage, back: props.backImage, placement, mode:props.previewMode, atlas:props.atlasImage, variants:props.atlasVariants }), [pose, sex, lowerUrl, props.size, props.category, props.dressStyle, props.modelPath, props.frontImage, props.backImage, placement, props.previewMode, props.atlasImage, props.atlasVariants]);
  const [readyVersion, setReadyVersion] = useState<object | null>(null);
  const reportReady = useCallback(() => setReadyVersion(version), [version]);
  const [rotating, setRotating] = useState(false);
  const [resetVersion,setResetVersion] = useState(0);
  const controls = useRef<OrbitControlsInstance>(null);
  function showView(view: View) {
    setRotating(false);
    const orbit = controls.current;
    if (!orbit) return;
    orbit.dispatchEvent({ type: "start", target: orbit });
    const distance = orbit.object.position.distanceTo(orbit.target);
    orbit.object.position.copy(orbit.target);
    if (view === "Side") orbit.object.position.x += distance;
    else orbit.object.position.z += view === "Back" ? -distance : distance;
    orbit.object.lookAt(orbit.target);
    orbit.update();
  }
  // Status/disabled-control changes must not invalidate the expensive 3D scene.
  const scene=useMemo(()=>(<Canvas key={props.previewMode || '3d'} frameloop="demand" shadows orthographic={flat} camera={flat || props.straightOn ? straightCamera : previewCamera} dpr={[1, 1.5]} fallback={<p>3D requires WebGL. Size selection remains available.</p>}>
      <ambientLight intensity={0.7} />
      <hemisphereLight args={["#edf5ff", "#48515b", 1]} />
      <directionalLight position={[3, 5, 5]} intensity={2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2} shadow-bias={-0.00015} shadow-normalBias={0.004} shadow-radius={4} />
      <directionalLight position={[-4, 2, -3]} intensity={1.2} color="#d4e0eb" />
      <Suspense fallback={<Html center><span style={{ color: "white", whiteSpace: "nowrap" }}>Loading garment...</span></Html>}>
        <FrameModel fullBody={!flat && (props.fullBody || props.thumbnail)} preserveCameraOnResize={props.preserveCameraOnResize} identity={`${uploadedModelUrl || templateUrl}-${sex}-${props.size}-${lowerUrl}-${pose}-${resetVersion}`}><Center key={`${uploadedModelUrl || templateUrl}-${sex}-${props.size}-${lowerUrl}-${pose}`}>{uploadedModelUrl ? <Model url={uploadedModelUrl} frontImage={props.frontImage} backImage={props.backImage} /> : <TemplateModel pose={pose} size={props.size} frontImage={props.frontImage} backImage={props.backImage} atlasCanvas={props.atlasCanvas} atlasImage={props.atlasImage} atlasVariants={props.atlasVariants} lowerAtlasCanvas={props.lowerAtlasCanvas} editTarget={props.editTarget} placing={props.placing} onSurfacePlace={props.onSurfacePlace} onPlacementEnd={props.onPlacementEnd} showBody={flat?false:props.showBody} url={templateUrl} lowerUrl={lowerUrl} sex={sex} placement={placement} />}</Center></FrameModel>
        <PreviewReady onReady={reportReady} />
      </Suspense>
      <OrbitControls ref={controls} makeDefault enabled={!props.placing && !flat && !props.thumbnail} enablePan={false} minDistance={0.6} maxDistance={12} minPolarAngle={0.3} maxPolarAngle={Math.PI - 0.3} autoRotate={rotating && !flat} autoRotateSpeed={0.65} />
      <SurfaceDrop onPlace={props.onSurfacePlace}/>
      {props.onSnapshot && readyVersion===version && <CapturePreview onSnapshot={props.onSnapshot}/>}
      {props.atlasCanvas && <PreviewMetrics/>}
      <RotationFrames active={rotating && !flat} />
    </Canvas>),[props.fullBody,pose,flat,props.previewMode,props.straightOn,props.preserveCameraOnResize,props.frontImage,props.backImage,props.size,props.atlasCanvas,props.atlasImage,props.atlasVariants,props.lowerAtlasCanvas,props.editTarget,props.showBody,props.placing,props.thumbnail,props.onSurfacePlace,props.onPlacementEnd,props.onSnapshot,sex,lowerUrl,uploadedModelUrl,templateUrl,placement,rotating,resetVersion,reportReady,readyVersion,version]);
  return <div className="garment-preview" role="group" aria-busy={readyVersion !== version} data-pose={pose} data-preview-mode={props.previewMode || '3d'} aria-label={uploadedModelUrl ? "Uploaded garment preview" : `${sex === "male" ? "Male" : "Female"} garment preview`}><div className="garment-stage"><PreviewBoundary key={`${props.previewMode}-${props.frontImage}-${props.backImage}-${props.modelPath}-${props.category}-${props.dressStyle}-${props.size}-${sex}-${lowerUrl}`}>
    {webgl===false ? <p style={{color:'white',padding:20}}>3D preview unavailable on this device. The 2D editor, artwork exports and size selection remain available.</p> : webgl===null ? <p style={{color:'white',padding:20}}>Checking 3D support…</p> : scene}
  </PreviewBoundary></div>
    {!props.thumbnail && <div className="garment-controls" role="group" aria-label="3D preview controls">
      {(flat ? ["Front", "Back"] as const : ["Front", "Back", "Side"] as const).map(candidate => <button type="button" key={candidate} onClick={() => showView(candidate)}>{candidate}</button>)}
      {!flat && <button type="button" onClick={() => setRotating(value => !value)} aria-pressed={rotating}>{rotating ? "Pause" : "Rotate"}</button>}
      {props.atlasCanvas && <><button type="button" onClick={()=>{setRotating(false);const orbit=controls.current;if(orbit){orbit.object.position.copy(orbit.target).add(new Vector3(0,0,2.8));orbit.update();setResetVersion(value=>value+1);}}}>Reset view</button><button type="button" onClick={()=>{const orbit=controls.current;if(orbit){const direction=orbit.object.position.clone().sub(orbit.target).multiplyScalar(.8);orbit.object.position.copy(orbit.target).add(direction);orbit.update();}}}>Zoom in</button><button type="button" onClick={()=>{const orbit=controls.current;if(orbit){const direction=orbit.object.position.clone().sub(orbit.target).multiplyScalar(1.3);orbit.object.position.copy(orbit.target).add(direction);orbit.update();}}}>Zoom out</button></>}
      {!uploadedModelUrl && props.showSexControls !== false && !dress && <div className="preview-sex-selector" role="group" aria-label="Preview sex">
        <span>Sex</span>
        {(["male", "female"] as const).map(option => <button key={option} type="button" onClick={() => { setLocalSex(option); props.onSexChange?.(option); }} aria-pressed={sex === option}>{option === "male" ? "Male" : "Female"}</button>)}
      </div>}
      {!flat && !uploadedModelUrl && <label className="preview-artwork-selector">Pose<select aria-label="Model pose" value={pose} onChange={event => { const next = event.target.value as ModelPose; setLocalPose(next); props.onPoseChange?.(next); }}>{modelPoses.map(option => <option key={option} value={option}>{poseLabels[option]}</option>)}</select></label>}
      <div className="preview-options-row">{canAddLower && <label className="preview-artwork-selector">Lower
        <select aria-label="Preview lower garment" value={lower} disabled={props.lowerSelectionDisabled} onChange={event => {const next=event.target.value as typeof lower;setLocalLower(next);props.onLowerGarmentChange?.(next);}}>
          <option value="none">None</option><option value="Shorts">Shorts</option><option value="Pants">Pants</option>
        </select>
      </label>}
      {props.onPreviewModeChange && <label className="preview-artwork-selector">View<select aria-label="Detail preview type" value={props.previewMode || '3d'} onChange={event=>props.onPreviewModeChange?.(event.target.value as '2d'|'3d')}><option value="2d">2D cutout</option><option value="3d">3D model</option></select></label>}</div>
      {!props.atlasCanvas && !props.atlasImage && !uploadedModelUrl && (props.frontImage || props.backImage) && <label className="preview-artwork-selector">Artwork
        <select aria-label="Artwork placement" value={placement} onChange={event => setPlacement(event.target.value as ArtworkPlacement)}>
          <option value="pattern">Fabric pattern</option>
          <option value="graphic">Front/back graphic</option>
          <option value="reference">Reference only</option>
        </select>
      </label>}
    </div>}
    {!props.thumbnail && !uploadedModelUrl && <span className="preview-fit-note">{canAddLower && lower !== "none" && !props.onLowerGarmentChange ? "Lower garment is preview only. " : ""}Provisional sizing · confirm fit with the shop</span>}
  </div>;
}

export default memo(Garment3D);
