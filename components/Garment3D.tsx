"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls, useTexture, useGLTF, Center, Bounds, Html, Line } from "@react-three/drei";
import { BufferGeometry, Float32BufferAttribute, DoubleSide, SRGBColorSpace, DataTexture, RGBAFormat, RepeatWrapping, Mesh, Material, Texture } from "three";
import type { OrbitControls as OrbitControlsInstance } from "three-stdlib";
import { Component, Suspense, createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { assetUrl } from "@/lib/assets";
import { garmentTemplatePath } from "@/lib/garment-assets";

const FabricContext = createContext<DataTexture | null>(null);
const FabricColorContext = createContext("#d6dfdf");

// A small repeating height map gives cloth a woven response without image downloads.
function weaveTexture() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const warp = Math.cos(x * Math.PI / 4), weft = Math.cos(y * Math.PI / 4);
    const height = Math.round(128 + 35 * warp + 35 * weft + 12 * warp * weft);
    const index = (y * size + x) * 4;
    pixels[index] = pixels[index + 1] = pixels[index + 2] = height; pixels[index + 3] = 255;
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping; texture.repeat.set(14, 14); texture.needsUpdate = true;
  return texture;
}

function ClothMaterial({ color }: { color?: string }) {
  const bump = useContext(FabricContext);
  const baseColor = useContext(FabricColorContext);
  return <meshStandardMaterial color={color || baseColor} roughness={0.93} bumpMap={bump} bumpScale={0.006} side={DoubleSide} />;
}

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p style={{ color: "white", padding: 20 }}>3D preview unavailable. You can still select a size and order using the artwork.</p> : this.props.children;
  }
}

// Elliptical fabric panels: narrower waist, rounded chest and a subtle folded hem.
function profile(t: number, dress: boolean) {
  const width = dress
    ? 0.72 + 0.52 * Math.pow(1 - t, 2) + 0.09 * Math.sin(t * Math.PI * 2)
    : 0.76 + 0.045 * Math.cos(t * Math.PI * 2) + 0.035 * t;
  return { width, depth: 0.27 + 0.09 * Math.sin(t * Math.PI), y: (t - 0.5) * (dress ? 3.1 : 2.15) };
}

function fabricFold(angle: number, t: number) {
  const hem = 0.016 * Math.sin(angle * 12 + t * 7) * Math.pow(1 - t, 2);
  const side = Math.pow(Math.abs(Math.sin(angle)), 6);
  const underarm = 0.018 * Math.sin(t * 36 + angle * 3) * Math.exp(-Math.pow((t - 0.68) / 0.16, 2));
  return hem + side * underarm;
}

