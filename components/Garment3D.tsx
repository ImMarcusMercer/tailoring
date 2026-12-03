"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { OrbitControls, useTexture, useGLTF, Center, Html } from "@react-three/drei";
import { SRGBColorSpace, CanvasTexture, ImageLoader, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, Material, Texture, Group, SkinnedMesh, Box3, Vector2, Vector3, PerspectiveCamera, type Object3D } from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { OrbitControls as OrbitControlsInstance } from "three-stdlib";
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { assetUrl } from "@/lib/assets";
import { garmentTemplatePath, mannequinTemplatePath, type PreviewSex } from "@/lib/garment-assets";
import { fitPreviewArtwork } from "@/lib/preview-garment";
import { createGarmentAtlas, type ArtworkPlacement } from "@/lib/garment-atlas";

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p style={{ color: "white", padding: 20 }}>3D preview unavailable. You can still select a size and order using the artwork.</p> : this.props.children;
  }
}

const EMPTY_ARTWORK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/8fJ7WQAAAABJRU5ErkJggg==";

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

function TemplateModel({ url, sex, size, frontImage, backImage, placement, atlasCanvas, atlasImage:baseAtlasImage, atlasVariants, showBody = true, onSurfacePlace, onPlacementEnd, placing }: PreviewProps & { url?: string; sex: PreviewSex; placement: ArtworkPlacement }) {
  const atlasImage=assetUrl(atlasVariants?.[`${sex}_${size}`]||baseAtlasImage);
  const bodyUrl = mannequinTemplatePath(sex, size);
  const { scene: bodySource } = useGLTF(bodyUrl);
  const { scene: garmentSource } = useGLTF(url || bodyUrl);
  // Source images are composited on the CPU; only the finished atlas needs a
  // GPU texture. Avoid uploading two additional full-size source textures.
  const sourceImages = useLoader(ImageLoader, [atlasImage || frontImage || EMPTY_ARTWORK, backImage || EMPTY_ARTWORK]);
  const { gl, invalidate, camera } = useThree();
  const { model, body, garment } = useMemo(() => {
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
      object.userData.studioPrintable = (Array.isArray(object.material) ? object.material : [object.material]).some(material => /^Fabric_/.test(material.name));
    });
    const model = new Group();
    model.add(body, garment);
    return { model, body, garment };
  }, [bodySource, garmentSource, url]);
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
    // These are instance-owned Three.js objects, updated through the renderer.
    // eslint-disable-next-line react-hooks/immutability
    body.visible = showBody;
    invalidate();
  }, [body, showBody, invalidate]);
  useEffect(() => () => {
    model.traverse(object => {
      if (object instanceof Mesh) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
      if (object instanceof SkinnedMesh) object.skeleton.dispose();
    });
  }, [model, body, garment]);
  return <primitive object={model} dispose={null} onPointerUp={() => { if (placing) onPlacementEnd?.(); }} onPointerDown={(event: import("@react-three/fiber").ThreeEvent<PointerEvent>) => { if (!placing || !onSurfacePlace || !event.uv || !event.object.userData.studioPrintable || event.intersections[0]?.object !== event.object || (event.face && event.face.normal.clone().transformDirection(event.object.matrixWorld).dot(camera.position.clone().sub(event.point)) <= 0)) return; event.stopPropagation(); onSurfacePlace(event.uv.x,event.uv.y); }} onPointerMove={(event: import("@react-three/fiber").ThreeEvent<PointerEvent>) => { if (placing && event.buttons && event.uv && event.object.userData.studioPrintable && event.intersections[0]?.object === event.object && (!event.face || event.face.normal.clone().transformDirection(event.object.matrixWorld).dot(camera.position.clone().sub(event.point)) > 0)) { event.stopPropagation(); onSurfacePlace?.(event.uv.x,event.uv.y); } }} />;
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

type PreviewProps = { size: string; frontImage?: string; backImage?: string; modelPath?: string | null; category?: string; sex?: PreviewSex; onSexChange?: (sex: PreviewSex) => void; atlasCanvas?:HTMLCanvasElement; atlasImage?:string; atlasVariants?:Record<string,string>; showBody?:boolean; placing?:boolean; showSexControls?:boolean; straightOn?:boolean; preserveCameraOnResize?:boolean; onPlacementEnd?:()=>void; onSurfacePlace?:(u:number,v:number,sourceId?:string)=>void };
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

function FrameModel({ identity, children, preserveCameraOnResize }: { identity: string; children: ReactNode; preserveCameraOnResize?: boolean }) {
  const ref = useRef<Group>(null);
  const lastFit = useRef<string | null>(null);
  const { get, size } = useThree();
  useLayoutEffect(() => {
    // Camera/controls belong to Three's imperative renderer, not React state.
    const { camera, controls, invalidate } = get();
    if (!ref.current || !(camera instanceof PerspectiveCamera) || size.width <= 0 || size.height <= 0) return;
    if (preserveCameraOnResize && lastFit.current === identity) return;
    lastFit.current = identity;
    const bounds = new Box3().setFromObject(ref.current);
    ref.current.traverse(object => {
      if (object.userData.previewGarment) bounds.setFromObject(object);
    });
    if (bounds.isEmpty()) return;
    const dimensions = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const tan = Math.tan(camera.fov * Math.PI / 360);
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
  }, [get, size.width, size.height, identity, preserveCameraOnResize]);
  return <group ref={ref}>{children}</group>;
}

