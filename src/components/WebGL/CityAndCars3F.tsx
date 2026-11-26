import React, { useEffect, useMemo, useRef } from 'react';

import { RoundedBox, Stars } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  CanvasTexture,
  type Group,
  MathUtils,
  type Mesh,
  type MeshBasicMaterial,
  RepeatWrapping,
} from 'three';

import { fromLinearIndex } from '../../utils/pathfinding';
import { NODE_TARGET_HEIGHT, type ThemePalette } from '../../utils/themes';

import { type AlgorithmId, BoardNodeState } from '../Board/type';

import { type ComparisonPathOverlay, TILE_STEP } from './Grid3F';

function cellToWorldXZ(
  row: number,
  col: number,
  rows: number,
  cols: number,
): [number, number] {
  const x = (col - (cols - 1) / 2) * TILE_STEP;
  const z = (row - (rows - 1) / 2) * TILE_STEP;
  return [x, z];
}

// Subtle lane offsets matching Grid3F so racing cars stay in their algorithm's lane
const ALGO_LANE_OFFSETS: Record<
  AlgorithmId,
  { dx: number; dz: number; dy: number }
> = {
  astar: { dx: 0, dz: 0, dy: 0.075 },
  dijkstra: { dx: -0.14, dz: -0.14, dy: 0.055 },
  bfs: { dx: 0.14, dz: -0.14, dy: 0.05 },
  greedy: { dx: -0.14, dz: 0.14, dy: 0.065 },
  bidirectional: { dx: 0.14, dz: 0.14, dy: 0.06 },
  dfs: { dx: 0, dz: 0.21, dy: 0.045 },
  jps: { dx: -0.08, dz: 0.08, dy: 0.082 },
  'theta-star': { dx: 0, dz: 0, dy: 0.095 },
  'bi-astar': { dx: 0.08, dz: -0.08, dy: 0.078 },
  'weighted-astar': { dx: -0.18, dz: 0, dy: 0.068 },
  'hpa-star': { dx: 0.18, dz: 0, dy: 0.062 },
  'duan-mao': { dx: 0, dz: -0.18, dy: 0.088 },
};

const cpBadgeTextureCache = new Map<string, CanvasTexture>();

function getCheckpointBadgeTexture(cpNumber: number): CanvasTexture {
  const key = `CP-${cpNumber}`;
  const cached = cpBadgeTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#083344';
    ctx.beginPath();
    ctx.roundRect(14, 28, 100, 72, 22);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#22d3ee';
    ctx.stroke();

    ctx.fillStyle = '#ecfeff';
    ctx.font = '800 36px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`CP ${cpNumber}`, 64, 65);
  }
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  cpBadgeTextureCache.set(key, tex);
  return tex;
}

const buildingFacadeCache = new Map<number, CanvasTexture>();

/**
 * Generates procedural glowing night-city window grid textures (4 distinct color palettes)
 */
function getBuildingWindowTexture(variant: number): CanvasTexture {
  const v = variant % 4;
  const cached = buildingFacadeCache.get(v);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep architectural glass facade base
    ctx.fillStyle = '#0d1322';
    ctx.fillRect(0, 0, 128, 256);

    const palettes = [
      ['#fde047', '#38bdf8', '#fef08a', '#1e293b'], // Cyber gold & cyan
      ['#f472b6', '#38bdf8', '#e879f9', '#1e293b'], // Neon synthwave magenta & blue
      ['#fef08a', '#fb923c', '#ffffff', '#1e293b'], // Warm downtown financial tower
      ['#34d399', '#38bdf8', '#a7f3d0', '#1e293b'], // Emerald tech headquarters
    ];
    const pal = palettes[v];

    const cols = 6;
    const rows = 14;
    const padX = 6;
    const padY = 6;
    const cellW = (128 - padX * 2) / cols;
    const cellH = (256 - padY * 2) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = ((r * 37 + c * 17 + v * 53) * 2654435761) >>> 0;
        const isLit = hash % 100 < 58;
        ctx.fillStyle = isLit ? pal[hash % 3] : '#141c2f';
        ctx.fillRect(
          padX + c * cellW + 2,
          padY + r * cellH + 2,
          cellW - 4,
          cellH - 5,
        );
      }
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  buildingFacadeCache.set(v, tex);
  return tex;
}

