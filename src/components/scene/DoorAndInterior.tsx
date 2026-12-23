"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { useSimStore } from "@/lib/store";
import { LIBRARY_ELONGATION } from "@/lib/shell/generate";
import { ShellDesign, BuildStep } from "@/lib/shell/types";

// ---------------------------------------------------------------------------
// Real door (frame + glass leaf) in the door opening, plus interior: wood
// floor and warm light, visible through door and glass plates.
// ---------------------------------------------------------------------------

interface GlassPane {
  geo: THREE.BufferGeometry;
  mullionX: number;
  mullionH: number;
}

/** a single glazing pane whose top edge sits exactly on the shell's curved
 *  cut line at both its left and right edge (a trapezoid, not a rectangle)
 *  — adjacent panes then tile the curve as a smooth polygon instead of the
 *  stair-stepped rectangle silhouette a flat-topped box gives. */
function curvedPaneGeometry(
  xLeft: number,
  xRight: number,
  hLeft: number,
  hRight: number,
  depth: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(xLeft, 0);
  shape.lineTo(xRight, 0);
  shape.lineTo(xRight, hRight);
  shape.lineTo(xLeft, hLeft);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

interface DoorAndInteriorProps {
  /** override the live store (used by the static building-hero band on
   *  other pages, which always wants the FINISHED building regardless of
   *  the store's transient build-cursor/exit state) */
  design?: ShellDesign;
  cursor?: number;
  steps?: BuildStep[];
  exitDone?: boolean;
}

export default function DoorAndInterior({
  design: designProp,
  cursor: cursorProp,
  steps: stepsProp,
  exitDone: exitDoneProp,
}: DoorAndInteriorProps = {}) {
  const storeDesign = useSimStore((s) => s.design);
  const storeCursor = useSimStore((s) => s.cursor);
  const storeSteps = useSimStore((s) => s.steps);
  const storeExitDone = useSimStore((s) => s.exitDone);

  const design = designProp ?? storeDesign;
  const cursor = cursorProp ?? storeCursor;
  const steps = stepsProp ?? storeSteps;

  const doorInfo = useMemo(() => {
    const doorPlate = design.plates.find((p) => p.isDoor);
    if (!doorPlate) return null;
    // derive position from the ACTUAL door plate, not the requested angle or
    // a formula-based radius — the chosen plate can sit tens of degrees away
    // from config.doorAngle, and for an elongated shell (library) a fixed
    // radius fraction wouldn't match the true (non-circular) surface anyway
    const c = doorPlate.centroid;
    const angle = Math.atan2(c.x, c.z);
    const dist = Math.sqrt(c.x * c.x + c.z * c.z);
    const r = design.config.radius;
    return { angle, dist, r };
  }, [design]);

  // door frame + leaf install together with the door plate, after the robot
  // left. The shelter has NO door (its open front is the entrance) — interior
  // floor and light still render, only the portal block is skipped.
  const exitDone = exitDoneProp ?? storeExitDone;
  const showDoor = exitDone && doorInfo !== null;
  const showInterior = cursor > 0;
  const buildRatio = steps.length > 0 ? cursor / steps.length : 0;
  const glassFront = design.glassFront;
  const sideGlassFront = design.sideGlassFront;
  const slabY = design.floorSlabY;
  const r = design.config.radius;
  const yOff = -design.config.cutRatio * r;
  const elongation = design.config.houseType === "library" ? LIBRARY_ELONGATION : 1;

  const angle = doorInfo?.angle ?? 0;
  // vestibule straddles the shell surface (front face protrudes outside);
  // use the door plate's own measured distance, exact for any shell shape
  const doorDist = (doorInfo?.dist ?? r) * 1.04;
  // portal scales down for small shells so it never outsizes the building
  const shellHeight = r * (1 - design.config.cutRatio);
  const pw = Math.min(2.6, r * 1.05); // portal width — overlaps the opening rim
  const ph = Math.min(2.8, shellHeight - 0.25); // portal height
  const doorW = Math.min(1.15, pw - 0.6);
  const doorH = Math.min(2.15, ph - 0.35);
  const frameT = 0.09;

  // office: panorama panes cut to the circular front — each pane's left/right
  // top corners sit exactly on the curve, so the row of panes reads as a true
  // arc instead of a rectangular staircase.
  const officePanes = useMemo<GlassPane[] | null>(() => {
    if (!glassFront) return null;
    const rc = glassFront.rc;
    const w = 0.65;
    const n = Math.floor((rc * 2) / w);
    const heightAt = (x: number) => {
      const h2 = rc * rc - x * x;
      return h2 > 0.05 ? Math.sqrt(h2) + yOff : null;
    };
    const panes: GlassPane[] = [];
    for (let i = 0; i < n; i++) {
      const cellLeft = -rc + i * w;
      const cellRight = cellLeft + w;
      const paneLeft = cellLeft + 0.035;
      const paneRight = cellRight - 0.035;
      const hLeft = heightAt(paneLeft);
      const hRight = heightAt(paneRight);
      if (hLeft === null || hRight === null) continue;
      panes.push({
        geo: curvedPaneGeometry(paneLeft, paneRight, hLeft, hRight, 0.05),
        mullionX: cellRight,
        mullionH: Math.max(0.1, heightAt(cellRight) ?? 0.1),
      });
    }
    return panes;
  }, [glassFront, yOff]);

  // library: same treatment for the long-side panorama window, following the
  // elongated ellipse boundary instead of a plain circle.
  const libraryPanes = useMemo<GlassPane[] | null>(() => {
    if (!sideGlassFront) return null;
    const rc = sideGlassFront.rc;
    const halfLen = rc * elongation;
    const w = 0.7;
    const n = Math.floor((halfLen * 2) / w);
    const heightAt = (x: number) => {
      const frac = 1 - (x / halfLen) ** 2;
      return frac > 0.02 ? rc * Math.sqrt(frac) + yOff : null;
    };
    const panes: GlassPane[] = [];
    for (let i = 0; i < n; i++) {
      const cellLeft = -halfLen + i * w;
      const cellRight = cellLeft + w;
      const paneLeft = cellLeft + 0.04;
      const paneRight = cellRight - 0.04;
      const hLeft = heightAt(paneLeft);
      const hRight = heightAt(paneRight);
      if (hLeft === null || hRight === null) continue;
      panes.push({
        geo: curvedPaneGeometry(paneLeft, paneRight, hLeft, hRight, 0.05),
        mullionX: cellRight,
        mullionH: Math.max(0.1, heightAt(cellRight) ?? 0.1),
      });
    }
    return panes;
  }, [sideGlassFront, yOff, elongation]);

  return (
    <group>
      {/* interior: wood floor (stretched along Z for the elongated library plan) */}
      {showInterior && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[1, elongation, 1]}
          position={[0, 0.02, 0]}
          receiveShadow
        >
          <circleGeometry args={[r * 0.9, 48]} />
          <meshStandardMaterial color="#c4a066" roughness={0.65} />
        </mesh>
      )}

      {/* interior: warm light, grows with the build */}
      {showInterior && (
        <pointLight
          position={[0, 2.2, 0]}
          intensity={Math.min(1.2, (cursor / Math.max(1, steps.length)) * 1.6)}
          distance={r * 2.4}
          color="#ffc888"
        />
      )}

      {/* panorama: mullioned glass facade cut to the circular front — each
          pane's top corners sit on the curve, so the row reads as a true
          arc (installed near end of shell) */}
      {glassFront && buildRatio > 0.75 && officePanes && (
        <group position={[0, 0, glassFront.dist]}>
          {officePanes.map((p, i) => (
            <group key={i}>
              <mesh geometry={p.geo} castShadow>
                <meshPhysicalMaterial
                  color="#cfe4f0"
                  transparent
                  opacity={0.35}
                  roughness={0.05}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {/* mullion */}
              <mesh position={[p.mullionX, (p.mullionH * 0.97) / 2, 0]} castShadow>
                <boxGeometry args={[0.07, p.mullionH * 0.97, 0.09]} />
                <meshStandardMaterial color="#4a3a22" roughness={0.7} />
              </mesh>
            </group>
          ))}
          {/* base sill */}
          <mesh position={[0, 0.05, 0]} receiveShadow>
            <boxGeometry args={[glassFront.rc * 2 + 0.2, 0.1, 0.25]} />
            <meshStandardMaterial color="#4a3a22" roughness={0.7} />
          </mesh>
        </group>
      )}

      {/* library: long-side panorama window (elongated semi-ellipse — the
          "Fensterfront an der langen Seite" giving a view out from the
          reading room, mirroring the office's straight glass front on the X
          axis instead of Z, with mullions running along the long Z side) */}
      {sideGlassFront && buildRatio > 0.75 && libraryPanes && (
        <group position={[sideGlassFront.dist, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          {libraryPanes.map((p, i) => (
            <group key={i}>
              <mesh geometry={p.geo} castShadow>
                <meshPhysicalMaterial
                  color="#cfe4f0"
                  transparent
                  opacity={0.32}
                  roughness={0.05}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh position={[p.mullionX, (p.mullionH * 0.97) / 2, 0]} castShadow>
                <boxGeometry args={[0.07, p.mullionH * 0.97, 0.09]} />
                <meshStandardMaterial color="#4a3a22" roughness={0.7} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.05, 0]} receiveShadow>
            <boxGeometry args={[sideGlassFront.rc * elongation * 2 + 0.2, 0.1, 0.25]} />
            <meshStandardMaterial color="#4a3a22" roughness={0.7} />
          </mesh>
        </group>
      )}

      {/* library: second-floor slab + stairs, prefab modules lowered in
          through the still-open crown — visualized as staged appearance with
          build progress; whole assembly stretched along Z with the elongated
          plan */}
      {slabY !== undefined && buildRatio > 0.55 && (() => {
        const r2sq = r * r - (slabY - yOff) * (slabY - yOff);
        if (r2sq <= 1) return null;
        const r2 = Math.sqrt(r2sq) * 0.92;
        // stairs get installed step by step between 55% and 80% build progress
        const stairProgress = Math.min(1, Math.max(0, (buildRatio - 0.55) / 0.25));
        const visibleSteps = Math.floor(stairProgress * 10);
        return (
          <group position={[0, slabY, 0]} scale={[1, 1, elongation]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow castShadow>
              <ringGeometry args={[1.1, r2, 48]} />
              <meshStandardMaterial color="#c4a066" roughness={0.65} side={THREE.DoubleSide} />
            </mesh>
            {/* slab edge */}
            <mesh position={[0, -0.09, 0]}>
              <cylinderGeometry args={[r2, r2, 0.18, 48, 1, true]} />
              <meshStandardMaterial color="#8a6a3a" roughness={0.8} side={THREE.DoubleSide} />
            </mesh>
            {/* spiral stair: prefab module, steps appear with progress */}
            {visibleSteps > 0 && (
              <mesh position={[0, -slabY / 2, 0]} castShadow>
                <cylinderGeometry args={[0.09, 0.09, slabY, 10]} />
                <meshStandardMaterial color="#2c2c2c" metalness={0.7} roughness={0.3} />
              </mesh>
            )}
            {Array.from({ length: visibleSteps }).map((_, i) => (
              <mesh
                key={i}
                position={[
                  Math.sin(i * 0.62) * 0.55,
                  -slabY + (i + 1) * (slabY / 11),
                  Math.cos(i * 0.62) * 0.55,
                ]}
                rotation-y={i * 0.62}
                castShadow
              >
                <boxGeometry args={[0.85, 0.05, 0.3]} />
                <meshStandardMaterial color="#c4a066" roughness={0.65} />
              </mesh>
            ))}
          </group>
        );
      })()}

      {/* straight portal vestibule (dormer) — installed from outside after the
          robot has exited; covers the two-plate-high opening */}
      {showDoor && (
        <group
          position={[Math.sin(angle) * doorDist, 0, Math.cos(angle) * doorDist]}
          rotation={[0, angle, 0]}
        >
          {(() => {
            const pd = 1.1; // depth, straddling the shell surface
            const post = 0.14;
            const wood = <meshStandardMaterial color="#6B4A26" roughness={0.7} />;
            const glass = (
              <meshPhysicalMaterial
                color="#cfe4f0"
                transparent
                opacity={0.38}
                roughness={0.05}
                side={THREE.DoubleSide}
              />
            );
            return (
              <>
                {/* corner posts */}
                {[-pw / 2, pw / 2].map((x) =>
                  [-pd / 2, pd / 2].map((z) => (
                    <mesh key={`${x},${z}`} position={[x, ph / 2, z]} castShadow>
                      <boxGeometry args={[post, ph, post]} />
                      {wood}
                    </mesh>
                  ))
                )}
                {/* flat roof */}
                <mesh position={[0, ph + 0.05, 0]} castShadow>
                  <boxGeometry args={[pw + 0.3, 0.12, pd + 0.3]} />
                  {wood}
                </mesh>
                {/* side glass walls */}
                {[-pw / 2, pw / 2].map((x) => (
                  <mesh key={x} position={[x, ph / 2, 0]} castShadow>
                    <boxGeometry args={[0.05, ph - 0.1, pd - post]} />
                    {glass}
                  </mesh>
                ))}
                {/* front face: sidelights + door frame */}
                {[-1, 1].map((s) => (
                  <mesh
                    key={s}
                    position={[s * (pw / 4 + doorW / 4), ph / 2, pd / 2]}
                    castShadow
                  >
                    <boxGeometry args={[pw / 2 - doorW / 2 - post, ph - 0.1, 0.05]} />
                    {glass}
                  </mesh>
                ))}
                {/* transom above the door */}
                <mesh position={[0, doorH + (ph - doorH) / 2, pd / 2]} castShadow>
                  <boxGeometry args={[doorW, ph - doorH - 0.1, 0.05]} />
                  {glass}
                </mesh>
                {/* door frame posts + lintel */}
                {[-doorW / 2, doorW / 2].map((x) => (
                  <mesh key={x} position={[x, doorH / 2, pd / 2]} castShadow>
                    <boxGeometry args={[frameT, doorH, frameT * 1.8]} />
                    {wood}
                  </mesh>
                ))}
                <mesh position={[0, doorH + frameT / 2, pd / 2]} castShadow>
                  <boxGeometry args={[doorW + frameT, frameT, frameT * 1.8]} />
                  {wood}
                </mesh>
                {/* glass door leaf, ajar */}
                <group
                  position={[-doorW / 2 + frameT / 2, 0, pd / 2]}
                  rotation={[0, -0.5, 0]}
                >
                  <mesh position={[(doorW - frameT) / 2, doorH / 2, 0]} castShadow>
                    <boxGeometry args={[doorW - frameT, doorH - 0.04, 0.05]} />
                    {glass}
                  </mesh>
                  <mesh position={[doorW - frameT - 0.12, doorH * 0.48, 0.06]}>
                    <boxGeometry args={[0.04, 0.22, 0.03]} />
                    <meshStandardMaterial color="#222" metalness={0.9} roughness={0.2} />
                  </mesh>
                </group>
                {/* threshold */}
                <mesh position={[0, 0.02, pd / 2]} receiveShadow>
                  <boxGeometry args={[pw, 0.05, 0.6]} />
                  <meshStandardMaterial color="#8a6a3a" roughness={0.8} />
                </mesh>
              </>
            );
          })()}
        </group>
      )}
    </group>
  );
}
