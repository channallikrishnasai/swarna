// Lazy-loaded. Procedural geometry only: no textures, no HDR, no model files (keeps assets near zero).
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh, Group } from "three";

export interface Scene3DProps {
  grossWeightG: number; // display only: drives the plate depression
  netWeightG: number; // display only: drives the gold piece size
  offerRatio: number; // 0..1, offer as a share of gross value, drives the coin spin speed
}

function Scale({ grossWeightG }: { grossWeightG: number }) {
  const plate = useRef<Mesh>(null);
  const target = -Math.min(grossWeightG, 100) / 100 * 0.6;
  useFrame((_, dt) => {
    if (plate.current) plate.current.position.y += (target - plate.current.position.y) * Math.min(1, dt * 4);
  });
  return (
    <group position={[0, -0.6, 0]}>
      <mesh position={[0, -0.25, 0]}>
        <boxGeometry args={[1.6, 0.5, 1.2]} />
        <meshStandardMaterial color="#1c1917" roughness={0.8} />
      </mesh>
      <mesh ref={plate} position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.7, 0.7, 0.08, 40]} />
        <meshStandardMaterial color="#57534e" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0.9, 0.1, -0.5]}>
        <boxGeometry args={[0.35, 0.18, 0.02]} />
        <meshStandardMaterial color="#10b981" emissive="#065f46" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

function GoldPiece({ netWeightG, offerRatio }: { netWeightG: number; offerRatio: number }) {
  const group = useRef<Group>(null);
  const size = Math.max(0.25, Math.min(1.2, Math.cbrt(Math.max(netWeightG, 0.001)) * 0.35));
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * (0.4 + offerRatio * 1.2);
  });
  return (
    <group ref={group} position={[0, 0.5, 0]} scale={size}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1, 1, 0.22, 48]} />
        <meshStandardMaterial color="#d4af37" metalness={1} roughness={0.25} />
      </mesh>
    </group>
  );
}

export default function Scene3D({ grossWeightG, netWeightG, offerRatio }: Scene3DProps) {
  return (
    <div className="h-64 w-full overflow-hidden rounded-xl border border-stone-800 bg-stone-900" aria-label="3D view of the scale and gold piece (visual only)">
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.6, 4], fov: 40 }} gl={{ antialias: false, powerPreference: "low-power" }}>
        <hemisphereLight args={["#fef3c7", "#1c1917", 0.9]} />
        <directionalLight position={[3, 5, 2]} intensity={1.4} />
        <pointLight position={[-2, 2, 3]} intensity={0.8} color="#fde68a" />
        <Scale grossWeightG={grossWeightG} />
        <GoldPiece netWeightG={netWeightG} offerRatio={offerRatio} />
      </Canvas>
      <p className="px-3 pb-2 text-[11px] text-stone-500">3D is a visual aid. The numbers above are the ledger values.</p>
    </div>
  );
}