function fabricGeometry(dress: boolean, patch = false, back = false, aspect = 1) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const columns = patch ? 32 : 64, rows = 40;
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    const height = dress ? 3.1 : 2.15;
    const patchWidth = Math.min(0.98, 0.62 * height * aspect);
    const patchHeight = patchWidth / Math.max(aspect, 0.1) / height;
    const t = patch ? 0.57 + (v - 0.5) * patchHeight : v;
    const p = profile(t, dress);
    for (let col = 0; col <= columns; col++) {
      const u = col / columns;
      const angle = patch ? Math.asin((u - 0.5) * patchWidth / p.width) + (back ? Math.PI : 0) : u * Math.PI * 2;
      const fold = fabricFold(angle, t);
      const offset = patch ? 0.006 : 0;
      const shoulderSlope = 0.16 * Math.abs(Math.sin(angle)) * Math.pow(t, 10);
      positions.push(Math.sin(angle) * (p.width + fold + offset), p.y - shoulderSlope, Math.cos(angle) * (p.depth + fold + offset));
      uvs.push(u, v);
      if (row < rows && col < columns) {
        const a = row * (columns + 1) + col, b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Fabric({ dress = false }: { dress?: boolean }) {
  const geometry = useMemo(() => fabricGeometry(dress), [dress]);
  const shoulders = useMemo(() => {
    const p = profile(1, dress), vertices: number[] = [], uvs: number[] = [], indices: number[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = i / 64 * Math.PI * 2;
      vertices.push(Math.sin(a) * p.width, p.y - 0.16 * Math.abs(Math.sin(a)), Math.cos(a) * p.depth);
      vertices.push(Math.sin(a) * 0.3, p.y + 0.025, Math.cos(a) * 0.216);
      uvs.push(i / 64, 0, i / 64, 0.15);
      if (i < 64) { const n = i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    }
    const result = new BufferGeometry();
    result.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    result.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    result.setIndex(indices); result.computeVertexNormals(); return result;
  }, [dress]);
  useEffect(() => () => { geometry.dispose(); shoulders.dispose(); }, [geometry, shoulders]);
  return <group>{[geometry, shoulders].map((panel, index) => <mesh key={index} geometry={panel} castShadow receiveShadow><ClothMaterial /></mesh>)}</group>;
}

function legArtworkGeometry(back: boolean, aspect: number) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const width = Math.min(0.48, 0.9 * aspect), height = width / Math.max(aspect, 0.1);
  for (let row = 0; row <= 24; row++) {
    const v = row / 24, y = 0.35 + (v - 0.5) * height;
    const radius = 0.24 + 0.16 * (y + 1.65) / 2.8;
    for (let col = 0; col <= 24; col++) {
      const u = col / 24, angle = Math.asin((u - 0.5) * width / radius) + (back ? Math.PI : 0);
      positions.push(0.37 + Math.sin(angle) * (radius + 0.006), y, Math.cos(angle) * (radius + 0.006)); uvs.push(u, v);
      if (row < 24 && col < 24) { const a = row * 25 + col; indices.push(a, a + 1, a + 25, a + 1, a + 26, a + 25); }
    }
  }
  const geometry = new BufferGeometry(); geometry.setAttribute("position", new Float32BufferAttribute(positions, 3)); geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

function Artwork({ url, back = false, dress = false, pants = false }: { url: string; back?: boolean; dress?: boolean; pants?: boolean }) {
  const bump = useContext(FabricContext);
  const source = useTexture(url);
  const texture = useMemo(() => { const copy = source.clone(); copy.colorSpace = SRGBColorSpace; copy.needsUpdate = true; return copy; }, [source]);
  const image = source.image as { width?: number; height?: number };
  const aspect = (image.width || 1) / (image.height || 1);
  const geometry = useMemo(() => pants ? legArtworkGeometry(back, aspect) : fabricGeometry(dress, true, back, aspect), [dress, back, aspect, pants]);
  useEffect(() => () => { texture.dispose(); geometry.dispose(); }, [texture, geometry]);
  return <mesh geometry={geometry} receiveShadow><meshStandardMaterial map={texture} bumpMap={bump} bumpScale={0.004} transparent roughness={0.92} side={DoubleSide} depthWrite={false} polygonOffset polygonOffsetFactor={-1} /></mesh>;
}

function Sleeve({ side, short }: { side: number; short: boolean }) {
  const { geometry, cuff } = useMemo(() => {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    const point = (t: number, angle: number): [number, number, number] => {
      const radius = 0.31 - (short ? 0.055 : 0.13) * t;
      const gather = short ? 0 : 0.012 * Math.sin(t * 42 + angle * 3) * Math.exp(-Math.pow((t - 0.58) / 0.2, 2));
      const cap = t < 0.14 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.14 - t) / 0.14, 2))) : 1;
      const r = (radius + gather) * cap;
      return [side * (0.72 + (short ? 0.51 : 0.48) * t + Math.cos(angle) * r * 0.94),
        0.79 + 0.12 * Math.pow(1 - t, 8) - (short ? 0.57 : 1.72) * t + Math.cos(angle) * r * (short ? 0.7 : 0.25),
        Math.sin(angle) * r + (short ? 0 : 0.045 * Math.sin(t * Math.PI))];
    };
    for (let row = 0; row <= 32; row++) for (let col = 0; col <= 32; col++) {
      positions.push(...point(row / 32, col / 32 * Math.PI * 2)); uvs.push(col / 32, row / 32);
      if (row < 32 && col < 32) {
        const a = row * 33 + col;
        if (side > 0) indices.push(a, a + 1, a + 33, a + 1, a + 34, a + 33);
        else indices.push(a, a + 33, a + 1, a + 1, a + 33, a + 34);
      }
    }
    const geometry = new BufferGeometry(); geometry.setAttribute("position", new Float32BufferAttribute(positions, 3)); geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
    return { geometry, cuff: Array.from({ length: 65 }, (_, i) => point(0.975, i / 64 * Math.PI * 2)) };
  }, [side, short]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <group><mesh geometry={geometry} castShadow receiveShadow><ClothMaterial /></mesh><Line points={cuff} color="#91a9ab" lineWidth={0.8} /></group>;
}