/**
 * Miniature 3D Mini Motorways Car Mesh (built from compound 3D primitives — zero Blender files needed!)
 */
const MiniCarMesh: React.FC<{ color: string; isNight: boolean }> = ({
  color,
  isNight,
}) => {
  return (
    <group>
      {/* Lower Painted Car Chassis */}
      <RoundedBox
        args={[0.24, 0.11, 0.42]}
        position={[0, 0.075, 0]}
        radius={0.035}
        smoothness={2}
        castShadow
      >
        <meshStandardMaterial
          color={color}
          roughness={0.3}
          metalness={0.15}
          toneMapped={false}
        />
      </RoundedBox>

      {/* Upper Cabin / Windshield Roof */}
      <RoundedBox
        args={[0.19, 0.085, 0.22]}
        position={[0, 0.155, -0.02]}
        radius={0.025}
        smoothness={2}
      >
        <meshStandardMaterial
          color={isNight ? '#1e293b' : '#ffffff'}
          roughness={0.2}
          metalness={0.3}
        />
      </RoundedBox>

      {/* 2 Glowing Front Headlights (+Z is forward direction) */}
      <mesh position={[-0.075, 0.08, 0.215]}>
        <boxGeometry args={[0.045, 0.035, 0.02]} />
        <meshBasicMaterial color='#fef08a' toneMapped={false} />
      </mesh>
      <mesh position={[0.075, 0.08, 0.215]}>
        <boxGeometry args={[0.045, 0.035, 0.02]} />
        <meshBasicMaterial color='#fef08a' toneMapped={false} />
      </mesh>

      {/* 2 Glowing Rear Red Taillights (-Z is rear) */}
      <mesh position={[-0.075, 0.08, -0.215]}>
        <boxGeometry args={[0.045, 0.03, 0.02]} />
        <meshBasicMaterial color='#ff2a55' toneMapped={false} />
      </mesh>
      <mesh position={[0.075, 0.08, -0.215]}>
        <boxGeometry args={[0.045, 0.03, 0.02]} />
        <meshBasicMaterial color='#ff2a55' toneMapped={false} />
      </mesh>
    </group>
  );
};

export interface CityAndCars3FProps {
  rows: number;
  cols: number;
  walls: ReadonlySet<number>;
  checkpoints: readonly [number, number][];
  checkpointBurstTrigger: { cpNumber: number; nonce: number } | null;
  trackedPath: readonly number[];
  comparisonPaths?: readonly ComparisonPathOverlay[];
  isTargetReached: boolean;
  theme: ThemePalette;
}

