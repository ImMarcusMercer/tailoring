"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls, useTexture, useGLTF, Center } from "@react-three/drei";
import { DoubleSide } from "three";
import { Component, Suspense, type ReactNode } from "react";
import { assetUrl } from "@/lib/assets";

class PreviewBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p style={{ color: "white", padding: 20 }}>
        3D preview unavailable. You can still select a size and order using the
        artwork.
      </p>
    ) : (
      this.props.children
    );
  }
}
function Model({ url, size }: { url: string; size: string }) {
  const { scene } = useGLTF(url);
  return (
    <Center>
      <primitive
        object={scene.clone()}
        scale={sizeScale[size] || sizeScale.M}
      />
    </Center>
  );
}

const sizeScale: Record<string, [number, number, number]> = {
  XS: [0.82, 0.9, 0.84],
  S: [0.9, 0.95, 0.9],
  M: [1, 1, 1],
  L: [1.08, 1.04, 1.06],
  XL: [1.17, 1.08, 1.12],
  XXL: [1.28, 1.12, 1.18],
};

function ArtworkPlane({ url, back = false }: { url: string; back?: boolean }) {
  const texture = useTexture(url);
  return (
    <mesh
      position={[0, 0.1, back ? -0.272 : 0.272]}
      rotation={[0, back ? Math.PI : 0, 0]}
    >
      <planeGeometry args={[1.08, 1.35]} />
      <meshBasicMaterial
        map={texture}
        transparent
        side={DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

function Garment({
  size,
  frontImage,
  backImage,
  category,
}: {
  size: string;
  frontImage?: string;
  backImage?: string;
  category?: string;
}) {
  const scale = sizeScale[size] || sizeScale.M;
  if (category === "Pants")
    return (
      <group scale={scale}>
        {[-0.44, 0.44].map((x) => (
          <mesh key={x} position={[x, -0.2, 0]}>
            <boxGeometry args={[0.78, 2.8, 0.5]} />
            <meshStandardMaterial color="#a8b0bc" />
          </mesh>
        ))}
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[1.7, 0.4, 0.52]} />
          <meshStandardMaterial color="#8892a1" />
        </mesh>
        {frontImage && <ArtworkPlane url={frontImage} />}
        {backImage && <ArtworkPlane url={backImage} back />}
      </group>
    );
  if (category === "Dress")
    return (
      <group scale={scale}>
        <mesh position={[0, -0.6, 0]}>
          <cylinderGeometry args={[0.65, 1.25, 2, 32]} />
          <meshStandardMaterial color="#d9dde2" />
        </mesh>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[1.3, 1.1, 0.52]} />
          <meshStandardMaterial color="#d9dde2" />
        </mesh>
        {frontImage && <ArtworkPlane url={frontImage} />}
        {backImage && <ArtworkPlane url={backImage} back />}
      </group>
    );
  return (
    <group scale={scale} rotation={[0, -0.2, 0]}>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[1.6, 2.25, 0.52]} />
        <meshStandardMaterial
          color="#d9dde2"
          roughness={0.72}
          metalness={0.02}
        />
      </mesh>
      <mesh position={[-1.05, 0.55, 0]} rotation={[0, 0, -0.42]}>
        <capsuleGeometry args={[0.32, 1.35, 8, 16]} />
        <meshStandardMaterial color="#d9dde2" roughness={0.72} />
      </mesh>
      <mesh position={[1.05, 0.55, 0]} rotation={[0, 0, 0.42]}>
        <capsuleGeometry args={[0.32, 1.35, 8, 16]} />
        <meshStandardMaterial color="#d9dde2" roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.33, 0.18]} rotation={[1.1, 0, 0]}>
        <torusGeometry args={[0.36, 0.08, 10, 32, Math.PI * 1.65]} />
        <meshStandardMaterial color="#9fa7b0" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.08, 0.275]}>
        <boxGeometry args={[0.05, 1.75, 0.02]} />
        <meshStandardMaterial color="#8f98a2" />
      </mesh>
      {[0.55, 0.18, -0.19, -0.56].map((y) => (
        <mesh key={y} position={[0, y, 0.31]}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshStandardMaterial color="#727b85" />
        </mesh>
      ))}
      {frontImage ? <ArtworkPlane url={frontImage} /> : null}
      {backImage ? <ArtworkPlane url={backImage} back /> : null}
    </group>
  );
}

export default function Garment3D({
  size,
  frontImage,
  backImage,
  modelPath,
  category,
}: {
  size: string;
  frontImage?: string;
  backImage?: string;
  modelPath?: string | null;
  category?: string;
}) {
  const modelUrl = assetUrl(modelPath, "garment-models");
  return (
    <PreviewBoundary key={`${frontImage}-${backImage}-${modelPath}`}>
      <Canvas
        camera={{ position: [0, 0.1, 6.2], fov: 34 }}
        dpr={[1, 1.5]}
        fallback={<p>3D requires WebGL. Size selection remains available.</p>}
      >
        <ambientLight intensity={1.6} />
        <directionalLight position={[4, 5, 6]} intensity={2.4} />
        <directionalLight position={[-3, 2, -4]} intensity={0.8} />
        <Suspense fallback={null}>
          {modelUrl ? (
            <Model url={modelUrl} size={size} />
          ) : (
            <Garment
              size={size}
              frontImage={frontImage}
              backImage={backImage}
              category={category}
            />
          )}
        </Suspense>
        <OrbitControls
          enablePan={false}
          minDistance={4.6}
          maxDistance={8}
          autoRotate
          autoRotateSpeed={0.75}
        />
      </Canvas>
    </PreviewBoundary>
  );
}
