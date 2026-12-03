import React, {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Line, RoundedBox } from '@react-three/drei';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  type Group,
  type InstancedBufferAttribute,
  type InstancedMesh,
  type Material,
  MathUtils,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import {
  type NodeCostInfo,
  fromLinearIndex,
  getGridLineCells,
  toLinearIndex,
} from '../../utils/pathfinding';
import {
  NODE_TARGET_HEIGHT,
  THEMES,
  type ThemePalette,
} from '../../utils/themes';

import {
  type AlgorithmId,
  BoardNodeState,
  type DrawTool,
  type NodeLabelMode,
  type TBoardNodeState,
  type ThemeId,
} from '../Board/type';

import CityAndCars3F from './CityAndCars3F';

// Lazy-load Kenney Nature GLB theme module only when the user selects Nature or Autumn
const KenneyNature3F = lazy(() => import('./KenneyNature3F'));

export const TILE_STEP = 1.04;
const TILE_SIZE = 0.91;
const TILE_RADIUS = 0.11;
const TILE_SMOOTHNESS = 3;

export interface ComparisonPathOverlay {
  algorithm: AlgorithmId;
  shortName: string;
  color: string;
  pathIndices: readonly number[];
}

export interface Grid3FProps {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  checkpoints: readonly [number, number][];
  checkpointBurstTrigger: { cpNumber: number; nonce: number } | null;
  walls: ReadonlySet<number>;
  visualStates: ReadonlyMap<number, TBoardNodeState>;
  nodeCosts: ReadonlyMap<number, NodeCostInfo>;
  trackedPath: readonly number[];
  comparisonPaths?: readonly ComparisonPathOverlay[];
  isTargetReached: boolean;
  celebrationTrigger: number;
  algorithm: AlgorithmId;
  labelMode: NodeLabelMode;
  themeId: ThemeId;
  drawTool: DrawTool;
  isInteractive: boolean;
  onPaintWalls: (cells: [number, number][], mode: 'add' | 'remove') => void;
  onToggleCheckpoint: (cell: [number, number]) => void;
  onMoveStart: (pos: [number, number]) => void;
  onMoveEnd: (pos: [number, number]) => void;
  onDragStateChange?: (isDragging: boolean) => void;
}

type DragInteractionMode =
  | null
  | 'draw-wall'
  | 'erase-wall'
  | 'move-start'
  | 'move-end';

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

const SPARKLE_ANGLES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI * 2) / 6);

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

function worldXZToCell(
  x: number,
  z: number,
  rows: number,
  cols: number,
): [number, number] | null {
  const col = Math.floor(x / TILE_STEP + cols / 2);
  const row = Math.floor(z / TILE_STEP + rows / 2);
  if (row < 0 || row >= rows || col < 0 || col >= cols) {
    return null;
  }
  return [row, col];
}

const labelTextureCache = new Map<string, CanvasTexture>();

function getNodeLabelTexture(params: {
  centerText: string;
  topLeftText?: string;
  topRightText?: string;
  isPathBadge: boolean;
  isDarkTheme: boolean;
}): CanvasTexture {
  const {
    centerText,
    topLeftText = '',
    topRightText = '',
    isPathBadge,
    isDarkTheme,
  } = params;
  const cacheKey = `${centerText}|${topLeftText}|${topRightText}|${
    isPathBadge ? 'P' : 'N'
  }|${isDarkTheme ? 'D' : 'L'}`;
  const cached = labelTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);

    if (isPathBadge) {
      ctx.fillStyle = '#1e222d';
      ctx.beginPath();
      ctx.roundRect(22, 34, 84, 60, 18);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(centerText, 64, 65);
    } else {
      const mainColor = isDarkTheme ? '#f8fafc' : '#1c1917';
      const subColor = isDarkTheme
        ? 'rgba(248, 250, 252, 0.85)'
        : 'rgba(28, 25, 23, 0.78)';

      if (topLeftText) {
        ctx.fillStyle = subColor;
        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(topLeftText, 10, 8);
      }

      if (topRightText) {
        ctx.fillStyle = subColor;
        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(topRightText, 118, 8);
      }

      ctx.fillStyle = mainColor;
      const hasCorners = Boolean(topLeftText || topRightText);
      ctx.font = hasCorners
        ? '800 44px system-ui, -apple-system, sans-serif'
        : '800 50px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(centerText, 64, hasCorners ? 74 : 66);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.needsUpdate = true;

  if (labelTextureCache.size > 1600) {
    const oldestKey = labelTextureCache.keys().next().value;
    if (oldestKey) {
      labelTextureCache.get(oldestKey)?.dispose();
      labelTextureCache.delete(oldestKey);
    }
  }
  labelTextureCache.set(cacheKey, texture);
  return texture;
}

