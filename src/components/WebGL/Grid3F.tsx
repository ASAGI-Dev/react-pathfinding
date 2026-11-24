import React, {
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

export const TILE_STEP = 1.04;
const TILE_SIZE = 0.91;
const TILE_RADIUS = 0.11;
const TILE_SMOOTHNESS = 3;

export interface Grid3FProps {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  walls: ReadonlySet<number>;
  visualStates: ReadonlyMap<number, TBoardNodeState>;
  nodeCosts: ReadonlyMap<number, NodeCostInfo>;
  trackedPath: readonly number[];
  algorithm: AlgorithmId;
  labelMode: NodeLabelMode;
  themeId: ThemeId;
  drawTool: DrawTool;
  isInteractive: boolean;
  onPaintWalls: (cells: [number, number][], mode: 'add' | 'remove') => void;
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
      // Highway route shield badge so step number sits cleanly above the white road line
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
  walls,
  visualStates,
  nodeCosts,
  trackedPath,
  algorithm,
  labelMode,
  themeId,
  drawTool,
  isInteractive,
  onPaintWalls,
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

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const dragModeRef = useRef<DragInteractionMode>(null);
  const lastDragCellRef = useRef<[number, number] | null>(null);

  // Sync latest props into a ref so useFrame never reads stale React Compiler closures
  const latestPropsRef = useRef({
    rows,
    cols,
    startPos,
    endPos,
    walls,
    visualStates,
    theme,
    hoveredIdx,
  });

  useLayoutEffect(() => {
    latestPropsRef.current = {
      rows,
      cols,
      startPos,
      endPos,
      walls,
      visualStates,
      theme,
      hoveredIdx,
    };
  });

  // Reusable Three.js math scratch objects
  const dummy = useMemo(() => new Object3D(), []);
  const targetColorScratch = useMemo(() => new Color(), []);

  // Shared geometries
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

  const labelPlaneGeometry = useMemo(
    () => new PlaneGeometry(0.8, 0.8),
    [],
  );

  useEffect(() => {
    return () => {
      tileGeometry.dispose();
      labelPlaneGeometry.dispose();
    };
  }, [tileGeometry, labelPlaneGeometry]);

  // Initial instanceColor Float32Array attached declaratively so Three.js always enables USE_INSTANCING_COLOR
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

  // Per-instance spring & color state buffers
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

  // Initialize animation buffers when grid dimensions change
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

  // Global window pointerup listener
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
      default:
        return 0;
    }
  };

  // GPU Frame Loop: updates instanceMatrix and instanceColor directly
  useFrame((state, rawDelta) => {
    const mesh = meshRef.current;
    const anim = animStateRef.current;
    const live = latestPropsRef.current;
    const total = live.rows * live.cols;
    if (!mesh || !anim || anim.count !== total) return;

    const dt = Math.min(rawDelta, 0.05);
    const startIdx = toLinearIndex(
      live.startPos[0],
      live.startPos[1],
      live.cols,
    );
    const endIdx = toLinearIndex(live.endPos[0], live.endPos[1], live.cols);

    let matrixDirty = false;
    let colorDirty = false;

    const stiffness = 260;
    const damping = 18;
    const colorLerpFactor = 1 - Math.exp(-18 * dt);
    const colorAttr = colorAttrRef.current ?? mesh.instanceColor;

    for (let r = 0; r < live.rows; r++) {
      for (let c = 0; c < live.cols; c++) {
        const idx = toLinearIndex(r, c, live.cols);

        // Priority order: Start -> End -> Wall -> VisualState (Path / Explored / Open) -> Default
        let nodeState: TBoardNodeState = BoardNodeState.Default;
        if (idx === startIdx) {
          nodeState = BoardNodeState.Start;
        } else if (idx === endIdx) {
          nodeState = BoardNodeState.End;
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

        // Trigger elastic pop impulse when node transitions state
        if (code !== prevCode) {
          anim.prevStateCode[idx] = code;
          if (code === 1 || code === 2) {
            anim.velHeight[idx] = 3.6;
            anim.velScaleXZ[idx] = 1.4;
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

        const targetXZ = isHovered ? 1.04 : 1.0;

        const currH = anim.currHeight[idx];
        const velH = anim.velHeight[idx];
        const forceH = (targetH - currH) * stiffness - velH * damping;
        const nextVelH = velH + forceH * dt;
        const nextH = Math.max(0.08, currH + nextVelH * dt);

        const currXZ = anim.currScaleXZ[idx];
        const velXZ = anim.velScaleXZ[idx];
        const forceXZ = (targetXZ - currXZ) * stiffness - velXZ * damping;
        const nextVelXZ = velXZ + forceXZ * dt;
        const nextXZ = MathUtils.clamp(currXZ + nextVelXZ * dt, 0.8, 1.22);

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

    // Animate floating 3D beacons above Start and Target nodes
    const t = state.clock.getElapsedTime();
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
    if (endBeaconRef.current) {
      const [ex, ez] = cellToWorldXZ(
        live.endPos[0],
        live.endPos[1],
        live.rows,
        live.cols,
      );
      endBeaconRef.current.position.set(
        ex,
        0.72 + Math.cos(t * 3.2) * 0.07,
        ez,
      );
      endBeaconRef.current.rotation.y = -t * 1.4;
    }
  });

  // 3D points for the elevated Mini Motorways highway ribbon along the tracked shortest path
  const pathLinePoints = useMemo(() => {
    if (trackedPath.length < 2) return null;
    const yLevel = NODE_TARGET_HEIGHT[BoardNodeState.Path] + 0.035;
    return trackedPath.map((idx) => {
      const [r, c] = fromLinearIndex(idx, cols);
      const [x, z] = cellToWorldXZ(r, c, rows, cols);
      return new Vector3(x, yLevel, z);
    });
  }, [trackedPath, rows, cols]);

  // 3D Node Numbers / Cost Decals on top of Open, Explored, and Path blocks
  const nodeLabelMeshes = useMemo(() => {
    if (labelMode === 'off' || visualStates.size === 0) return null;

    const elements: React.ReactElement[] = [];
    const showCornerGH =
      labelMode === 'cost' &&
      (algorithm === 'astar' || algorithm === 'greedy');

    visualStates.forEach((st, idx) => {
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
        // 'cost' mode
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
        ? NODE_TARGET_HEIGHT[BoardNodeState.Path] + 0.065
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
  ]);

  // Pointer interaction handlers on the mathematical grid plane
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
      if (!(r === endPos[0] && c === endPos[1]) && !walls.has(idx)) {
        onMoveStart(cell);
      }
      return;
    }

    if (mode === 'move-end') {
      if (!(r === startPos[0] && c === startPos[1]) && !walls.has(idx)) {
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

      {/* Floating 3D Start Marker Beacon */}
      <group ref={startBeaconRef}>
        <mesh castShadow>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color='#ffffff'
            emissive={theme.nodes[BoardNodeState.Start]}
            emissiveIntensity={0.65}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* Floating 3D Target Marker Beacon */}
      <group ref={endBeaconRef}>
        <mesh castShadow>
          <torusGeometry args={[0.2, 0.065, 12, 24]} />
          <meshStandardMaterial
            color='#ffffff'
            emissive={theme.nodes[BoardNodeState.End]}
            emissiveIntensity={0.65}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* Mini Motorways Elevated Highway Ribbon along Tracked Shortest Path */}
      {pathLinePoints && (
        <Line
          points={pathLinePoints}
          color={theme.pathRibbonHex}
          lineWidth={5}
        />
      )}
    </group>
  );
};

export default Grid3F;