export default function Garment3D(props: PreviewProps) {
  const [webgl,setWebgl]=useState<boolean|null>(null);
  useEffect(()=>{const probe=document.createElement('canvas');let context:WebGLRenderingContext|WebGL2RenderingContext|null=null;try{context=probe.getContext('webgl2')||probe.getContext('webgl');}catch{}const supported=Boolean(context);context?.getExtension('WEBGL_lose_context')?.loseContext();const timer=setTimeout(()=>setWebgl(supported),0);return()=>clearTimeout(timer);},[]);
  const [localSex, setLocalSex] = useState<PreviewSex>("male");
  const sex = props.sex || localSex;
  const uploadedModelUrl = assetUrl(props.modelPath, "garment-models");
  const templateUrl = garmentTemplatePath(props.category, props.size, sex);
  const [placement, setPlacement] = useState<ArtworkPlacement>("pattern");
  const version = useMemo(() => ({ sex, size: props.size, category: props.category, model: props.modelPath, front: props.frontImage, back: props.backImage, placement }), [sex, props.size, props.category, props.modelPath, props.frontImage, props.backImage, placement]);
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
  return <div className="garment-preview" role="group" aria-busy={readyVersion !== version} aria-label={uploadedModelUrl ? "Uploaded garment preview" : `${sex === "male" ? "Male" : "Female"} garment preview`}><div className="garment-stage"><PreviewBoundary key={`${props.frontImage}-${props.backImage}-${props.modelPath}-${props.category}-${props.size}-${sex}`}>
    {webgl===false ? <p style={{color:'white',padding:20}}>3D preview unavailable on this device. The 2D editor, artwork exports and size selection remain available.</p> : webgl===null ? <p style={{color:'white',padding:20}}>Checking 3D support…</p> : <Canvas frameloop="demand" shadows camera={props.straightOn ? straightCamera : previewCamera} dpr={[1, 1.5]} fallback={<p>3D requires WebGL. Size selection remains available.</p>}>
      <ambientLight intensity={0.7} />
      <hemisphereLight args={["#edf5ff", "#48515b", 1]} />
      <directionalLight position={[3, 5, 5]} intensity={2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2} shadow-bias={-0.00015} shadow-normalBias={0.004} shadow-radius={4} />
      <directionalLight position={[-4, 2, -3]} intensity={1.2} color="#d4e0eb" />
      <Suspense fallback={<Html center><span style={{ color: "white", whiteSpace: "nowrap" }}>Loading garment...</span></Html>}>
        <FrameModel preserveCameraOnResize={props.preserveCameraOnResize} identity={`${uploadedModelUrl || templateUrl}-${sex}-${props.size}-${resetVersion}`}><Center key={`${uploadedModelUrl || templateUrl}-${sex}-${props.size}`}>{uploadedModelUrl ? <Model url={uploadedModelUrl} frontImage={props.frontImage} backImage={props.backImage} /> : <TemplateModel {...props} url={templateUrl} sex={sex} placement={placement} />}</Center></FrameModel>
        <PreviewReady onReady={reportReady} />
      </Suspense>
      <OrbitControls ref={controls} makeDefault enabled={!props.placing} enablePan={false} minDistance={0.6} maxDistance={12} minPolarAngle={0.3} maxPolarAngle={Math.PI - 0.3} autoRotate={rotating} autoRotateSpeed={0.65} />
      <SurfaceDrop onPlace={props.onSurfacePlace}/>
      {props.atlasCanvas && <PreviewMetrics/>}
      <RotationFrames active={rotating} />
    </Canvas>}
  </PreviewBoundary></div>
    <div className="garment-controls" role="group" aria-label="3D preview controls">
      {(["Front", "Back", "Side"] as const).map(candidate => <button type="button" key={candidate} onClick={() => showView(candidate)}>{candidate}</button>)}
      <button type="button" onClick={() => setRotating(value => !value)} aria-pressed={rotating}>{rotating ? "Pause" : "Rotate"}</button>
      {props.atlasCanvas && <><button type="button" onClick={()=>{setRotating(false);const orbit=controls.current;if(orbit){orbit.object.position.copy(orbit.target).add(new Vector3(0,0,2.8));orbit.update();setResetVersion(value=>value+1);}}}>Reset view</button><button type="button" onClick={()=>{const orbit=controls.current;if(orbit){const direction=orbit.object.position.clone().sub(orbit.target).multiplyScalar(.8);orbit.object.position.copy(orbit.target).add(direction);orbit.update();}}}>Zoom in</button><button type="button" onClick={()=>{const orbit=controls.current;if(orbit){const direction=orbit.object.position.clone().sub(orbit.target).multiplyScalar(1.3);orbit.object.position.copy(orbit.target).add(direction);orbit.update();}}}>Zoom out</button></>}
      {!uploadedModelUrl && props.showSexControls !== false && <div className="preview-sex-selector" role="group" aria-label="Preview sex">
        <span>Sex</span>
        {(["male", "female"] as const).map(option => <button key={option} type="button" onClick={() => { setLocalSex(option); props.onSexChange?.(option); }} aria-pressed={sex === option}>{option === "male" ? "Male" : "Female"}</button>)}
      </div>}
      {!props.atlasCanvas && !props.atlasImage && !uploadedModelUrl && (props.frontImage || props.backImage) && <label className="preview-artwork-selector">Artwork
        <select aria-label="Artwork placement" value={placement} onChange={event => setPlacement(event.target.value as ArtworkPlacement)}>
          <option value="pattern">Fabric pattern</option>
          <option value="graphic">Front/back graphic</option>
          <option value="reference">Reference only</option>
        </select>
      </label>}
    </div>
    {!uploadedModelUrl && <span className="preview-fit-note">Provisional sizing · confirm fit with the shop</span>}
  </div>;
}