const Grid3F: React.FC<Grid3FProps> = ({
  rows,
  cols,
  startPos,
  endPos,
  checkpoints,
  checkpointBurstTrigger,
  walls,
  visualStates,
  nodeCosts,
  trackedPath,
  comparisonPaths,
  isTargetReached,
  celebrationTrigger,
  algorithm,
  labelMode,
  themeId,
  drawTool,
  isInteractive,
  onPaintWalls,
  onToggleCheckpoint,
  onMoveStart,
  onMoveEnd,
  onDragStateChange,
}) => {
  const theme: ThemePalette = THEMES[themeId];
  const totalCells = rows * cols;

  const meshRef = useRef<InstancedMesh | null>(null);
  const colorAttrRef = useRef<InstancedBufferAttribute | null>(null);
  const startBeaconRef = useRef<Group | null>(null);
  const endBeaconRef = useRef<Group | null>(null);
  const endDonutMeshRef = useRef<Mesh | null>(null);
  const endDonutMatRef = useRef<MeshStandardMaterial | null>(null);

  const shockwave1Ref = useRef<Mesh | null>(null);
  const shockwave1MatRef = useRef<MeshBasicMaterial | null>(null);
  const shockwave2Ref = useRef<Mesh | null>(null);
  const shockwave2MatRef = useRef<MeshBasicMaterial | null>(null);
  const sparklesGroupRef = useRef<Group | null>(null);
  const sparkleMeshRefs = useRef<(Mesh | null)[]>([]);

  const celebrationStateRef = useRef<{
    active: boolean;
    elapsed: number;
    spinAngle: number;
  }>({
    active: false,
    elapsed: 0,
    spinAngle: 0,
  });

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const dragModeRef = useRef<DragInteractionMode>(null);
  const lastDragCellRef = useRef<[number, number] | null>(null);

  const checkpointIndicesSet = useMemo(() => {
    const s = new Set<number>();
    checkpoints.forEach(([r, c]) => s.add(toLinearIndex(r, c, cols)));
    return s;
  }, [checkpoints, cols]);

  // Sync latest props into a ref so useFrame never reads stale React Compiler closures
  const latestPropsRef = useRef({
    rows,
    cols,
    startPos,
    endPos,
    checkpointIndicesSet,
    walls,
    visualStates,
    theme,
    hoveredIdx,
    isTargetReached,
  });

  useLayoutEffect(() => {
    latestPropsRef.current = {
      rows,
      cols,
      startPos,
      endPos,
      checkpointIndicesSet,
      walls,
      visualStates,
      theme,
      hoveredIdx,
      isTargetReached,
    };
  });

  // Trigger the "Coin Collected" Donut Jump & Emerald Shockwave when celebrationTrigger increments
  useEffect(() => {
    if (celebrationTrigger <= 0) return;

    celebrationStateRef.current.active = true;
    celebrationStateRef.current.elapsed = 0;

    const anim = animStateRef.current;
    const live = latestPropsRef.current;
    if (anim) {
      const endIdx = toLinearIndex(
        live.endPos[0],
        live.endPos[1],
        live.cols,
      );
      if (endIdx >= 0 && endIdx < anim.count) {
        anim.velHeight[endIdx] = 7.2;
        anim.velScaleXZ[endIdx] = 2.8;
      }
    }
  }, [celebrationTrigger]);

  const dummy = useMemo(() => new Object3D(), []);
  const targetColorScratch = useMemo(() => new Color(), []);
  const glowColorScratch = useMemo(() => new Color(), []);

  const tileGeometry = useMemo(
    () =>
      new RoundedBoxGeometry(
        TILE_SIZE,
        1,
        TILE_SIZE,
        TILE_SMOOTHNESS,
        TILE_RADIUS,
      ),
    [],
  );

  const labelPlaneGeometry = useMemo(() => new PlaneGeometry(0.8, 0.8), []);

  useEffect(() => {
    return () => {
      tileGeometry.dispose();
      labelPlaneGeometry.dispose();
    };
  }, [tileGeometry, labelPlaneGeometry]);

  const initialColorBuffer = useMemo(() => {
    const arr = new Float32Array(totalCells * 3);
    const c = new Color(THEMES[themeId].nodes[BoardNodeState.Default]);
    for (let i = 0; i < totalCells; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, cols]);

  const animStateRef = useRef<{
    count: number;
    currHeight: Float32Array;
    velHeight: Float32Array;
    currScaleXZ: Float32Array;
    velScaleXZ: Float32Array;
    currRGB: Float32Array;
    wallBoost: Float32Array;
    prevStateCode: Uint8Array;
  } | null>(null);

  useLayoutEffect(() => {
    const baseColor = new Color(theme.nodes[BoardNodeState.Default]);
    const currHeight = new Float32Array(totalCells);
    const velHeight = new Float32Array(totalCells);
    const currScaleXZ = new Float32Array(totalCells);
    const velScaleXZ = new Float32Array(totalCells);
    const currRGB = new Float32Array(totalCells * 3);
    const wallBoost = new Float32Array(totalCells);
    const prevStateCode = new Uint8Array(totalCells);

    for (let i = 0; i < totalCells; i++) {
      currHeight[i] = NODE_TARGET_HEIGHT[BoardNodeState.Default];
      velHeight[i] = 0;
      currScaleXZ[i] = 1;
      velScaleXZ[i] = 0;
      currRGB[i * 3] = baseColor.r;
      currRGB[i * 3 + 1] = baseColor.g;
      currRGB[i * 3 + 2] = baseColor.b;
      wallBoost[i] = ((i * 17) % 7) * 0.025;
      prevStateCode[i] = 0;
    }

    animStateRef.current = {
      count: totalCells,
      currHeight,
      velHeight,
      currScaleXZ,
      velScaleXZ,
      currRGB,
      wallBoost,
      prevStateCode,
    };

    const mesh = meshRef.current;
    if (!mesh) return;

    mesh.instanceMatrix.setUsage(DynamicDrawUsage);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = toLinearIndex(r, c, cols);
        const [x, z] = cellToWorldXZ(r, c, rows, cols);
        const h = currHeight[idx];
        dummy.position.set(x, h / 2, z);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }
    if (mesh.material) {
      (mesh.material as Material).needsUpdate = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, cols, totalCells, dummy]);

  useEffect(() => {
    const handleGlobalUp = () => {
      if (dragModeRef.current !== null) {
        dragModeRef.current = null;
        lastDragCellRef.current = null;
        onDragStateChange?.(false);
      }
    };
    window.addEventListener('pointerup', handleGlobalUp);
    return () => window.removeEventListener('pointerup', handleGlobalUp);
  }, [onDragStateChange]);

  const getStateCode = (state: TBoardNodeState): number => {
    switch (state) {
      case BoardNodeState.Default:
        return 0;
      case BoardNodeState.Start:
        return 1;
      case BoardNodeState.End:
        return 2;
      case BoardNodeState.Wall:
        return 3;
      case BoardNodeState.Open:
        return 4;
      case BoardNodeState.Explored_1:
        return 5;
      case BoardNodeState.Explored_2:
        return 6;
      case BoardNodeState.Path:
        return 7;
      case BoardNodeState.Checkpoint:
        return 8;
      default:
        return 0;
    }
  };

  useFrame((state, rawDelta) => {
    const mesh = meshRef.current;
    const anim = animStateRef.current;
    const live = latestPropsRef.current;
    const total = live.rows * live.cols;
    if (!mesh || !anim || anim.count !== total) return;

    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.getElapsedTime();
    const startIdx = toLinearIndex(
      live.startPos[0],
      live.startPos[1],
      live.cols,
    );
    const endIdx = toLinearIndex(live.endPos[0], live.endPos[1], live.cols);

    const celeb = celebrationStateRef.current;
    if (celeb.active) {
      celeb.elapsed += dt;
      if (celeb.elapsed > 2.4) {
        celeb.active = false;
      }
    }

    let matrixDirty = false;
    let colorDirty = false;

    const stiffness = 260;
    const damping = 18;
    const colorLerpFactor = 1 - Math.exp(-18 * dt);
    const colorAttr = colorAttrRef.current ?? mesh.instanceColor;

    for (let r = 0; r < live.rows; r++) {
      for (let c = 0; c < live.cols; c++) {
        const idx = toLinearIndex(r, c, live.cols);

        let nodeState: TBoardNodeState = BoardNodeState.Default;
        if (idx === startIdx) {
          nodeState = BoardNodeState.Start;
        } else if (idx === endIdx) {
          nodeState = BoardNodeState.End;
        } else if (live.checkpointIndicesSet.has(idx)) {
          nodeState = BoardNodeState.Checkpoint;
        } else if (live.walls.has(idx)) {
          nodeState = BoardNodeState.Wall;
        } else {
          const vState = live.visualStates.get(idx);
          if (vState) {
            nodeState = vState;
          }
        }

        const code = getStateCode(nodeState);
        const prevCode = anim.prevStateCode[idx];

        if (code !== prevCode) {
          anim.prevStateCode[idx] = code;
          if (code === 1 || code === 2 || code === 8) {
            anim.velHeight[idx] = 3.8;
            anim.velScaleXZ[idx] = 1.45;
          } else if (code === 3) {
            anim.velHeight[idx] = 4.2;
            anim.velScaleXZ[idx] = 1.6;
          } else if (code === 4) {
            anim.velHeight[idx] = 3.2;
            anim.velScaleXZ[idx] = 1.35;
          } else if (code === 5 || code === 6) {
            anim.velHeight[idx] = 1.8;
            anim.velScaleXZ[idx] = 0.75;
          } else if (code === 7) {
            anim.velHeight[idx] = 5.2;
            anim.velScaleXZ[idx] = 2.2;
          } else if (code === 0) {
            anim.velHeight[idx] = -1.5;
            anim.velScaleXZ[idx] = -0.8;
          }
        }

        const isHovered = live.hoveredIdx === idx;
        let targetH = NODE_TARGET_HEIGHT[nodeState];
        if (nodeState === BoardNodeState.Wall) {
          targetH += anim.wallBoost[idx];
        }
        if (isHovered && nodeState === BoardNodeState.Default) {
          targetH += 0.08;
        }
        if (idx === endIdx && live.isTargetReached) {
          targetH += 0.08 + Math.sin(t * 6) * 0.03;
        }

        const targetXZ =
          idx === endIdx && celeb.active
            ? 1.0 + Math.sin(Math.min(1, celeb.elapsed / 0.5) * Math.PI) * 0.14
            : isHovered
              ? 1.04
              : 1.0;

        const currH = anim.currHeight[idx];
        const velH = anim.velHeight[idx];
        const forceH = (targetH - currH) * stiffness - velH * damping;
        const nextVelH = velH + forceH * dt;
        const nextH = Math.max(0.08, currH + nextVelH * dt);

        const currXZ = anim.currScaleXZ[idx];
        const velXZ = anim.velScaleXZ[idx];
        const forceXZ = (targetXZ - currXZ) * stiffness - velXZ * damping;
        const nextVelXZ = velXZ + forceXZ * dt;
        const nextXZ = MathUtils.clamp(currXZ + nextVelXZ * dt, 0.8, 1.28);

        if (
          Math.abs(nextH - currH) > 0.0004 ||
          Math.abs(nextVelH) > 0.002 ||
          Math.abs(nextXZ - currXZ) > 0.0004 ||
          Math.abs(nextVelXZ) > 0.002
        ) {
          anim.currHeight[idx] = nextH;
          anim.velHeight[idx] = nextVelH;
          anim.currScaleXZ[idx] = nextXZ;
          anim.velScaleXZ[idx] = nextVelXZ;

          const [x, z] = cellToWorldXZ(r, c, live.rows, live.cols);
          dummy.position.set(x, nextH / 2, z);
          dummy.scale.set(nextXZ, nextH, nextXZ);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          matrixDirty = true;
        }

        const hex =
          isHovered && nodeState === BoardNodeState.Default
            ? live.theme.hoverHex
            : live.theme.nodes[nodeState];
        targetColorScratch.set(hex);

        if (idx === endIdx && live.isTargetReached) {
          const burstBoost = celeb.active
            ? Math.max(0, 1 - celeb.elapsed / 1.4) * 1.45
            : 0;
          const pulseBoost = 1.25 + Math.sin(t * 6.5) * 0.32 + burstBoost;
          targetColorScratch.r *= pulseBoost * 0.85;
          targetColorScratch.g *= pulseBoost * 1.35;
          targetColorScratch.b *= pulseBoost * 0.95;
        }

        const rOff = idx * 3;
        const cr = anim.currRGB[rOff];
        const cg = anim.currRGB[rOff + 1];
        const cb = anim.currRGB[rOff + 2];

        if (
          Math.abs(cr - targetColorScratch.r) > 0.001 ||
          Math.abs(cg - targetColorScratch.g) > 0.001 ||
          Math.abs(cb - targetColorScratch.b) > 0.001
        ) {
          const nr = MathUtils.lerp(cr, targetColorScratch.r, colorLerpFactor);
          const ng = MathUtils.lerp(cg, targetColorScratch.g, colorLerpFactor);
          const nb = MathUtils.lerp(cb, targetColorScratch.b, colorLerpFactor);
          anim.currRGB[rOff] = nr;
          anim.currRGB[rOff + 1] = ng;
          anim.currRGB[rOff + 2] = nb;

          if (colorAttr) {
            colorAttr.setXYZ(idx, nr, ng, nb);
            colorDirty = true;
          }
        }
      }
    }

    if (matrixDirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (colorDirty && colorAttr) {
      colorAttr.needsUpdate = true;
    }

    if (startBeaconRef.current) {
      const [sx, sz] = cellToWorldXZ(
        live.startPos[0],
        live.startPos[1],
        live.rows,
        live.cols,
      );
      startBeaconRef.current.position.set(
        sx,
        0.72 + Math.sin(t * 3.2) * 0.07,
        sz,
      );
      startBeaconRef.current.rotation.y = t * 1.4;
    }

    const [ex, ez] = cellToWorldXZ(
      live.endPos[0],
      live.endPos[1],
      live.rows,
      live.cols,
    );

    if (endBeaconRef.current) {
      let jumpY = 0;
      let spinSpeed = -1.4;
      let scaleBoost = 1.0;
      let tiltX = 0;

      if (celeb.active) {
        const el = celeb.elapsed;
        if (el < 0.72) {
          const phase = el / 0.72;
          jumpY = Math.sin(phase * Math.PI) * 1.65;
          scaleBoost = 1 + Math.sin(phase * Math.PI) * 0.42;
          tiltX = Math.sin(phase * Math.PI * 2) * 0.38;
        } else if (el < 1.16) {
          const phase = (el - 0.72) / 0.44;
          jumpY = Math.sin(phase * Math.PI) * 0.58;
          scaleBoost = 1 + Math.sin(phase * Math.PI) * 0.18;
          tiltX = Math.sin(phase * Math.PI) * 0.15;
        } else if (el < 1.45) {
          const phase = (el - 1.16) / 0.29;
          jumpY = Math.sin(phase * Math.PI) * 0.18;
        }

        const decay = Math.max(0, 1 - el / 1.8);
        spinSpeed = -1.4 - decay * decay * 28.0;
      } else if (live.isTargetReached) {
        jumpY = 0.12 + Math.sin(t * 5.2) * 0.09;
        spinSpeed = -3.6;
        scaleBoost = 1.08 + Math.sin(t * 5.2) * 0.05;
      } else {
        jumpY = Math.cos(t * 3.2) * 0.07;
      }

      celeb.spinAngle += spinSpeed * dt;
      endBeaconRef.current.position.set(ex, 0.72 + jumpY, ez);
      endBeaconRef.current.rotation.set(tiltX, celeb.spinAngle, 0);
      endBeaconRef.current.scale.setScalar(scaleBoost);
    }

    if (endDonutMatRef.current) {
      if (celeb.active) {
        const glowDecay = Math.max(0, 1 - celeb.elapsed / 1.6);
        glowColorScratch
          .set(live.theme.nodes[BoardNodeState.End])
          .lerp(new Color('#ffe066'), glowDecay * 0.65);
        endDonutMatRef.current.emissive.copy(glowColorScratch);
        endDonutMatRef.current.emissiveIntensity = 1.6 + glowDecay * 3.4;
      } else if (live.isTargetReached) {
        endDonutMatRef.current.emissive.set(
          live.theme.nodes[BoardNodeState.End],
        );
        endDonutMatRef.current.emissiveIntensity =
          1.45 + Math.sin(t * 6.0) * 0.55;
      } else {
        endDonutMatRef.current.emissive.set(
          live.theme.nodes[BoardNodeState.End],
        );
        endDonutMatRef.current.emissiveIntensity = 0.65;
      }
    }

    if (shockwave1Ref.current && shockwave1MatRef.current) {
      if (celeb.active && celeb.elapsed < 1.35) {
        const p1 = celeb.elapsed / 1.35;
        const easeOut = 1 - Math.pow(1 - p1, 3);
        const radiusScale = 0.35 + easeOut * 2.55;
        shockwave1Ref.current.visible = true;
        shockwave1Ref.current.position.set(ex, 0.28, ez);
        shockwave1Ref.current.scale.set(radiusScale, radiusScale, 1);
        shockwave1MatRef.current.opacity = (1 - p1) * 0.9;
      } else {
        shockwave1Ref.current.visible = false;
      }
    }

    if (shockwave2Ref.current && shockwave2MatRef.current) {
      if (celeb.active && celeb.elapsed > 0.18 && celeb.elapsed < 1.65) {
        const p2 = (celeb.elapsed - 0.18) / 1.47;
        const easeOut = 1 - Math.pow(1 - p2, 3);
        const radiusScale = 0.3 + easeOut * 3.1;
        shockwave2Ref.current.visible = true;
        shockwave2Ref.current.position.set(ex, 0.26, ez);
        shockwave2Ref.current.scale.set(radiusScale, radiusScale, 1);
        shockwave2MatRef.current.opacity = (1 - p2) * 0.75;
      } else {
        shockwave2Ref.current.visible = false;
      }
    }

    if (sparklesGroupRef.current) {
      if (celeb.active && celeb.elapsed < 1.4) {
        sparklesGroupRef.current.visible = true;
        sparklesGroupRef.current.position.set(ex, 0.75, ez);
        const p = celeb.elapsed / 1.4;
        const radial = 0.22 + Math.sin(p * Math.PI * 0.85) * 0.95;
        const verticalArc = Math.sin(p * Math.PI) * 1.45;
        const sScale = Math.max(0.001, (1 - p) * 1.15);

        SPARKLE_ANGLES.forEach((baseAngle, i) => {
          const spMesh = sparkleMeshRefs.current[i];
          if (!spMesh) return;
          const angle = baseAngle + celeb.elapsed * 5.5;
          const indivY = verticalArc + ((i % 2) * 0.22 - 0.1);
          spMesh.position.set(
            Math.cos(angle) * radial,
            indivY,
            Math.sin(angle) * radial,
          );
          spMesh.rotation.set(celeb.elapsed * 8, angle, celeb.elapsed * 6);
          spMesh.scale.setScalar(sScale);
        });
      } else {
        sparklesGroupRef.current.visible = false;
      }
    }
  });

  const pathLinePoints = useMemo(() => {
    if (trackedPath.length < 2) return null;
    const yLevel = NODE_TARGET_HEIGHT[BoardNodeState.Path] + 0.035;
    return trackedPath.map((idx) => {
      const [r, c] = fromLinearIndex(idx, cols);
      const [x, z] = cellToWorldXZ(r, c, rows, cols);
      return new Vector3(x, yLevel, z);
    });
  }, [trackedPath, rows, cols]);

  const comparisonLineElements = useMemo(() => {
    if (!comparisonPaths || comparisonPaths.length === 0) return null;
    const baseY = NODE_TARGET_HEIGHT[BoardNodeState.Path];

    return comparisonPaths
      .filter((cp) => cp.pathIndices.length >= 2)
      .map((cp) => {
        const lane = ALGO_LANE_OFFSETS[cp.algorithm] ?? {
          dx: 0,
          dz: 0,
          dy: 0.05,
        };
        const isCurrentAlgo = cp.algorithm === algorithm;
        const pts = cp.pathIndices.map((idx, idxPos) => {
          const [r, c] = fromLinearIndex(idx, cols);
          const [x, z] = cellToWorldXZ(r, c, rows, cols);
          const isEndpoint =
            idxPos === 0 || idxPos === cp.pathIndices.length - 1;
          return new Vector3(
            x + (isEndpoint ? 0 : lane.dx),
            baseY + lane.dy + (isCurrentAlgo ? 0.03 : 0),
            z + (isEndpoint ? 0 : lane.dz),
          );
        });

        return (
          <Line
            key={cp.algorithm}
            points={pts}
            color={cp.color}
            lineWidth={isCurrentAlgo ? 5.5 : 3.5}
          />
        );
      });
  }, [comparisonPaths, algorithm, rows, cols]);

  const nodeLabelMeshes = useMemo(() => {
    if (labelMode === 'off' || visualStates.size === 0) return null;

    const elements: React.ReactElement[] = [];
    const showCornerGH =
      labelMode === 'cost' &&
      (algorithm === 'astar' || algorithm === 'greedy');

    visualStates.forEach((st, idx) => {
      if (checkpointIndicesSet.has(idx)) return;
      if (
        st !== BoardNodeState.Open &&
        st !== BoardNodeState.Explored_1 &&
        st !== BoardNodeState.Explored_2 &&
        st !== BoardNodeState.Path
      ) {
        return;
      }

      if (labelMode === 'path' && st !== BoardNodeState.Path) {
        return;
      }

      const cost = nodeCosts.get(idx);
      if (!cost) return;

      const isPath = st === BoardNodeState.Path;
      let centerText = '';
      let topLeftText = '';
      let topRightText = '';

      if (labelMode === 'path') {
        centerText = String(cost.pathOrder ?? cost.g);
      } else if (labelMode === 'order') {
        centerText = isPath
          ? String(cost.pathOrder ?? cost.g)
          : String(cost.visitOrder ?? cost.g);
      } else {
        if (isPath) {
          centerText = String(cost.pathOrder ?? cost.g);
        } else if (showCornerGH) {
          centerText = String(cost.f);
          topLeftText = String(cost.g);
          topRightText = String(cost.h);
        } else {
          centerText = String(cost.g);
          if (cost.visitOrder) {
            topLeftText = `#${cost.visitOrder}`;
          }
        }
      }

      const texture = getNodeLabelTexture({
        centerText,
        topLeftText,
        topRightText,
        isPathBadge: isPath,
        isDarkTheme: theme.isDark && st !== BoardNodeState.Open,
      });

      const [r, c] = fromLinearIndex(idx, cols);
      const [x, z] = cellToWorldXZ(r, c, rows, cols);
      const yPos = isPath
        ? NODE_TARGET_HEIGHT[BoardNodeState.Path] + 0.08
        : NODE_TARGET_HEIGHT[st] + 0.015;

      elements.push(
        <mesh
          key={idx}
          geometry={labelPlaneGeometry}
          position={[x, yPos, z]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <meshBasicMaterial
            map={texture}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>,
      );
    });

    return elements;
  }, [
    labelMode,
    visualStates,
    nodeCosts,
    algorithm,
    cols,
    rows,
    theme.isDark,
    labelPlaneGeometry,
    checkpointIndicesSet,
  ]);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (!isInteractive) return;

    const cell = worldXZToCell(e.point.x, e.point.z, rows, cols);
    if (!cell) return;

    const [r, c] = cell;
    const idx = toLinearIndex(r, c, cols);
    const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
    const endIdx = toLinearIndex(endPos[0], endPos[1], cols);

    lastDragCellRef.current = cell;

    // Shift + Left-Click OR Checkpoint Brush Tool toggles a sequential Checkpoint (CP 1, CP 2...)
    if (
      e.button === 0 &&
      (drawTool === 'checkpoint' || e.nativeEvent.shiftKey)
    ) {
      if (idx !== startIdx && idx !== endIdx) {
        onToggleCheckpoint(cell);
      }
      return;
    }

    onDragStateChange?.(true);

    if (idx === startIdx && e.button === 0) {
      dragModeRef.current = 'move-start';
      return;
    }
    if (idx === endIdx && e.button === 0) {
      dragModeRef.current = 'move-end';
      return;
    }

    if (e.button === 2 || drawTool === 'erase') {
      dragModeRef.current = 'erase-wall';
      onPaintWalls([cell], 'remove');
      return;
    }

    if (e.button === 0) {
      if (checkpointIndicesSet.has(idx)) {
        onToggleCheckpoint(cell);
        return;
      }
      if (walls.has(idx)) {
        dragModeRef.current = 'erase-wall';
        onPaintWalls([cell], 'remove');
      } else {
        dragModeRef.current = 'draw-wall';
        onPaintWalls([cell], 'add');
      }
    }
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const cell = worldXZToCell(e.point.x, e.point.z, rows, cols);
    if (!cell) {
      setHoveredIdx(null);
      return;
    }

    const [r, c] = cell;
    const idx = toLinearIndex(r, c, cols);
    if (hoveredIdx !== idx) {
      setHoveredIdx(idx);
    }

    const mode = dragModeRef.current;
    if (!mode || !isInteractive) return;

    const prevCell = lastDragCellRef.current ?? cell;
    if (prevCell[0] === r && prevCell[1] === c) return;

    lastDragCellRef.current = cell;

    if (mode === 'move-start') {
      if (
        !(r === endPos[0] && c === endPos[1]) &&
        !walls.has(idx) &&
        !checkpointIndicesSet.has(idx)
      ) {
        onMoveStart(cell);
      }
      return;
    }

    if (mode === 'move-end') {
      if (
        !(r === startPos[0] && c === startPos[1]) &&
        !walls.has(idx) &&
        !checkpointIndicesSet.has(idx)
      ) {
        onMoveEnd(cell);
      }
      return;
    }

    const strokeCells = getGridLineCells(prevCell[0], prevCell[1], r, c);
    if (mode === 'draw-wall') {
      onPaintWalls(strokeCells, 'add');
    } else if (mode === 'erase-wall') {
      onPaintWalls(strokeCells, 'remove');
    }
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (dragModeRef.current !== null) {
      dragModeRef.current = null;
      lastDragCellRef.current = null;
      onDragStateChange?.(false);
    }
  };

  const boardWidth = cols * TILE_STEP + 0.7;
  const boardDepth = rows * TILE_STEP + 0.7;

  return (
    <group>
      {/* Tactile Architectural Base Platform */}
      <RoundedBox
        args={[boardWidth, 0.24, boardDepth]}
        position={[0, -0.13, 0]}
        radius={0.08}
        smoothness={3}
        receiveShadow
      >
        <meshStandardMaterial
          color={theme.boardBaseHex}
          roughness={0.85}
          metalness={0.05}
        />
      </RoundedBox>

      {/* Subtle Outer Platform Rim */}
      <RoundedBox
        args={[boardWidth + 0.28, 0.16, boardDepth + 0.28]}
        position={[0, -0.22, 0]}
        radius={0.1}
        smoothness={3}
        receiveShadow
      >
        <meshStandardMaterial
          color={theme.boardRimHex}
          roughness={0.9}
          metalness={0.04}
        />
      </RoundedBox>

      {/* O(1) Mathematical Raycast Interaction Plane */}
      <mesh
        position={[0, 0.18, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoveredIdx(null)}
      >
        <planeGeometry args={[cols * TILE_STEP, rows * TILE_STEP]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Single-Draw-Call GPU Instanced Grid Nodes */}
      <instancedMesh
        key={`${rows}x${cols}`}
        ref={meshRef}
        args={[tileGeometry, undefined, totalCells]}
        castShadow
        receiveShadow
        matrixAutoUpdate={false}
      >
        <instancedBufferAttribute
          ref={colorAttrRef}
          attach='instanceColor'
          args={[initialColorBuffer, 3]}
        />
        <meshStandardMaterial
          roughness={0.55}
          metalness={0.08}
          toneMapped={false}
        />
      </instancedMesh>

      {/* 3D Node Numbers & Cost Overlay (f, g, h, visit order, path shields) */}
      {nodeLabelMeshes}

      {/* Night City 3D Skyscrapers, Street Lamps, Sequential Checkpoints, and 3D Mini Motorways Cars */}
      <CityAndCars3F
        rows={rows}
        cols={cols}
        walls={walls}
        checkpoints={checkpoints}
        checkpointBurstTrigger={checkpointBurstTrigger}
        trackedPath={trackedPath}
        comparisonPaths={comparisonPaths}
        isTargetReached={isTargetReached}
        theme={theme}
      />

      {/* Kenney Nature Kit 3D Models (Lazy-loaded when Nature / Autumn theme is selected) */}
      {theme.natureSeason && (
        <Suspense fallback={null}>
          <KenneyNature3F
            season={theme.natureSeason}
            rows={rows}
            cols={cols}
            startPos={startPos}
            endPos={endPos}
            checkpoints={checkpoints}
            walls={walls}
            trackedPath={trackedPath}
          />
        </Suspense>
      )}

      {/* Floating 3D Start Marker Beacon */}
      <group ref={startBeaconRef}>
        <mesh castShadow>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color='#ffffff'
            emissive={theme.nodes[BoardNodeState.Start]}
            emissiveIntensity={0.65}
            roughness={0.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Floating 3D Target Donut Ring Beacon */}
      <group ref={endBeaconRef}>
        <mesh ref={endDonutMeshRef} castShadow>
          <torusGeometry args={[0.22, 0.072, 16, 32]} />
          <meshStandardMaterial
            ref={endDonutMatRef}
            color='#ffffff'
            emissive={theme.nodes[BoardNodeState.End]}
            emissiveIntensity={0.65}
            roughness={0.15}
            metalness={0.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Expanding Emerald-Gold Shockwave Halo 1 */}
      <mesh
        ref={shockwave1Ref}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[0.38, 0.52, 40]} />
        <meshBasicMaterial
          ref={shockwave1MatRef}
          color='#4ade80'
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Expanding Golden Shockwave Halo 2 */}
      <mesh
        ref={shockwave2Ref}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[0.32, 0.44, 40]} />
        <meshBasicMaterial
          ref={shockwave2MatRef}
          color='#fde047'
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 6 Coin-Collect Celebration Sparkles bursting around the Target Donut */}
      <group ref={sparklesGroupRef} visible={false}>
        {SPARKLE_ANGLES.map((angle, idx) => (
          <mesh
            key={angle}
            ref={(el) => {
              sparkleMeshRefs.current[idx] = el;
            }}
            raycast={() => null}
          >
            <octahedronGeometry args={[0.095, 0]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? '#fde047' : '#4ade80'}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Primary Tracked Shortest Path Highway Ribbon */}
      {(!comparisonPaths || comparisonPaths.length === 0) && pathLinePoints && (
        <Line
          points={pathLinePoints}
          color={theme.pathRibbonHex}
          lineWidth={5}
        />
      )}

      {/* Multi-Algorithm 3D Path Comparison Ribbons */}
      {comparisonLineElements}
    </group>
  );
};

export default Grid3F;
