"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshTransmissionMaterial } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function Sculpture() {
  const group = useRef<THREE.Group>(null);
  const knot = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    if (!group.current || !knot.current) return;
    group.current.rotation.y += delta * 0.075;
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, state.pointer.y * 0.16, 0.035);
    group.current.rotation.z = THREE.MathUtils.lerp(group.current.rotation.z, -state.pointer.x * 0.12, 0.035);
    knot.current.rotation.x += delta * 0.08;
  });
  return (
    <group ref={group}>
      <Float speed={1.1} rotationIntensity={0.16} floatIntensity={0.28}>
        <mesh ref={knot} scale={1.02}>
          <torusKnotGeometry args={[0.82, 0.22, 180, 28, 2, 3]} />
          <MeshTransmissionMaterial
            color="#bca1d2"
            transmission={0.42}
            thickness={0.7}
            roughness={0.16}
            metalness={0.58}
            chromaticAberration={0.035}
            anisotropy={0.18}
            distortion={0.12}
            distortionScale={0.22}
            temporalDistortion={0.08}
            backside
          />
        </mesh>
      </Float>
      <mesh rotation={[Math.PI / 2.4, 0.2, 0.3]} scale={1.58}>
        <torusGeometry args={[0.92, 0.008, 12, 180]} />
        <meshBasicMaterial color="#d9c2eb" transparent opacity={0.48} />
      </mesh>
      <mesh rotation={[0.3, 0.7, Math.PI / 2.8]} scale={1.78}>
        <torusGeometry args={[0.92, 0.004, 8, 180]} />
        <meshBasicMaterial color="#d4b88b" transparent opacity={0.5} />
      </mesh>
    </group>
  );
}

export default function AmbientSculpture() {
  return (
    <div className="ambient-sculpture" aria-hidden="true">
      <Canvas camera={{ position: [0, 0, 4.4], fov: 36 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}>
        <ambientLight intensity={1.15} />
        <directionalLight position={[3, 4, 4]} intensity={2.2} color="#fff1df" />
        <pointLight position={[-3, -2, 2]} intensity={2.1} color="#9b72c2" />
        <pointLight position={[2, -2, -2]} intensity={1.3} color="#d5b58b" />
        <Sculpture />
      </Canvas>
    </div>
  );
}