function Collar({ blazer = false }: { blazer?: boolean }) {
  const geometry = useMemo(() => {
    const vertices: number[] = [];
    for (const side of [-1, 1]) {
      const points = blazer
        ? [[0.18, 1.08, 0.22], [0.54, 0.81, 0.3], [0.15, 0.03, 0.37], [0.37, 0.66, 0.36]]
        : [[0.08, 1.12, 0.24], [0.39, 1.05, 0.24], [0.26, 0.75, 0.33], [0.12, 0.94, 0.32]];
      for (const index of [0, 1, 2, 0, 2, 3]) {
        const [x, y, z] = points[index]; vertices.push(x * side, y, z);
      }
    }
    const result = new BufferGeometry(); result.setAttribute("position", new Float32BufferAttribute(vertices, 3)); result.computeVertexNormals(); return result;
  }, [blazer]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} castShadow receiveShadow><ClothMaterial /></mesh>;
}

function PocketSeam({ x, y, width = 0.3, height = 0.3 }: { x: number; y: number; width?: number; height?: number }) {
  const points = useMemo(() => {
    const outline = [[x, y], [x, y - height * 0.85], [x + width / 2, y - height], [x + width, y - height * 0.85], [x + width, y], [x, y]];
    return outline.map(([px, py]) => {
      const p = profile(py / 2.15 + 0.5, false);
      const angle = Math.asin(px / p.width), fold = fabricFold(angle, py / 2.15 + 0.5);
      return [px, py, Math.cos(angle) * (p.depth + fold + 0.009)] as [number, number, number];
    });
  }, [x, y, width, height]);
  return <Line points={points} color="#81999d" lineWidth={0.8} />;
}

type View = "Front" | "Back" | "Side";

function Garment({ size, frontImage, backImage, category }: PreviewProps) {
  const dress = category === "Dress", pants = category === "Pants";
  const short = category === "T-Shirt" || category === "Polo";
  const width = { XS: 0.86, S: 0.93, M: 1, L: 1.07, XL: 1.14, XXL: 1.22 }[size] || 1;
  const weave = useMemo(() => weaveTexture(), []);
  useEffect(() => () => weave.dispose(), [weave]);
  const yoke = useMemo(() => Array.from({ length: 33 }, (_, i) => {
    const a = Math.PI * (0.65 + i / 32 * 0.7), t = 0.83, p = profile(t, false), fold = fabricFold(a, t);
    return [Math.sin(a) * (p.width + fold + 0.003), p.y, Math.cos(a) * (p.depth + fold + 0.003)] as [number, number, number];
  }), []);
  const hem = useMemo(() => Array.from({ length: 65 }, (_, i) => {
    const a = i / 64 * Math.PI * 2, t = 0.025, p = profile(t, dress);
    const fold = fabricFold(a, t);
    return [Math.sin(a) * (p.width + fold + 0.002), p.y, Math.cos(a) * (p.depth + fold + 0.002)] as [number, number, number];
  }), [dress]);
  const placket = useMemo(() => Array.from({ length: 32 }, (_, i) => {
    const t = (category === "Polo" ? 0.65 : 0.04) + i / 31 * (category === "Polo" ? 0.27 : 0.88), p = profile(t, false);
    return [0, p.y, p.depth + 0.013] as [number, number, number];
  }), [category]);
  return <FabricContext.Provider value={weave}><FabricColorContext.Provider value={category === "Blazer" ? "#6b7c88" : "#d6dfdf"}><group scale={[width, 1, 1]}>
    {pants ? <>
      {[-1, 1].map(side => <mesh key={side} position={[side * 0.37, -0.25, 0]} castShadow receiveShadow><cylinderGeometry args={[0.4, 0.24, 2.8, 32, 16, true]} /><meshStandardMaterial color="#8196a7" roughness={0.95} side={DoubleSide} /></mesh>)}
      <mesh position={[0, 1.12, 0]} scale={[1, 1, 0.55]} castShadow><cylinderGeometry args={[0.77, 0.78, 0.23, 48, 1, true]} /><meshStandardMaterial color="#667d90" roughness={0.95} side={DoubleSide} /></mesh>
      {frontImage && <Artwork url={frontImage} pants />}
      {backImage && <Artwork url={backImage} pants back />}
    </> : <>
      <Fabric dress={dress} />
      <Line points={hem} color="#95aaac" lineWidth={0.7} />
      {!dress && <><Sleeve side={-1} short={short} /><Sleeve side={1} short={short} /></>}
      <mesh position={[0, dress ? 1.55 : 1.075, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.72, 1]} castShadow>
        <torusGeometry args={[0.3, category === "T-Shirt" ? 0.035 : 0.07, 12, 48]} /><ClothMaterial />
      </mesh>
      {category !== "T-Shirt" && !dress && <Collar blazer={category === "Blazer"} />}
      {category !== "T-Shirt" && !dress && <Line points={placket} color="#9db2b4" lineWidth={1.5} />}
      {category === "Dress Shirt" && <><PocketSeam x={0.22} y={0.52} /><Line points={yoke} color="#91a9ab" lineWidth={0.8} /></>}
      {category === "Blazer" && <><PocketSeam x={0.3} y={0.5} width={0.24} height={0.12} /><PocketSeam x={-0.6} y={-0.37} width={0.4} height={0.15} /><PocketSeam x={0.2} y={-0.37} width={0.4} height={0.15} /></>}
      {category !== "T-Shirt" && !dress && (category === "Polo" ? [0.66, 0.44] : category === "Blazer" ? [-0.12, -0.48] : [0.66, 0.32, -0.02, -0.36, -0.7]).map(y => <mesh key={y} position={[0, y, profile(y / 2.15 + 0.5, false).depth + 0.025]} castShadow><sphereGeometry args={[0.028, 12, 8]} /><meshStandardMaterial color="#eee9da" roughness={0.6} /></mesh>)}
      {frontImage && <Artwork url={frontImage} dress={dress} />}
      {backImage && <Artwork url={backImage} back dress={dress} />}
    </>}
  </group></FabricColorContext.Provider></FabricContext.Provider>;
}