export const CityAndCars3F: React.FC<CityAndCars3FProps> = ({
  rows,
  cols,
  walls,
  checkpoints,
  checkpointBurstTrigger,
  trackedPath,
  comparisonPaths,
  isTargetReached,
  theme,
}) => {
  const isNightCity = Boolean(theme.isNightCity);

  // Checkpoint 3D beacon refs & per-checkpoint coin-jump animation state
  const cpGroupRefs = useRef<(Group | null)[]>([]);
  const cpShockwaveRefs = useRef<(Mesh | null)[]>([]);
  const cpShockwaveMatRefs = useRef<(MeshBasicMaterial | null)[]>([]);
  const cpBurstElapsedRef = useRef<Float32Array>(new Float32Array(32).fill(-1));

  useEffect(() => {
    if (!checkpointBurstTrigger || checkpointBurstTrigger.cpNumber <= 0) return;
    const idx = checkpointBurstTrigger.cpNumber - 1;
    if (idx >= 0 && idx < cpBurstElapsedRef.current.length) {
      cpBurstElapsedRef.current[idx] = 0;
    }
  }, [checkpointBurstTrigger]);

  // Precompute active car routes (either 3 commuter cars on the single route, or 6 algorithm race cars!)
  const carSpecs = useMemo(() => {
    const isMultiRace = Boolean(comparisonPaths && comparisonPaths.length > 1);

    if (isMultiRace && comparisonPaths) {
      return comparisonPaths
        .filter((cp) => cp.pathIndices.length >= 2)
        .map((cp) => {
          const lane = ALGO_LANE_OFFSETS[cp.algorithm] ?? {
            dx: 0,
            dz: 0,
            dy: 0.05,
          };
          const worldPts = cp.pathIndices.map((cellIdx, i) => {
            const [r, c] = fromLinearIndex(cellIdx, cols);
            const [x, z] = cellToWorldXZ(r, c, rows, cols);
            const isEnd = i === 0 || i === cp.pathIndices.length - 1;
            return [
              x + (isEnd ? 0 : lane.dx),
              NODE_TARGET_HEIGHT[BoardNodeState.Path] + 0.02,
              z + (isEnd ? 0 : lane.dz),
            ] as const;
          });
          return {
            id: `race-${cp.algorithm}`,
            color: cp.color,
            points: worldPts,
            phaseOffset: 0,
            isRaceMode: true,
          };
        });
    }

    if (isTargetReached && trackedPath.length >= 2) {
      const worldPts = trackedPath.map((cellIdx) => {
        const [r, c] = fromLinearIndex(cellIdx, cols);
        const [x, z] = cellToWorldXZ(r, c, rows, cols);
        return [
          x,
          NODE_TARGET_HEIGHT[BoardNodeState.Path] + 0.02,
          z,
        ] as const;
      });

      const carCount = Math.min(
        4,
        Math.max(1, Math.floor(trackedPath.length / 4)),
      );
      const commuterColors = ['#3563e9', '#ff8533', '#10b981', '#f59e0b'];

      return Array.from({ length: carCount }, (_, cIdx) => ({
        id: `commuter-${cIdx}`,
        color: commuterColors[cIdx % commuterColors.length],
        points: worldPts,
        phaseOffset: cIdx / carCount,
        isRaceMode: false,
      }));
    }

    return [];
  }, [comparisonPaths, isTargetReached, trackedPath, rows, cols]);

  const carGroupRefs = useRef<(Group | null)[]>([]);
  const raceClockRef = useRef<number>(0);

  // Reset race clock when carSpecs change
  useEffect(() => {
    raceClockRef.current = 0;
  }, [carSpecs]);

  // Longest path length among active car routes (so race cars all reset together after the longest route finishes)
  const maxCarSegments = useMemo(() => {
    let maxSeg = 1;
    for (const spec of carSpecs) {
      const segs = Math.max(1, spec.points.length - 1);
      if (segs > maxSeg) maxSeg = segs;
    }
    return maxSeg;
  }, [carSpecs]);

  // Animate Checkpoints and 3D Cars every frame
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.getElapsedTime();

    // 1. Animate Sequential Checkpoint Beacons & Coin-Pickup Jumps
    checkpoints.forEach(([r, c], idx) => {
      const grp = cpGroupRefs.current[idx];
      if (!grp) return;
      const [wx, wz] = cellToWorldXZ(r, c, rows, cols);

      let jumpY = Math.sin(t * 3.5 + idx) * 0.06;
      let spinRate = 1.8;
      let scaleVal = 1.0;

      const burstTime = cpBurstElapsedRef.current[idx];
      if (burstTime >= 0) {
        const nextBurst = burstTime + dt;
        cpBurstElapsedRef.current[idx] = nextBurst > 1.25 ? -1 : nextBurst;

        if (nextBurst < 0.65) {
          const p = nextBurst / 0.65;
          jumpY = Math.sin(p * Math.PI) * 1.35;
          scaleVal = 1 + Math.sin(p * Math.PI) * 0.35;
        } else if (nextBurst < 1.05) {
          const p = (nextBurst - 0.65) / 0.4;
          jumpY = Math.sin(p * Math.PI) * 0.42;
        }
        const decay = Math.max(0, 1 - nextBurst / 1.25);
        spinRate = 1.8 + decay * decay * 24.0;

        // Expanding cyan shockwave ring around the checkpoint
        const sw = cpShockwaveRefs.current[idx];
        const swMat = cpShockwaveMatRefs.current[idx];
        if (sw && swMat) {
          const p = Math.min(1, nextBurst / 1.1);
          const rad = 0.3 + (1 - Math.pow(1 - p, 3)) * 2.1;
          sw.visible = true;
          sw.position.set(wx, 0.28, wz);
          sw.scale.set(rad, rad, 1);
          swMat.opacity = (1 - p) * 0.85;
        }
      } else {
        const sw = cpShockwaveRefs.current[idx];
        if (sw) sw.visible = false;
      }

      grp.position.set(wx, 0.72 + jumpY, wz);
      grp.rotation.y += spinRate * dt;
      grp.scale.setScalar(scaleVal);
    });

    // 2. Animate 3D Mini Motorways Commuter & Race Cars along Tracked Highway Splines
    if (carSpecs.length > 0) {
      const speedTilesPerSec = 5.6;
      raceClockRef.current += dt * speedTilesPerSec;

      carSpecs.forEach((spec, idx) => {
        const carGrp = carGroupRefs.current[idx];
        if (!carGrp || spec.points.length < 2) return;

        const segCount = spec.points.length - 1;
        let distanceAlong: number;

        if (spec.isRaceMode) {
          // All race cars start at 0 simultaneously and travel at identical speed (tiles/sec)!
          const cycleTiles = maxCarSegments + 7; // +7 tiles pause at finish line before next race lap
          const lapDist = raceClockRef.current % cycleTiles;
          distanceAlong = Math.min(segCount, lapDist);
        } else {
          // Commuter traffic loops continuously with evenly spaced phase offsets
          const rawPos =
            (raceClockRef.current + spec.phaseOffset * segCount) % segCount;
          distanceAlong = rawPos;
        }

        const segIdx = Math.min(
          segCount - 1,
          Math.max(0, Math.floor(distanceAlong)),
        );
        const frac = distanceAlong - segIdx;

        const p0 = spec.points[segIdx];
        const p1 = spec.points[segIdx + 1];

        const cx = MathUtils.lerp(p0[0], p1[0], frac);
        const cy = MathUtils.lerp(p0[1], p1[1], frac);
        const cz = MathUtils.lerp(p0[2], p1[2], frac);

        // Engine vibration micro-bob
        const bob =
          distanceAlong < segCount
            ? Math.sin(raceClockRef.current * 14 + idx) * 0.008
            : 0;
        carGrp.position.set(cx, cy + bob, cz);

        // Smooth heading rotation along current road segment
        const dx = p1[0] - p0[0];
        const dz = p1[2] - p0[2];
        if (Math.abs(dx) > 0.0001 || Math.abs(dz) > 0.0001) {
          const targetYaw = Math.atan2(dx, dz);
          // Shortest angular interpolation so turning corners looks buttery smooth
          const currentYaw = carGrp.rotation.y;
          const diff =
            ((targetYaw - currentYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          carGrp.rotation.y = currentYaw + diff * Math.min(1, dt * 20);
        }
      });
    }
  });

  // Procedural 3D Skyscrapers for "Night City" Theme (4 Building Archetypes spawned on Wall tiles)
  const nightCityBuildings = useMemo(() => {
    if (!isNightCity || walls.size === 0) return null;

    const buildings: React.ReactElement[] = [];
    walls.forEach((cellIdx) => {
      const [r, c] = fromLinearIndex(cellIdx, cols);
      const [wx, wz] = cellToWorldXZ(r, c, rows, cols);

      const hash = ((cellIdx * 2654435761) >>> 0) % 1000;
      const archetype = cellIdx % 4;
      const facadeTex = getBuildingWindowTexture(cellIdx);
      const towerHeight = 0.85 + (hash % 115) * 0.011; // 0.85 to 2.11 units tall!
      const baseTopY = NODE_TARGET_HEIGHT[BoardNodeState.Wall];

      buildings.push(
        <group key={cellIdx} position={[wx, baseTopY, wz]}>
          {/* Main Skyscraper Body with Glowing Procedural Window Grid */}
          <mesh
            position={[0, towerHeight / 2, 0]}
            castShadow
            receiveShadow
            raycast={() => null}
          >
            <boxGeometry args={[0.78, towerHeight, 0.78]} />
            <meshStandardMaterial
              color='#1e293b'
              map={facadeTex}
              emissiveMap={facadeTex}
              emissive='#ffffff'
              emissiveIntensity={1.55}
              roughness={0.25}
              metalness={0.4}
              toneMapped={false}
            />
          </mesh>

          {/* Archetype 0: Cyber Neon Rooftop Crown */}
          {archetype === 0 && (
            <mesh
              position={[0, towerHeight + 0.03, 0]}
              raycast={() => null}
            >
              <boxGeometry args={[0.82, 0.05, 0.82]} />
              <meshBasicMaterial color='#38bdf8' toneMapped={false} />
            </mesh>
          )}

          {/* Archetype 1: Setback Empire Penthouse Tier + Glowing Red Aviation Spire */}
          {archetype === 1 && (
            <group position={[0, towerHeight, 0]}>
              <mesh position={[0, 0.16, 0]} castShadow raycast={() => null}>
                <boxGeometry args={[0.48, 0.32, 0.48]} />
                <meshStandardMaterial
                  color='#1e293b'
                  map={facadeTex}
                  emissiveMap={facadeTex}
                  emissive='#fde047'
                  emissiveIntensity={1.4}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[0, 0.48, 0]} raycast={() => null}>
                <cylinderGeometry args={[0.015, 0.025, 0.36, 6]} />
                <meshStandardMaterial color='#94a3b8' metalness={0.8} />
              </mesh>
              <mesh position={[0, 0.68, 0]} raycast={() => null}>
                <sphereGeometry args={[0.045, 8, 8]} />
                <meshBasicMaterial color='#ff2a55' toneMapped={false} />
              </mesh>
            </group>
          )}

          {/* Archetype 2: Illuminated Rooftop Helipad Ring */}
          {archetype === 2 && (
            <mesh
              position={[0, towerHeight + 0.015, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={() => null}
            >
              <ringGeometry args={[0.2, 0.26, 20]} />
              <meshBasicMaterial color='#34d399' toneMapped={false} />
            </mesh>
          )}

          {/* Archetype 3: Twin Asymmetric Rooftop Penthouse Boxes */}
          {archetype === 3 && (
            <group position={[0, towerHeight, 0]}>
              <mesh position={[-0.14, 0.1, -0.1]} raycast={() => null}>
                <boxGeometry args={[0.28, 0.2, 0.34]} />
                <meshStandardMaterial color='#334155' roughness={0.6} />
              </mesh>
              <mesh position={[0.18, 0.06, 0.14]} raycast={() => null}>
                <boxGeometry args={[0.22, 0.12, 0.22]} />
                <meshBasicMaterial color='#f472b6' toneMapped={false} />
              </mesh>
            </group>
          )}
        </group>,
      );
    });

    return buildings;
  }, [isNightCity, walls, rows, cols]);

  // Procedural 3D Warm Street Lamps along the Tracked Highway in Night / Night City themes
  const highwayStreetLamps = useMemo(() => {
    if (!theme.isDark || trackedPath.length < 3) return null;

    const lamps: React.ReactElement[] = [];
    const baseY = NODE_TARGET_HEIGHT[BoardNodeState.Path];

    trackedPath.forEach((cellIdx, stepIdx) => {
      // Place a street lamp every 3 tiles along the highway (skipping Start and Target endpoints)
      if (
        stepIdx === 0 ||
        stepIdx === trackedPath.length - 1 ||
        stepIdx % 3 !== 0
      ) {
        return;
      }
      const [r, c] = fromLinearIndex(cellIdx, cols);
      const [wx, wz] = cellToWorldXZ(r, c, rows, cols);
      const sideSign = stepIdx % 6 === 0 ? 1 : -1;

      lamps.push(
        <group
          key={`lamp-${cellIdx}`}
          position={[wx + sideSign * 0.36, baseY, wz + sideSign * 0.36]}
        >
          {/* Slender Lamppost Pole */}
          <mesh position={[0, 0.22, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.016, 0.022, 0.44, 6]} />
            <meshStandardMaterial color='#64748b' metalness={0.6} />
          </mesh>
          {/* Glowing Warm Streetlight Bulb */}
          <mesh position={[0, 0.45, 0]} raycast={() => null}>
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshBasicMaterial color='#fde047' toneMapped={false} />
          </mesh>
        </group>,
      );
    });

    return lamps;
  }, [theme.isDark, trackedPath, rows, cols]);

  return (
    <group>
      {/* Twinkling Starfield Sky in Night City Mode */}
      {isNightCity && (
        <Stars
          radius={45}
          depth={35}
          count={1400}
          factor={3.2}
          saturation={0.5}
          fade
          speed={1.2}
        />
      )}

      {/* Procedural 3D Night City Skyscrapers on Wall Tiles */}
      {nightCityBuildings}

      {/* Glowing Roadside Street Lamps along the Completed Highway */}
      {highwayStreetLamps}

      {/* Sequential Checkpoints (CP 1, CP 2, ... CP N) 3D Beacons & Badges */}
      {checkpoints.map(([r, c], idx) => {
        const cpNumber = idx + 1;
        const badgeTex = getCheckpointBadgeTexture(cpNumber);
        const [wx, wz] = cellToWorldXZ(r, c, rows, cols);

        return (
          <React.Fragment key={`cp-${r}-${c}-${cpNumber}`}>
            <group
              ref={(el) => {
                cpGroupRefs.current[idx] = el;
              }}
              position={[wx, 0.72, wz]}
            >
              {/* Spinning 3D Checkpoint Ring */}
              <mesh castShadow raycast={() => null}>
                <torusGeometry args={[0.2, 0.055, 14, 28]} />
                <meshStandardMaterial
                  color='#ffffff'
                  emissive={theme.nodes[BoardNodeState.Checkpoint]}
                  emissiveIntensity={1.35}
                  roughness={0.2}
                  toneMapped={false}
                />
              </mesh>
              {/* Floating CP Number Badge */}
              <mesh
                position={[0, 0.36, 0]}
                rotation={[-Math.PI / 3.2, 0, 0]}
                raycast={() => null}
              >
                <planeGeometry args={[0.64, 0.64]} />
                <meshBasicMaterial
                  map={badgeTex}
                  transparent
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            </group>

            {/* Expanding Checkpoint Collected Shockwave Ring */}
            <mesh
              ref={(el) => {
                cpShockwaveRefs.current[idx] = el;
              }}
              visible={false}
              rotation={[-Math.PI / 2, 0, 0]}
              raycast={() => null}
            >
              <ringGeometry args={[0.34, 0.48, 32]} />
              <meshBasicMaterial
                ref={(el) => {
                  cpShockwaveMatRefs.current[idx] = el;
                }}
                color='#22d3ee'
                transparent
                opacity={0}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </React.Fragment>
        );
      })}

      {/* 3D Mini Motorways Commuter Cars & Multi-Algorithm Race Cars */}
      {carSpecs.map((spec, idx) => (
        <group
          key={spec.id}
          ref={(el) => {
            carGroupRefs.current[idx] = el;
          }}
        >
          <MiniCarMesh color={spec.color} isNight={theme.isDark} />
        </group>
      ))}
    </group>
  );
};

export default CityAndCars3F;
