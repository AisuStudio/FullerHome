"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import ShellStructure from "./ShellStructure";
import DoorAndInterior from "./DoorAndInterior";
import CarportStilts from "./CarportStilts";
import { useSimStore } from "@/lib/store";

/** slow, constant spin — just enough life for a static "hero" shot */
function SlowSpin({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.08;
  });
  return <group ref={ref}>{children}</group>;
}

/** Non-interactive render of the CURRENT configuration, always shown fully
 *  built — used as a visual anchor on pages other than the sim itself, so
 *  the building the visitor configured stays in view instead of resetting
 *  to a generic photo. No orbit controls; a slow auto-rotate stands in for
 *  interactivity. */
export default function BuildingHero() {
  const design = useSimStore((s) => s.design);
  const steps = useSimStore((s) => s.steps);

  return (
    <Canvas gl={{ antialias: true, alpha: true }}>
      {/* no OrbitControls here (non-interactive), so the target has to be
       *  set explicitly — otherwise the default camera aims at the ground
       *  origin instead of the building's mid-height, like the main scene's
       *  OrbitControls target does, and crops the top when zoomed in close */}
      <PerspectiveCamera
        makeDefault
        position={[7.5, 4.5, 7.5]}
        fov={46}
        onUpdate={(cam) => cam.lookAt(0, 1.95, 0)}
      />
      <ambientLight intensity={0.8} />
      <directionalLight position={[12, 18, 8]} intensity={1.3} />
      <hemisphereLight args={["#f4f2ea", "#b8b6ac", 0.6]} />

      <SlowSpin>
        <ShellStructure design={design} steps={steps} cursor={steps.length} showBlueprint={false} />
        <DoorAndInterior design={design} cursor={steps.length} steps={steps} exitDone />
        <CarportStilts design={design} />
      </SlowSpin>
    </Canvas>
  );
}