const EMPTY_ARTWORK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/8fJ7WQAAAABJRU5ErkJggg==";

function Model({ url, frontImage, backImage }: { url: string; frontImage?: string; backImage?: string }) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => scene.clone(true), [scene]);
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
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (!material) continue;
        const textured = material as Material & { map?: Texture | null; color?: { set: (value: string) => void } };
        textured.map = texture;
        textured.color?.set("#ffffff");
        textured.needsUpdate = true;
      }
    });
    return () => { front.dispose(); back.dispose(); };
  }, [model, mappedTextures]);
  return <primitive object={model} />;
}

type PreviewProps = { size: string; frontImage?: string; backImage?: string; modelPath?: string | null; category?: string };
const previewCamera = { position: [0, 0.9, 6.5] as [number, number, number], fov: 36 };

export default function Garment3D(props: PreviewProps) {
  const modelUrl = assetUrl(props.modelPath, "garment-models") || garmentTemplatePath(props.category, props.size);
  const [rotating, setRotating] = useState(false);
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
  return <div style={{ position: "relative", width: "100%", height: "100%", minHeight: 280 }}><PreviewBoundary key={`${props.frontImage}-${props.backImage}-${props.modelPath}`}>
    <Canvas shadows camera={previewCamera} dpr={[1, 1.5]} fallback={<p>3D requires WebGL. Size selection remains available.</p>}>
      <ambientLight intensity={0.65} />
      <hemisphereLight args={["#edf5ff", "#48515b", 1.3]} />
      <directionalLight position={[3, 5, 5]} intensity={2.8} castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={0.03} />
      <directionalLight position={[-4, 2, -3]} intensity={1.8} color="#b9d5e5" />
      <Suspense fallback={<Html center><span style={{ color: "white", whiteSpace: "nowrap" }}>Loading garment...</span></Html>}>
        <Bounds fit clip observe margin={1.12}><Center>{modelUrl ? <Model url={modelUrl} frontImage={props.frontImage} backImage={props.backImage} /> : <Garment {...props} />}</Center></Bounds>
      </Suspense>
      <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={2} maxDistance={12} minPolarAngle={0.3} maxPolarAngle={Math.PI - 0.3} autoRotate={rotating} autoRotateSpeed={0.65} />
    </Canvas>
    <div className="garment-controls" aria-label="3D preview controls">
      {(["Front", "Back", "Side"] as const).map(candidate => <button type="button" key={candidate} onClick={() => showView(candidate)}>{candidate}</button>)}
      <button type="button" onClick={() => setRotating(value => !value)} aria-pressed={rotating}>{rotating ? "Pause" : "Rotate"}</button>
    </div>
  </PreviewBoundary></div>;
}
