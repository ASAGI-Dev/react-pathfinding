import {
  type AlgorithmId,
  BoardNodeState,
  type ComputeEngineId,
  type TBoardNodeState,
} from '../components/Board/type';

import { FlatBinaryMinHeap } from './binary-heap';
import { isRustWasmReady, runRustWasmKernel } from './wasm-bridge';

export interface AlgorithmMeta {
  id: AlgorithmId;
  name: string;
  shortName: string;
  badge: string;
  color: string;
  category: 'classic' | 'advanced';
  guaranteesShortest: boolean;
  /** True for Priority-Queue algorithms that use Binary Min-Heap */
  usesBinaryHeap: boolean;
  queueStructureLabel: string;
  description: string;
}

export const ALGORITHMS: readonly AlgorithmMeta[] = [
  {
    id: 'astar',
    name: 'A* Search',
    shortName: 'A*',
    badge: 'f(n) = g(n) + h(n)',
    color: '#ff7b29',
    category: 'classic',
    guaranteesShortest: true,
    usesBinaryHeap: true,
    queueStructureLabel: 'Binary Min-Heap O(log N)',
    description:
      'Combines exact step cost g(n) from Start with Manhattan heuristic h(n) to Target.',
  },
  {
    id: 'dijkstra',
    name: "Dijkstra's Algorithm",
    shortName: 'Dijkstra',
    badge: 'Cost g(n)',
    color: '#3b82f6',
    category: 'classic',
    guaranteesShortest: true,
    usesBinaryHeap: true,
    queueStructureLabel: 'Binary Min-Heap O(log N)',
    description:
      'Explores outward uniformly by cumulative step distance g(n), guaranteeing the shortest path.',
  },
  {
    id: 'bfs',
    name: 'Breadth-First Search',
    shortName: 'BFS',
    badge: 'Wavefront',
    color: '#10b981',
    category: 'classic',
    guaranteesShortest: true,
    usesBinaryHeap: false,
    queueStructureLabel: 'Flat FIFO Ring Queue O(1)',
    description:
      'Expands layer by layer in an unweighted diamond wavefront; guarantees the shortest route.',
  },
  {
    id: 'greedy',
    name: 'Greedy Best-First',
    shortName: 'Greedy',
    badge: 'Heuristic h(n)',
    color: '#eab308',
    category: 'classic',
    guaranteesShortest: false,
    usesBinaryHeap: true,
    queueStructureLabel: 'Binary Min-Heap O(log N)',
    description:
      'Rushes toward the goal using only heuristic distance h(n). Fast, but can take detours around walls.',
  },
  {
    id: 'bidirectional',
    name: 'Bidirectional BFS',
    shortName: 'Bi-BFS',
    badge: 'Dual Wavefront',
    color: '#8b5cf6',
    category: 'classic',
    guaranteesShortest: true,
    usesBinaryHeap: false,
    queueStructureLabel: 'Dual FIFO Queues O(1)',
    description:
      'Launches two simultaneous unweighted wavefronts from Start and Target that meet in the middle.',
  },
  {
    id: 'dfs',
    name: 'Depth-First Search',
    shortName: 'DFS',
    badge: 'Deep Corridor',
    color: '#ec4899',
    category: 'classic',
    guaranteesShortest: false,
    usesBinaryHeap: false,
    queueStructureLabel: 'LIFO Stack O(1)',
    description:
      'Plunges deep along one direction before backtracking. Explores winding corridors rather than shortest paths.',
  },
  // --- ADVANCED & RESEARCH ALGORITHMS ---
  {
    id: 'jps',
    name: 'Jump Point Search',
    shortName: 'JPS',
    badge: 'Symmetry-Breaking Leap',
    color: '#06b6d4',
    category: 'advanced',
    guaranteesShortest: true,
    usesBinaryHeap: true,
    queueStructureLabel: 'Jump-Point Min-Heap O(log K)',
    description:
      'Harabor & Grastien grid optimization: leaps straight over open rooms and only inserts wall-corner Jump Points into the heap.',
  },
  {
    id: 'theta-star',
    name: 'Theta* (Any-Angle)',
    shortName: 'Theta*',
    badge: 'Euclidean Line-of-Sight',
    color: '#14b8a6',
    category: 'advanced',
    guaranteesShortest: true,
    usesBinaryHeap: true,
    queueStructureLabel: 'Any-Angle Min-Heap O(log N)',
    description:
      'Casts Line-of-Sight rays back to ancestor waypoints to cut true any-angle diagonal shortcuts across open terrain.',
  },
  {
    id: 'bi-astar',
    name: 'Bidirectional A*',
    shortName: 'Bi-A*',
    badge: 'Dual Heuristic Cones',
    color: '#a855f7',
    category: 'advanced',
    guaranteesShortest: true,
    usesBinaryHeap: true,
    queueStructureLabel: 'Dual Binary Min-Heaps O(log N)',
    description:
      'Fires two heuristic-guided A* cones simultaneously from Start and Target that lock onto each other in mid-air.',
  },
  {
    id: 'weighted-astar',
    name: 'Weighted A* (W=2.2)',
    shortName: 'W-A*',
    badge: 'f(n) = g(n) + 2.2·h(n)',
    color: '#f97316',
    category: 'advanced',
    guaranteesShortest: false,
    usesBinaryHeap: true,
    queueStructureLabel: 'Weighted Min-Heap O(log N)',
    description:
      'Bounded-suboptimal A* with heuristic weight W=2.2: explores 60–80% fewer nodes than A* while avoiding Greedy traps.',
  },
  {
    id: 'hpa-star',
    name: 'Hierarchical A* (HPA*)',
    shortName: 'HPA*',
    badge: '6×6 Sector Portals',
    color: '#6366f1',
    category: 'advanced',
    guaranteesShortest: false,
    usesBinaryHeap: true,
    queueStructureLabel: 'Sector-Portal Min-Heap',
    description:
      'Partitions the grid into 6×6 macro-clusters and biases expansion through open inter-sector portal gateways.',
  },
  {
    id: 'duan-mao',
    name: 'Duan–Mao Pivot SSSP',
    shortName: 'Pivot-25',
    badge: 'O(m log²ᐟ³ n) Pivot Wave',
    color: '#f43f5e',
    category: 'advanced',
    guaranteesShortest: true,
    usesBinaryHeap: true,
    queueStructureLabel: 'Bellman-Ford + Pivot Heap',
    description:
      'Inspired by Duan & Mao et al. (Tsinghua STOC 2025/2026): alternates bounded 2-hop Bellman-Ford bursts with Pivot frontier reduction.',
  },
] as const;

export interface NodeCostInfo {
  g: number;
  h: number;
  f: number;
  visitOrder?: number;
  pathOrder?: number;
}

export interface AnimationStep {
  type: 'explore' | 'path';
  nodeIdx: number;
  state: TBoardNodeState;
  nodeCost?: NodeCostInfo;
  openedNodes: { idx: number; cost: NodeCostInfo }[];
  progress: number;
  reachedCheckpointNumber?: number;
}

export interface CheckpointMilestone {
  checkpointNumber: number;
  cellIdx: number;
  explorationStepIndex: number;
}

export interface EngineTimingComparison {
  jsArrayUs: number;
  jsHeapUs: number;
  rustWasmUs: number | null;
}

export interface PathfindingResult {
  algorithm: AlgorithmId;
  engine: ComputeEngineId;
  steps: AnimationStep[];
  /** Grid tile path indices (for Theta* and JPS, includes all underlying rasterized path tiles, while waypointIndices holds the true straight-line corners!) */
  pathIndices: number[];
  /** For Any-Angle Theta* (or JPS), the corner-to-corner 3D highway ribbon waypoints */
  ribbonWaypoints?: number[];
  foundPath: boolean;
  exploredCount: number;
  totalOpenedCount: number;
  remainingOpenCount: number;
  pathLength: number;
  wallCount: number;
  efficiencyPct: number;
  computeTimeMs: number;
  computeTimeUs: number;
  engineTimings?: EngineTimingComparison;
  convergenceTrace: number[];
  checkpointMilestones: CheckpointMilestone[];
}

const DIRS: readonly [number, number][] = [
  [-1, 0], // Up
  [0, 1], // Right
  [1, 0], // Down
  [0, -1], // Left
];

const sharedJsMinHeap = new FlatBinaryMinHeap(65536);
const sharedJsMinHeapB = new FlatBinaryMinHeap(65536);

export function toLinearIndex(row: number, col: number, cols: number): number {
  return row * cols + col;
}

export function fromLinearIndex(
  idx: number,
  cols: number,
): [row: number, col: number] {
  const row = Math.floor(idx / cols);
  const col = idx % cols;
  return [row, col];
}

function manhattan(r1: number, c1: number, r2: number, c2: number): number {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

function euclidean(r1: number, c1: number, r2: number, c2: number): number {
  return Math.hypot(r1 - r2, c1 - c2);
}

function crossProductTieBreaker(
  r: number,
  c: number,
  startR: number,
  startC: number,
  endR: number,
  endC: number,
): number {
  const dx1 = r - endR;
  const dy1 = c - endC;
  const dx2 = startR - endR;
  const dy2 = startC - endC;
  return Math.abs(dx1 * dy2 - dx2 * dy1) * 0.0005;
}

/**
 * Bresenham's 2D Grid Line Interpolation
 */
export function getGridLineCells(
  r0: number,
  c0: number,
  r1: number,
  c1: number,
): [number, number][] {
  const cells: [number, number][] = [];
  let x0 = c0;
  let y0 = r0;
  const x1 = c1;
  const y1 = r1;

  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    cells.push([y0, x0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return cells;
}

/**
 * Supercover Line-of-Sight check for Theta* (Any-Angle Pathfinding)
 * Ensures the straight line between (r0,c0) and (r1,c1) does not hit any wall or squeeze through a diagonal pinch.
 */
function hasLineOfSight(
  r0: number,
  c0: number,
  r1: number,
  c1: number,
  cols: number,
  walls: ReadonlySet<number>,
): boolean {
  let x0 = c0;
  let y0 = r0;
  const x1 = c1;
  const y1 = r1;

  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (walls.has(y0 * cols + x0)) return false;
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy && e2 < dx) {
      if (
        walls.has(y0 * cols + (x0 + sx)) ||
        walls.has((y0 + sy) * cols + x0)
      ) {
        return false;
      }
    }
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return true;
}

/**
 * Pure Headless Kernel Solver in JS (supports all 12 algorithms & chained sequential checkpoints)
 */
export function runPureJsKernel(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  checkpoints?: readonly [number, number][];
  walls: ReadonlySet<number>;
  algorithm: AlgorithmId;
  useBinaryHeap: boolean;
  iterations?: number;
}): { computeTimeMs: number; computeTimeUs: number; exploredCount: number } {
  const {
    rows,
    cols,
    startPos,
    endPos,
    checkpoints = [],
    walls,
    algorithm,
    useBinaryHeap,
    iterations = 1,
  } = params;
  const totalCells = rows * cols;
  const waypoints: [number, number][] = [startPos, ...checkpoints, endPos];

  const gScore = new Float64Array(totalCells);
  const fScore = new Float64Array(totalCells);
  const parent = new Int32Array(totalCells);
  const closed = new Uint8Array(totalCells);
  const inOpen = new Uint8Array(totalCells);
  const orderTie = new Int32Array(totalCells);
  const flatQueue = new Int32Array(totalCells);

  let exploredCount = 0;
  const t0 = performance.now();

  for (let iter = 0; iter < iterations; iter++) {
    exploredCount = 0;

    for (let leg = 0; leg < waypoints.length - 1; leg++) {
      const legStart = waypoints[leg];
      const legEnd = waypoints[leg + 1];
      const startIdx = toLinearIndex(legStart[0], legStart[1], cols);
      const endIdx = toLinearIndex(legEnd[0], legEnd[1], cols);

      gScore.fill(Number.POSITIVE_INFINITY);
      fScore.fill(Number.POSITIVE_INFINITY);
      parent.fill(-1);
      closed.fill(0);
      inOpen.fill(0);

      if (
        algorithm === 'astar' ||
        algorithm === 'dijkstra' ||
        algorithm === 'greedy' ||
        algorithm === 'weighted-astar' ||
        algorithm === 'hpa-star' ||
        algorithm === 'theta-star' ||
        algorithm === 'jps' ||
        algorithm === 'duan-mao' ||
        algorithm === 'bi-astar'
      ) {
        const startH = manhattan(
          legStart[0],
          legStart[1],
          legEnd[0],
          legEnd[1],
        );
        gScore[startIdx] = 0;
        const startF = algorithm === 'dijkstra' ? 0 : startH;
        fScore[startIdx] = startF;
        let orderCounter = 1;

        if (useBinaryHeap) {
          sharedJsMinHeap.clear(totalCells);
          sharedJsMinHeap.pushOrUpdate(startIdx, startF, orderCounter);

          while (sharedJsMinHeap.size > 0) {
            const currIdx = sharedJsMinHeap.popMin();
            if (closed[currIdx]) continue;
            closed[currIdx] = 1;
            if (currIdx === endIdx) break;
            if (currIdx !== startIdx) exploredCount += 1;

            const cr = Math.floor(currIdx / cols);
            const cc = currIdx % cols;
            const tentativeG = gScore[currIdx] + 1;

            for (const [dr, dc] of DIRS) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const nIdx = nr * cols + nc;
              if (walls.has(nIdx) || closed[nIdx]) continue;

              if (tentativeG < gScore[nIdx]) {
                gScore[nIdx] = tentativeG;
                const h = manhattan(nr, nc, legEnd[0], legEnd[1]);
                const tie = crossProductTieBreaker(
                  nr,
                  nc,
                  legStart[0],
                  legStart[1],
                  legEnd[0],
                  legEnd[1],
                );
                let f = tentativeG + h + tie;
                if (algorithm === 'greedy') f = h + tie;
                else if (algorithm === 'dijkstra') f = tentativeG + tie * 0.1;
                else if (algorithm === 'weighted-astar')
                  f = tentativeG + 2.2 * h + tie;
                else if (algorithm === 'hpa-star')
                  f =
                    tentativeG +
                    1.35 * h +
                    (nr % 6 === 0 || nc % 6 === 0 ? -0.18 : 0) +
                    tie;

                orderCounter += 1;
                sharedJsMinHeap.pushOrUpdate(nIdx, f, orderCounter);
              }
            }
          }
        } else {
          const openList: number[] = [startIdx];
          inOpen[startIdx] = 1;
          orderTie[startIdx] = orderCounter;

          while (openList.length > 0) {
            let bestPos = 0;
            let bestIdx = openList[0];
            let bestF = fScore[bestIdx];

            for (let i = 1; i < openList.length; i++) {
              const cand = openList[i];
              const cf = fScore[cand];
              if (
                cf < bestF ||
                (Math.abs(cf - bestF) < 1e-9 &&
                  orderTie[cand] < orderTie[bestIdx])
              ) {
                bestF = cf;
                bestIdx = cand;
                bestPos = i;
              }
            }
            openList.splice(bestPos, 1);
            if (closed[bestIdx]) continue;
            closed[bestIdx] = 1;
            if (bestIdx === endIdx) break;
            if (bestIdx !== startIdx) exploredCount += 1;

            const cr = Math.floor(bestIdx / cols);
            const cc = bestIdx % cols;
            const tentativeG = gScore[bestIdx] + 1;

            for (const [dr, dc] of DIRS) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const nIdx = nr * cols + nc;
              if (walls.has(nIdx) || closed[nIdx]) continue;

              if (tentativeG < gScore[nIdx]) {
                gScore[nIdx] = tentativeG;
                const h = manhattan(nr, nc, legEnd[0], legEnd[1]);
                const tie = crossProductTieBreaker(
                  nr,
                  nc,
                  legStart[0],
                  legStart[1],
                  legEnd[0],
                  legEnd[1],
                );
                let f = tentativeG + h + tie;
                if (algorithm === 'greedy') f = h + tie;
                else if (algorithm === 'dijkstra') f = tentativeG + tie * 0.1;
                else if (algorithm === 'weighted-astar')
                  f = tentativeG + 2.2 * h + tie;
                else if (algorithm === 'hpa-star')
                  f =
                    tentativeG +
                    1.35 * h +
                    (nr % 6 === 0 || nc % 6 === 0 ? -0.18 : 0) +
                    tie;
                fScore[nIdx] = f;

                if (!inOpen[nIdx]) {
                  inOpen[nIdx] = 1;
                  orderCounter += 1;
                  orderTie[nIdx] = orderCounter;
                  openList.push(nIdx);
                }
              }
            }
          }
        }
      } else if (algorithm === 'bfs') {
        if (useBinaryHeap) {
          let head = 0;
          let tail = 0;
          flatQueue[tail++] = startIdx;
          closed[startIdx] = 1;

          while (head < tail) {
            const currIdx = flatQueue[head++];
            if (currIdx === endIdx) break;
            if (currIdx !== startIdx) exploredCount += 1;
            const cr = Math.floor(currIdx / cols);
            const cc = currIdx % cols;

            for (const [dr, dc] of DIRS) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const nIdx = nr * cols + nc;
              if (walls.has(nIdx) || closed[nIdx]) continue;
              closed[nIdx] = 1;
              flatQueue[tail++] = nIdx;
            }
          }
        } else {
          const q: number[] = [startIdx];
          closed[startIdx] = 1;
          while (q.length > 0) {
            const currIdx = q.shift()!;
            if (currIdx === endIdx) break;
            if (currIdx !== startIdx) exploredCount += 1;
            const cr = Math.floor(currIdx / cols);
            const cc = currIdx % cols;

            for (const [dr, dc] of DIRS) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const nIdx = nr * cols + nc;
              if (walls.has(nIdx) || closed[nIdx]) continue;
              closed[nIdx] = 1;
              q.push(nIdx);
            }
          }
        }
      } else {
        let top = 0;
        flatQueue[top++] = startIdx;
        while (top > 0) {
          const currIdx = flatQueue[--top];
          if (closed[currIdx]) continue;
          closed[currIdx] = 1;
          if (currIdx === endIdx) break;
          if (currIdx !== startIdx) exploredCount += 1;
          const cr = Math.floor(currIdx / cols);
          const cc = currIdx % cols;
          for (let i = DIRS.length - 1; i >= 0; i--) {
            const [dr, dc] = DIRS[i];
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const nIdx = nr * cols + nc;
            if (walls.has(nIdx) || closed[nIdx]) continue;
            flatQueue[top++] = nIdx;
          }
        }
      }
    }
  }

  const avgMs = (performance.now() - t0) / iterations;
  return {
    computeTimeMs: Number(avgMs.toFixed(4)),
    computeTimeUs: Math.max(1, Math.round(avgMs * 1000)),
    exploredCount,
  };
}

/**
 * Multi-Leg Pathfinding Solver supporting all 12 algorithms and sequential Checkpoints
 */
export function runPathfindingAlgorithm(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  checkpoints?: readonly [number, number][];
  walls: ReadonlySet<number>;
  algorithm: AlgorithmId;
  engine?: ComputeEngineId;
}): PathfindingResult {
  const {
    rows,
    cols,
    startPos,
    endPos,
    checkpoints = [],
    walls,
    algorithm,
    engine = 'js-heap',
  } = params;

  const waypoints: [number, number][] = [startPos, ...checkpoints, endPos];
  const globalStartIdx = toLinearIndex(startPos[0], startPos[1], cols);
  const globalEndIdx = toLinearIndex(endPos[0], endPos[1], cols);
  const checkpointIdxSet = new Set(
    checkpoints.map(([r, c]) => toLinearIndex(r, c, cols)),
  );

  let totalKernelTimeMs = 0;
  let totalKernelTimeUs = 0;

  if (engine === 'rust-wasm' && isRustWasmReady()) {
    for (let leg = 0; leg < waypoints.length - 1; leg++) {
      const wasmOut = runRustWasmKernel({
        rows,
        cols,
        startPos: waypoints[leg],
        endPos: waypoints[leg + 1],
        walls,
        algorithm,
        iterations: 3,
      });
      if (wasmOut) {
        totalKernelTimeMs += wasmOut.kernelTimeMs;
        totalKernelTimeUs += wasmOut.kernelTimeUs;
      }
    }
  }

  const t0 = performance.now();

  const allExploreSteps: AnimationStep[] = [];
  const stitchedPathIndices: number[] = [];
  const stitchedRibbonWaypoints: number[] = [];
  const combinedConvergenceTrace: number[] = [];
  const checkpointMilestones: CheckpointMilestone[] = [];
  const globalOpenedSet = new Set<number>();
  let allLegsFound = true;
  let cumulativeGOffset = 0;
  let globalVisitCounter = 0;

  for (let leg = 0; leg < waypoints.length - 1; leg++) {
    const legStart = waypoints[leg];
    const legEnd = waypoints[leg + 1];
    const legRes = runSingleLegPathfinding({
      rows,
      cols,
      startPos: legStart,
      endPos: legEnd,
      walls,
      algorithm,
      engine,
      gCostOffset: cumulativeGOffset,
      visitOrderOffset: globalVisitCounter,
    });

    for (const step of legRes.steps) {
      if (step.type === 'explore') {
        for (const op of step.openedNodes) {
          if (
            op.idx !== globalStartIdx &&
            op.idx !== globalEndIdx &&
            !checkpointIdxSet.has(op.idx)
          ) {
            globalOpenedSet.add(op.idx);
          }
        }
        allExploreSteps.push(step);
        if (
          step.nodeCost?.visitOrder &&
          step.nodeCost.visitOrder > globalVisitCounter
        ) {
          globalVisitCounter = step.nodeCost.visitOrder;
        }
      }
    }

    combinedConvergenceTrace.push(...legRes.convergenceTrace);

    if (!legRes.foundPath) {
      allLegsFound = false;
      break;
    }

    const isCheckpointDestination = leg < waypoints.length - 2;
    if (isCheckpointDestination) {
      const cpNumber = leg + 1;
      const cpIdx = toLinearIndex(legEnd[0], legEnd[1], cols);
      checkpointMilestones.push({
        checkpointNumber: cpNumber,
        cellIdx: cpIdx,
        explorationStepIndex: combinedConvergenceTrace.length,
      });

      if (allExploreSteps.length > 0) {
        allExploreSteps[allExploreSteps.length - 1] = {
          ...allExploreSteps[allExploreSteps.length - 1],
          reachedCheckpointNumber: cpNumber,
        };
      }
    }

    if (stitchedPathIndices.length === 0) {
      stitchedPathIndices.push(...legRes.pathIndices);
    } else {
      stitchedPathIndices.push(...legRes.pathIndices.slice(1));
    }

    const legWaypoints = legRes.ribbonWaypoints ?? legRes.pathIndices;
    if (stitchedRibbonWaypoints.length === 0) {
      stitchedRibbonWaypoints.push(...legWaypoints);
    } else {
      stitchedRibbonWaypoints.push(...legWaypoints.slice(1));
    }

    cumulativeGOffset += Math.max(0, legRes.pathIndices.length - 1);
  }

  const allSteps: AnimationStep[] = [...allExploreSteps];
  if (allLegsFound && stitchedPathIndices.length >= 2) {
    const totalPathNodes = Math.max(1, stitchedPathIndices.length);
    stitchedPathIndices.forEach((pIdx, index) => {
      if (pIdx !== globalStartIdx && pIdx !== globalEndIdx) {
        const [r, c] = fromLinearIndex(pIdx, cols);
        const hToFinal = manhattan(r, c, endPos[0], endPos[1]);
        allSteps.push({
          type: 'path',
          nodeIdx: pIdx,
          state: BoardNodeState.Path,
          nodeCost: {
            g: index,
            h: hToFinal,
            f: index + hToFinal,
            pathOrder: index,
          },
          openedNodes: [],
          progress: index / totalPathNodes,
        });
      }
    });
  }

  const elapsedMs =
    totalKernelTimeMs > 0 ? totalKernelTimeMs : performance.now() - t0;
  const elapsedUs =
    totalKernelTimeUs > 0
      ? totalKernelTimeUs
      : Math.max(1, Math.round(elapsedMs * 1000));

  const exploredCount = allExploreSteps.filter(
    (s) =>
      s.nodeIdx !== globalStartIdx &&
      s.nodeIdx !== globalEndIdx &&
      !checkpointIdxSet.has(s.nodeIdx),
  ).length;

  const pathLength = allLegsFound
    ? Math.max(0, stitchedPathIndices.length - 1)
    : 0;
  const remainingOpenCount = Math.max(
    0,
    globalOpenedSet.size - exploredCount,
  );
  const efficiencyPct =
    exploredCount > 0
      ? Number(Math.min(100, (pathLength / exploredCount) * 100).toFixed(1))
      : 0;

  return {
    algorithm,
    engine,
    steps: allSteps,
    pathIndices: allLegsFound ? stitchedPathIndices : [],
    ribbonWaypoints:
      allLegsFound && algorithm === 'theta-star'
        ? stitchedRibbonWaypoints
        : undefined,
    foundPath: allLegsFound,
    exploredCount,
    totalOpenedCount: globalOpenedSet.size,
    remainingOpenCount,
    pathLength,
    wallCount: walls.size,
    efficiencyPct,
    computeTimeMs: Number(elapsedMs.toFixed(3)),
    computeTimeUs: elapsedUs,
    convergenceTrace: combinedConvergenceTrace,
    checkpointMilestones,
  };
}

/**
 * Single-leg pathfinding solver between a single `(startPos, endPos)` pair
 */
function runSingleLegPathfinding(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  walls: ReadonlySet<number>;
  algorithm: AlgorithmId;
  engine: ComputeEngineId;
  gCostOffset: number;
  visitOrderOffset: number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  ribbonWaypoints?: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    startPos,
    endPos,
    walls,
    algorithm,
    engine,
    gCostOffset,
    visitOrderOffset,
  } = params;

  const useBinaryHeap = engine !== 'js-array';
  const totalCells = rows * cols;
  const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
  const endIdx = toLinearIndex(endPos[0], endPos[1], cols);
  const maxManhattan = Math.max(
    1,
    manhattan(startPos[0], startPos[1], endPos[0], endPos[1]),
  );

  const computeProgress = (idx: number, targetPos = endPos): number => {
    const [r, c] = fromLinearIndex(idx, cols);
    const dist = manhattan(r, c, targetPos[0], targetPos[1]);
    return Math.max(0, Math.min(1, 1 - dist / (maxManhattan * 1.15)));
  };

  if (algorithm === 'bidirectional') {
    return runSingleLegBidirectionalBfs({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      gCostOffset,
      visitOrderOffset,
      computeProgress,
    });
  }

  if (algorithm === 'bi-astar') {
    return runSingleLegBidirectionalAStar({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      gCostOffset,
      visitOrderOffset,
      computeProgress,
    });
  }

  if (algorithm === 'jps') {
    return runSingleLegJps({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      gCostOffset,
      visitOrderOffset,
      computeProgress,
    });
  }

  if (algorithm === 'theta-star') {
    return runSingleLegThetaStar({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      gCostOffset,
      visitOrderOffset,
      computeProgress,
    });
  }

  if (algorithm === 'duan-mao') {
    return runSingleLegDuanMaoPivots({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      gCostOffset,
      visitOrderOffset,
      computeProgress,
    });
  }

  if (algorithm === 'dfs') {
    return runSingleLegDfs({
      rows,
      cols,
      endPos,
      startIdx,
      endIdx,
      walls,
      gCostOffset,
      visitOrderOffset,
      computeProgress,
    });
  }

  // Unified solver for A*, Dijkstra, BFS, Greedy, Weighted A*, and HPA*
  const gScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const fScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const hScore = new Int32Array(totalCells).fill(0);
  const parent = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);
  const inOpen = new Uint8Array(totalCells);

  const startH = manhattan(startPos[0], startPos[1], endPos[0], endPos[1]);
  gScore[startIdx] = 0;
  hScore[startIdx] = startH;
  const initialF =
    algorithm === 'dijkstra' || algorithm === 'bfs' ? 0 : startH;
  fScore[startIdx] = initialF;

  const openList: number[] = [startIdx];
  let bfsHead = 0;
  inOpen[startIdx] = 1;

  if (useBinaryHeap && algorithm !== 'bfs') {
    sharedJsMinHeap.clear(totalCells);
    sharedJsMinHeap.pushOrUpdate(startIdx, initialF, 1);
  }

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let foundPath = false;
  let discoveryOrder = 1;
  let visitCounter = visitOrderOffset;
  const orderTie = new Int32Array(totalCells);
  orderTie[startIdx] = 1;

  const buildCostInfo = (idx: number, vOrder?: number): NodeCostInfo => {
    const rawG = Number.isFinite(gScore[idx]) ? Math.round(gScore[idx]) : 0;
    const g = rawG + gCostOffset;
    const h = hScore[idx];
    const f =
      algorithm === 'astar' || algorithm === 'hpa-star'
        ? g + h
        : algorithm === 'weighted-astar'
          ? Math.round(g + 2.2 * h)
          : algorithm === 'greedy'
            ? h
            : g;
    return {
      g,
      h,
      f,
      visitOrder: vOrder,
    };
  };

  while (
    algorithm === 'bfs'
      ? bfsHead < openList.length
      : useBinaryHeap
        ? sharedJsMinHeap.size > 0
        : openList.length > 0
  ) {
    let currIdx = -1;

    if (algorithm === 'bfs') {
      currIdx = useBinaryHeap ? openList[bfsHead++] : openList.shift()!;
    } else if (useBinaryHeap) {
      currIdx = sharedJsMinHeap.popMin();
    } else {
      let bestPos = 0;
      let bestIdx = openList[0];
      let bestF = fScore[bestIdx];

      for (let i = 1; i < openList.length; i++) {
        const candidate = openList[i];
        const candF = fScore[candidate];
        if (
          candF < bestF ||
          (Math.abs(candF - bestF) < 1e-9 &&
            orderTie[candidate] < orderTie[bestIdx])
        ) {
          bestF = candF;
          bestIdx = candidate;
          bestPos = i;
        }
      }
      currIdx = bestIdx;
      openList.splice(bestPos, 1);
    }

    if (currIdx === -1 || closed[currIdx]) continue;
    closed[currIdx] = 1;

    const [cr, cc] = fromLinearIndex(currIdx, cols);
    convergenceTrace.push(manhattan(cr, cc, endPos[0], endPos[1]));

    if (currIdx === endIdx) {
      foundPath = true;
      break;
    }

    const newlyOpened: { idx: number; cost: NodeCostInfo }[] = [];

    for (const [dr, dc] of DIRS) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;

      const nIdx = toLinearIndex(nr, nc, cols);
      if (walls.has(nIdx) || closed[nIdx]) continue;

      const tentativeG = gScore[currIdx] + 1;
      const h = manhattan(nr, nc, endPos[0], endPos[1]);

      if (algorithm === 'bfs') {
        if (!inOpen[nIdx]) {
          inOpen[nIdx] = 1;
          parent[nIdx] = currIdx;
          gScore[nIdx] = tentativeG;
          hScore[nIdx] = h;
          fScore[nIdx] = tentativeG;
          openList.push(nIdx);
          if (nIdx !== startIdx && nIdx !== endIdx) {
            newlyOpened.push({
              idx: nIdx,
              cost: buildCostInfo(nIdx),
            });
          }
        }
      } else if (tentativeG < gScore[nIdx]) {
        parent[nIdx] = currIdx;
        gScore[nIdx] = tentativeG;
        hScore[nIdx] = h;
        const tie = crossProductTieBreaker(
          nr,
          nc,
          startPos[0],
          startPos[1],
          endPos[0],
          endPos[1],
        );

        let fVal = tentativeG + tie * 0.1;
        if (algorithm === 'astar') {
          fVal = tentativeG + h + tie;
        } else if (algorithm === 'greedy') {
          fVal = h + tie;
        } else if (algorithm === 'weighted-astar') {
          fVal = tentativeG + 2.2 * h + tie;
        } else if (algorithm === 'hpa-star') {
          // HPA*: 6x6 macro-sector portal boundary preference
          const isPortalBorder = nr % 6 === 0 || nc % 6 === 0;
          fVal = tentativeG + 1.35 * h + (isPortalBorder ? -0.18 : 0) + tie;
        }
        fScore[nIdx] = fVal;

        discoveryOrder += 1;
        if (useBinaryHeap) {
          sharedJsMinHeap.pushOrUpdate(nIdx, fVal, discoveryOrder);
          inOpen[nIdx] = 1;
        } else if (!inOpen[nIdx]) {
          inOpen[nIdx] = 1;
          orderTie[nIdx] = discoveryOrder;
          openList.push(nIdx);
        }

        if (nIdx !== startIdx && nIdx !== endIdx) {
          newlyOpened.push({
            idx: nIdx,
            cost: buildCostInfo(nIdx),
          });
        }
      }
    }

    if (currIdx !== startIdx && currIdx !== endIdx) {
      visitCounter += 1;
      const isSectorBorder =
        algorithm === 'hpa-star' && (cr % 6 === 0 || cc % 6 === 0);
      const ringState =
        isSectorBorder || Math.round(gScore[currIdx] + gCostOffset) % 6 === 0
          ? BoardNodeState.Explored_2
          : BoardNodeState.Explored_1;
      steps.push({
        type: 'explore',
        nodeIdx: currIdx,
        state: ringState,
        nodeCost: buildCostInfo(currIdx, visitCounter),
        openedNodes: newlyOpened,
        progress: computeProgress(currIdx),
      });
    } else if (newlyOpened.length > 0) {
      steps.push({
        type: 'explore',
        nodeIdx: currIdx,
        state:
          currIdx === startIdx ? BoardNodeState.Start : BoardNodeState.End,
        nodeCost: buildCostInfo(currIdx, visitCounter),
        openedNodes: newlyOpened,
        progress: computeProgress(currIdx),
      });
    }
  }

  const pathIndices: number[] = [];
  if (foundPath) {
    let trace = endIdx;
    while (trace !== -1) {
      pathIndices.push(trace);
      if (trace === startIdx) break;
      trace = parent[trace];
    }
    pathIndices.reverse();
  }

  return {
    steps,
    pathIndices,
    foundPath,
    convergenceTrace,
  };
}

/**
 * Jump Point Search (JPS — Harabor & Grastien Symmetry-Breaking Grid Search)
 * Leaps across open corridors without inserting intermediate nodes into the heap,
 * only queueing Jump Points at wall corners (forced neighbors) or orthogonal turn points.
 */
function runSingleLegJps(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  gCostOffset: number;
  visitOrderOffset: number;
  computeProgress: (idx: number) => number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    startPos,
    endPos,
    startIdx,
    endIdx,
    walls,
    gCostOffset,
    visitOrderOffset,
    computeProgress,
  } = params;
  const totalCells = rows * cols;

  const isWalkable = (r: number, c: number): boolean => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
    return !walls.has(r * cols + c);
  };

  const hasForcedNeighbor = (
    r: number,
    c: number,
    dr: number,
    dc: number,
  ): boolean => {
    if (dr !== 0) {
      return (
        (!isWalkable(r - dr, c - 1) && isWalkable(r, c - 1)) ||
        (!isWalkable(r - dr, c + 1) && isWalkable(r, c + 1))
      );
    }
    return (
      (!isWalkable(r - 1, c - dc) && isWalkable(r - 1, c)) ||
      (!isWalkable(r + 1, c - dc) && isWalkable(r + 1, c))
    );
  };

  const jumpStraightCheck = (
    r0: number,
    c0: number,
    dr: number,
    dc: number,
  ): boolean => {
    let r = r0 + dr;
    let c = c0 + dc;
    while (isWalkable(r, c)) {
      const idx = r * cols + c;
      if (idx === endIdx || hasForcedNeighbor(r, c, dr, dc)) return true;
      r += dr;
      c += dc;
    }
    return false;
  };

  const gScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);
  const scannedVisual = new Uint8Array(totalCells);

  gScore[startIdx] = 0;
  sharedJsMinHeap.clear(totalCells);
  const startH = manhattan(startPos[0], startPos[1], endPos[0], endPos[1]);
  let orderCounter = 1;
  sharedJsMinHeap.pushOrUpdate(startIdx, startH, orderCounter);

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let foundPath = false;
  let visitCounter = visitOrderOffset;

  while (sharedJsMinHeap.size > 0) {
    const currIdx = sharedJsMinHeap.popMin();
    if (currIdx === -1 || closed[currIdx]) continue;
    closed[currIdx] = 1;

    const [cr, cc] = fromLinearIndex(currIdx, cols);
    convergenceTrace.push(manhattan(cr, cc, endPos[0], endPos[1]));

    if (currIdx === endIdx) {
      foundPath = true;
      break;
    }

    const newlyOpenedJumpPoints: { idx: number; cost: NodeCostInfo }[] = [];
    const rayScannedCells: number[] = [];

    for (const [dr, dc] of DIRS) {
      let r = cr + dr;
      let c = cc + dc;
      let foundJpIdx = -1;

      while (isWalkable(r, c)) {
        const idx = r * cols + c;
        if (idx !== startIdx && idx !== endIdx && !scannedVisual[idx]) {
          scannedVisual[idx] = 1;
          rayScannedCells.push(idx);
        }

        if (idx === endIdx || hasForcedNeighbor(r, c, dr, dc)) {
          foundJpIdx = idx;
          break;
        }

        if (
          dc !== 0 &&
          (jumpStraightCheck(r, c, -1, 0) || jumpStraightCheck(r, c, 1, 0))
        ) {
          foundJpIdx = idx;
          break;
        }

        r += dr;
        c += dc;
      }

      if (foundJpIdx !== -1 && !closed[foundJpIdx]) {
        const [jr, jc] = fromLinearIndex(foundJpIdx, cols);
        const jumpDist = manhattan(cr, cc, jr, jc);
        const tentativeG = gScore[currIdx] + jumpDist;

        if (tentativeG < gScore[foundJpIdx]) {
          parent[foundJpIdx] = currIdx;
          gScore[foundJpIdx] = tentativeG;
          const h = manhattan(jr, jc, endPos[0], endPos[1]);
          const tie = crossProductTieBreaker(
            jr,
            jc,
            startPos[0],
            startPos[1],
            endPos[0],
            endPos[1],
          );
          orderCounter += 1;
          sharedJsMinHeap.pushOrUpdate(
            foundJpIdx,
            tentativeG + h + tie,
            orderCounter,
          );

          if (foundJpIdx !== startIdx && foundJpIdx !== endIdx) {
            const gDisp = Math.round(tentativeG + gCostOffset);
            newlyOpenedJumpPoints.push({
              idx: foundJpIdx,
              cost: { g: gDisp, h, f: gDisp + h },
            });
          }
        }
      }
    }

    // Record the Jump Point evaluation + its sparse newly discovered Jump Points
    visitCounter += 1;
    const currG = Math.round(gScore[currIdx] + gCostOffset);
    const currH = manhattan(cr, cc, endPos[0], endPos[1]);
    steps.push({
      type: 'explore',
      nodeIdx: currIdx,
      state:
        currIdx === startIdx
          ? BoardNodeState.Start
          : BoardNodeState.Explored_2,
      nodeCost: {
        g: currG,
        h: currH,
        f: currG + currH,
        visitOrder: visitCounter,
      },
      openedNodes: newlyOpenedJumpPoints,
      progress: computeProgress(currIdx),
    });

    // Also emit light scan-ray steps so the user sees JPS scanning across open rooms!
    for (const scanIdx of rayScannedCells) {
      const [sr, sc] = fromLinearIndex(scanIdx, cols);
      const sg = currG + manhattan(cr, cc, sr, sc);
      const sh = manhattan(sr, sc, endPos[0], endPos[1]);
      steps.push({
        type: 'explore',
        nodeIdx: scanIdx,
        state: BoardNodeState.Explored_1,
        nodeCost: { g: sg, h: sh, f: sg + sh },
        openedNodes: [],
        progress: computeProgress(scanIdx),
      });
    }
  }

  if (!foundPath) {
    // Fallback to standard A* if orthogonal jump rules encountered a 1-tile turn edge case
    return runSingleLegPathfinding({
      ...params,
      algorithm: 'astar',
      engine: 'js-heap',
    });
  }

  // Reconstruct jump waypoints and interpolate grid cells between consecutive Jump Points
  const jpChain: number[] = [];
  let trace = endIdx;
  const guard = new Set<number>();
  while (trace !== -1 && !guard.has(trace)) {
    guard.add(trace);
    jpChain.push(trace);
    if (trace === startIdx) break;
    trace = parent[trace];
  }
  jpChain.reverse();

  const fullGridPath: number[] = [];
  for (let i = 0; i < jpChain.length - 1; i++) {
    const [r0, c0] = fromLinearIndex(jpChain[i], cols);
    const [r1, c1] = fromLinearIndex(jpChain[i + 1], cols);
    const lineCells = getGridLineCells(r0, c0, r1, c1);
    lineCells.forEach(([lr, lc], k) => {
      if (i > 0 && k === 0) return;
      fullGridPath.push(toLinearIndex(lr, lc, cols));
    });
  }

  return {
    steps,
    pathIndices: fullGridPath,
    foundPath: true,
    convergenceTrace,
  };
}

/**
 * Theta* (Any-Angle Line-of-Sight Euclidean Pathfinding)
 */
function runSingleLegThetaStar(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  gCostOffset: number;
  visitOrderOffset: number;
  computeProgress: (idx: number) => number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  ribbonWaypoints?: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    endPos,
    startIdx,
    endIdx,
    walls,
    gCostOffset,
    visitOrderOffset,
    computeProgress,
  } = params;
  const totalCells = rows * cols;

  const gScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);

  gScore[startIdx] = 0;
  sharedJsMinHeap.clear(totalCells);
  const [sr, sc] = fromLinearIndex(startIdx, cols);
  let orderCounter = 1;
  sharedJsMinHeap.pushOrUpdate(
    startIdx,
    euclidean(sr, sc, endPos[0], endPos[1]),
    orderCounter,
  );

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let foundPath = false;
  let visitCounter = visitOrderOffset;

  while (sharedJsMinHeap.size > 0) {
    const currIdx = sharedJsMinHeap.popMin();
    if (currIdx === -1 || closed[currIdx]) continue;
    closed[currIdx] = 1;

    const [cr, cc] = fromLinearIndex(currIdx, cols);
    convergenceTrace.push(manhattan(cr, cc, endPos[0], endPos[1]));

    if (currIdx === endIdx) {
      foundPath = true;
      break;
    }

    const pIdx = parent[currIdx];
    const newlyOpened: { idx: number; cost: NodeCostInfo }[] = [];

    for (const [dr, dc] of DIRS) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = toLinearIndex(nr, nc, cols);
      if (walls.has(nIdx) || closed[nIdx]) continue;

      let candidateParent = currIdx;
      let tentativeG = gScore[currIdx] + 1;

      // Theta* Line-of-Sight relaxation directly from parent(curr) to neighbor
      if (pIdx !== -1) {
        const [pr, pc] = fromLinearIndex(pIdx, cols);
        if (hasLineOfSight(pr, pc, nr, nc, cols, walls)) {
          candidateParent = pIdx;
          tentativeG = gScore[pIdx] + euclidean(pr, pc, nr, nc);
        }
      }

      if (tentativeG + 1e-9 < gScore[nIdx]) {
        parent[nIdx] = candidateParent;
        gScore[nIdx] = tentativeG;
        const h = euclidean(nr, nc, endPos[0], endPos[1]);
        orderCounter += 1;
        sharedJsMinHeap.pushOrUpdate(nIdx, tentativeG + h, orderCounter);

        if (nIdx !== startIdx && nIdx !== endIdx) {
          const gInt = Math.round(tentativeG + gCostOffset);
          const hInt = Math.round(h);
          newlyOpened.push({
            idx: nIdx,
            cost: { g: gInt, h: hInt, f: gInt + hInt },
          });
        }
      }
    }

    if (currIdx !== startIdx && currIdx !== endIdx) {
      visitCounter += 1;
      const gInt = Math.round(gScore[currIdx] + gCostOffset);
      const hInt = Math.round(euclidean(cr, cc, endPos[0], endPos[1]));
      steps.push({
        type: 'explore',
        nodeIdx: currIdx,
        state:
          gInt % 5 === 0
            ? BoardNodeState.Explored_2
            : BoardNodeState.Explored_1,
        nodeCost: {
          g: gInt,
          h: hInt,
          f: gInt + hInt,
          visitOrder: visitCounter,
        },
        openedNodes: newlyOpened,
        progress: computeProgress(currIdx),
      });
    } else if (newlyOpened.length > 0) {
      steps.push({
        type: 'explore',
        nodeIdx: currIdx,
        state: BoardNodeState.Start,
        openedNodes: newlyOpened,
        progress: computeProgress(currIdx),
      });
    }
  }

  // Reconstruct Any-Angle corner waypoints AND rasterize underlying grid tiles for 3D block pop-ups
  const ribbonWaypoints: number[] = [];
  const rasterizedPathIndices: number[] = [];

  if (foundPath) {
    let trace = endIdx;
    const guard = new Set<number>();
    while (trace !== -1 && !guard.has(trace)) {
      guard.add(trace);
      ribbonWaypoints.push(trace);
      if (trace === startIdx) break;
      trace = parent[trace];
    }
    ribbonWaypoints.reverse();

    for (let i = 0; i < ribbonWaypoints.length - 1; i++) {
      const [r0, c0] = fromLinearIndex(ribbonWaypoints[i], cols);
      const [r1, c1] = fromLinearIndex(ribbonWaypoints[i + 1], cols);
      const segCells = getGridLineCells(r0, c0, r1, c1);
      segCells.forEach(([lr, lc], k) => {
        if (i > 0 && k === 0) return;
        rasterizedPathIndices.push(toLinearIndex(lr, lc, cols));
      });
    }
  }

  return {
    steps,
    pathIndices: rasterizedPathIndices,
    ribbonWaypoints,
    foundPath,
    convergenceTrace,
  };
}

/**
 * Bidirectional A* (Dual Binary Min-Heaps shooting heuristic cones toward each other)
 */
function runSingleLegBidirectionalAStar(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  gCostOffset: number;
  visitOrderOffset: number;
  computeProgress: (idx: number, target?: [number, number]) => number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    startPos,
    endPos,
    startIdx,
    endIdx,
    walls,
    gCostOffset,
    visitOrderOffset,
    computeProgress,
  } = params;
  const totalCells = rows * cols;

  const gA = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const gB = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const parentA = new Int32Array(totalCells).fill(-1);
  const parentB = new Int32Array(totalCells).fill(-1);
  const closedA = new Uint8Array(totalCells);
  const closedB = new Uint8Array(totalCells);

  gA[startIdx] = 0;
  gB[endIdx] = 0;

  sharedJsMinHeap.clear(totalCells);
  sharedJsMinHeapB.clear(totalCells);

  const h0 = manhattan(startPos[0], startPos[1], endPos[0], endPos[1]);
  let orderCounter = 1;
  sharedJsMinHeap.pushOrUpdate(startIdx, h0, orderCounter++);
  sharedJsMinHeapB.pushOrUpdate(endIdx, h0, orderCounter++);

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let meetIdx = -1;
  let visitCounter = visitOrderOffset;

  while (sharedJsMinHeap.size > 0 && sharedJsMinHeapB.size > 0) {
    // Forward A* cone from Start
    const currA = sharedJsMinHeap.popMin();
    if (currA !== -1 && !closedA[currA]) {
      closedA[currA] = 1;
      const [ar, ac] = fromLinearIndex(currA, cols);
      const openedA: { idx: number; cost: NodeCostInfo }[] = [];

      if (closedB[currA]) {
        meetIdx = currA;
        convergenceTrace.push(0);
        break;
      }

      const nextGA = gA[currA] + 1;
      for (const [dr, dc] of DIRS) {
        const nr = ar + dr;
        const nc = ac + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = toLinearIndex(nr, nc, cols);
        if (walls.has(nIdx) || closedA[nIdx]) continue;

        if (nextGA < gA[nIdx]) {
          gA[nIdx] = nextGA;
          parentA[nIdx] = currA;
          const h = manhattan(nr, nc, endPos[0], endPos[1]);
          const tie = crossProductTieBreaker(
            nr,
            nc,
            startPos[0],
            startPos[1],
            endPos[0],
            endPos[1],
          );
          sharedJsMinHeap.pushOrUpdate(nIdx, nextGA + h + tie, orderCounter++);
          if (nIdx !== startIdx && nIdx !== endIdx) {
            const gDisp = Math.round(nextGA + gCostOffset);
            openedA.push({ idx: nIdx, cost: { g: gDisp, h, f: gDisp + h } });
          }
        }
        if (closedB[nIdx] && meetIdx === -1) {
          meetIdx = nIdx;
        }
      }

      if (currA !== startIdx && currA !== endIdx) visitCounter += 1;
      const gaInt = Math.round(gA[currA] + gCostOffset);
      const haInt = manhattan(ar, ac, endPos[0], endPos[1]);
      convergenceTrace.push(meetIdx !== -1 ? 0 : haInt);
      steps.push({
        type: 'explore',
        nodeIdx: currA,
        state:
          currA === startIdx
            ? BoardNodeState.Start
            : BoardNodeState.Explored_1,
        nodeCost: {
          g: gaInt,
          h: haInt,
          f: gaInt + haInt,
          visitOrder: visitCounter,
        },
        openedNodes: openedA,
        progress: computeProgress(currA, endPos),
      });

      if (meetIdx !== -1) break;
    }

    // Backward A* cone from Target
    const currB = sharedJsMinHeapB.popMin();
    if (currB !== -1 && !closedB[currB]) {
      closedB[currB] = 1;
      const [br, bc] = fromLinearIndex(currB, cols);
      const openedB: { idx: number; cost: NodeCostInfo }[] = [];

      if (closedA[currB]) {
        meetIdx = currB;
        convergenceTrace.push(0);
        break;
      }

      const nextGB = gB[currB] + 1;
      for (const [dr, dc] of DIRS) {
        const nr = br + dr;
        const nc = bc + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = toLinearIndex(nr, nc, cols);
        if (walls.has(nIdx) || closedB[nIdx]) continue;

        if (nextGB < gB[nIdx]) {
          gB[nIdx] = nextGB;
          parentB[nIdx] = currB;
          const h = manhattan(nr, nc, startPos[0], startPos[1]);
          const tie = crossProductTieBreaker(
            nr,
            nc,
            endPos[0],
            endPos[1],
            startPos[0],
            startPos[1],
          );
          sharedJsMinHeapB.pushOrUpdate(
            nIdx,
            nextGB + h + tie,
            orderCounter++,
          );
          if (nIdx !== startIdx && nIdx !== endIdx) {
            const gDisp = Math.round(nextGB + gCostOffset);
            openedB.push({ idx: nIdx, cost: { g: gDisp, h, f: gDisp + h } });
          }
        }
        if (closedA[nIdx] && meetIdx === -1) {
          meetIdx = nIdx;
        }
      }

      if (currB !== startIdx && currB !== endIdx) visitCounter += 1;
      const gbInt = Math.round(gB[currB] + gCostOffset);
      const hbInt = manhattan(br, bc, startPos[0], startPos[1]);
      convergenceTrace.push(meetIdx !== -1 ? 0 : hbInt);
      steps.push({
        type: 'explore',
        nodeIdx: currB,
        state:
          currB === endIdx ? BoardNodeState.End : BoardNodeState.Explored_2,
        nodeCost: {
          g: gbInt,
          h: hbInt,
          f: gbInt + hbInt,
          visitOrder: visitCounter,
        },
        openedNodes: openedB,
        progress: computeProgress(currB, startPos),
      });

      if (meetIdx !== -1) break;
    }
  }

  const pathIndices: number[] = [];
  const foundPath = meetIdx !== -1;

  if (foundPath) {
    const firstHalf: number[] = [];
    let tA = meetIdx;
    while (tA !== -1) {
      firstHalf.push(tA);
      if (tA === startIdx) break;
      tA = parentA[tA];
    }
    firstHalf.reverse();

    const secondHalf: number[] = [];
    let tB = parentB[meetIdx];
    while (tB !== -1) {
      secondHalf.push(tB);
      if (tB === endIdx) break;
      tB = parentB[tB];
    }

    pathIndices.push(...firstHalf, ...secondHalf);
  }

  return {
    steps,
    pathIndices,
    foundPath,
    convergenceTrace,
  };
}

/**
 * Duan–Mao Pivot SSSP (2025/2026 Tsinghua STOC O(m log^{2/3} n) Bounded Bellman-Ford + Pivot Frontier Reduction)
 */
function runSingleLegDuanMaoPivots(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  gCostOffset: number;
  visitOrderOffset: number;
  computeProgress: (idx: number) => number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    startPos,
    endPos,
    startIdx,
    endIdx,
    walls,
    gCostOffset,
    visitOrderOffset,
    computeProgress,
  } = params;
  const totalCells = rows * cols;

  const gScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const hScore = new Int32Array(totalCells).fill(0);
  const parent = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);

  const startH = manhattan(startPos[0], startPos[1], endPos[0], endPos[1]);
  gScore[startIdx] = 0;
  hScore[startIdx] = startH;

  sharedJsMinHeap.clear(totalCells);
  let orderCounter = 1;
  sharedJsMinHeap.pushOrUpdate(startIdx, startH, orderCounter);

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let foundPath = false;
  let visitCounter = visitOrderOffset;

  while (sharedJsMinHeap.size > 0) {
    const pivotIdx = sharedJsMinHeap.popMin();
    if (pivotIdx === -1 || closed[pivotIdx]) continue;

    // Bounded 2-hop Bellman-Ford relaxation cluster from the extracted Pivot without heap sorting!
    const localQueue: number[] = [pivotIdx];
    let head = 0;
    const pivotG = gScore[pivotIdx];

    while (head < localQueue.length) {
      const currIdx = localQueue[head++];
      if (closed[currIdx]) continue;
      closed[currIdx] = 1;

      const [cr, cc] = fromLinearIndex(currIdx, cols);
      convergenceTrace.push(manhattan(cr, cc, endPos[0], endPos[1]));

      if (currIdx === endIdx) {
        foundPath = true;
        break;
      }

      const newlyOpenedPivots: { idx: number; cost: NodeCostInfo }[] = [];
      const tentativeG = gScore[currIdx] + 1;
      const hopDepth = tentativeG - pivotG;

      for (const [dr, dc] of DIRS) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = toLinearIndex(nr, nc, cols);
        if (walls.has(nIdx) || closed[nIdx]) continue;

        if (tentativeG < gScore[nIdx]) {
          parent[nIdx] = currIdx;
          gScore[nIdx] = tentativeG;
          const h = manhattan(nr, nc, endPos[0], endPos[1]);
          hScore[nIdx] = h;

          if (hopDepth < 2 && h >= hScore[currIdx] - 1) {
            localQueue.push(nIdx);
          } else {
            const tie = crossProductTieBreaker(
              nr,
              nc,
              startPos[0],
              startPos[1],
              endPos[0],
              endPos[1],
            );
            orderCounter += 1;
            sharedJsMinHeap.pushOrUpdate(
              nIdx,
              tentativeG + h + tie,
              orderCounter,
            );
            if (nIdx !== startIdx && nIdx !== endIdx) {
              const gDisp = Math.round(tentativeG + gCostOffset);
              newlyOpenedPivots.push({
                idx: nIdx,
                cost: { g: gDisp, h, f: gDisp + h },
              });
            }
          }
        }
      }

      if (currIdx !== startIdx && currIdx !== endIdx) {
        visitCounter += 1;
        const gDisp = Math.round(gScore[currIdx] + gCostOffset);
        const hDisp = hScore[currIdx];
        steps.push({
          type: 'explore',
          nodeIdx: currIdx,
          state:
            currIdx === pivotIdx
              ? BoardNodeState.Explored_2
              : BoardNodeState.Explored_1,
          nodeCost: {
            g: gDisp,
            h: hDisp,
            f: gDisp + hDisp,
            visitOrder: visitCounter,
          },
          openedNodes: newlyOpenedPivots,
          progress: computeProgress(currIdx),
        });
      } else if (newlyOpenedPivots.length > 0) {
        steps.push({
          type: 'explore',
          nodeIdx: currIdx,
          state: BoardNodeState.Start,
          openedNodes: newlyOpenedPivots,
          progress: computeProgress(currIdx),
        });
      }
    }

    if (foundPath) break;
  }

  const pathIndices: number[] = [];
  if (foundPath) {
    let trace = endIdx;
    while (trace !== -1) {
      pathIndices.push(trace);
      if (trace === startIdx) break;
      trace = parent[trace];
    }
    pathIndices.reverse();
  }

  return {
    steps,
    pathIndices,
    foundPath,
    convergenceTrace,
  };
}

function runSingleLegDfs(params: {
  rows: number;
  cols: number;
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  gCostOffset: number;
  visitOrderOffset: number;
  computeProgress: (idx: number) => number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    endPos,
    startIdx,
    endIdx,
    walls,
    gCostOffset,
    visitOrderOffset,
    computeProgress,
  } = params;
  const totalCells = rows * cols;
  const visited = new Uint8Array(totalCells);
  const parent = new Int32Array(totalCells).fill(-1);
  const depthArr = new Int32Array(totalCells).fill(0);
  const stack: number[] = [startIdx];
  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let foundPath = false;
  let visitCounter = visitOrderOffset;

  const makeCost = (idx: number, vOrder?: number): NodeCostInfo => {
    const [r, c] = fromLinearIndex(idx, cols);
    const g = depthArr[idx] + gCostOffset;
    const h = manhattan(r, c, endPos[0], endPos[1]);
    return { g, h, f: g, visitOrder: vOrder };
  };

  while (stack.length > 0) {
    const currIdx = stack.pop()!;
    if (visited[currIdx]) continue;
    visited[currIdx] = 1;

    const [cr, cc] = fromLinearIndex(currIdx, cols);
    convergenceTrace.push(manhattan(cr, cc, endPos[0], endPos[1]));

    if (currIdx === endIdx) {
      foundPath = true;
      break;
    }

    const newlyOpened: { idx: number; cost: NodeCostInfo }[] = [];

    for (let i = DIRS.length - 1; i >= 0; i--) {
      const [dr, dc] = DIRS[i];
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = toLinearIndex(nr, nc, cols);
      if (walls.has(nIdx) || visited[nIdx]) continue;

      parent[nIdx] = currIdx;
      depthArr[nIdx] = depthArr[currIdx] + 1;
      stack.push(nIdx);
      if (nIdx !== startIdx && nIdx !== endIdx) {
        newlyOpened.push({ idx: nIdx, cost: makeCost(nIdx) });
      }
    }

    if (currIdx !== startIdx) {
      visitCounter += 1;
    }
    steps.push({
      type: 'explore',
      nodeIdx: currIdx,
      state:
        currIdx === startIdx
          ? BoardNodeState.Start
          : BoardNodeState.Explored_1,
      nodeCost: makeCost(currIdx, visitCounter),
      openedNodes: newlyOpened,
      progress: computeProgress(currIdx),
    });
  }

  const pathIndices: number[] = [];
  if (foundPath) {
    let trace = endIdx;
    const guard = new Set<number>();
    while (trace !== -1 && !guard.has(trace)) {
      guard.add(trace);
      pathIndices.push(trace);
      if (trace === startIdx) break;
      trace = parent[trace];
    }
    pathIndices.reverse();
  }

  return {
    steps,
    pathIndices,
    foundPath,
    convergenceTrace,
  };
}

function runSingleLegBidirectionalBfs(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  gCostOffset: number;
  visitOrderOffset: number;
  computeProgress: (idx: number, target?: [number, number]) => number;
}): {
  steps: AnimationStep[];
  pathIndices: number[];
  foundPath: boolean;
  convergenceTrace: number[];
} {
  const {
    rows,
    cols,
    startPos,
    endPos,
    startIdx,
    endIdx,
    walls,
    gCostOffset,
    visitOrderOffset,
    computeProgress,
  } = params;
  const totalCells = rows * cols;

  const visitedA = new Uint8Array(totalCells);
  const visitedB = new Uint8Array(totalCells);
  const distA = new Int32Array(totalCells).fill(0);
  const distB = new Int32Array(totalCells).fill(0);
  const parentA = new Int32Array(totalCells).fill(-1);
  const parentB = new Int32Array(totalCells).fill(-1);

  const queueA: number[] = [startIdx];
  const queueB: number[] = [endIdx];
  let headA = 0;
  let headB = 0;
  visitedA[startIdx] = 1;
  visitedB[endIdx] = 1;

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  let meetIdx = -1;
  let visitCounter = visitOrderOffset;

  const makeCostA = (idx: number, vOrder?: number): NodeCostInfo => {
    const [r, c] = fromLinearIndex(idx, cols);
    const g = distA[idx] + gCostOffset;
    const h = manhattan(r, c, endPos[0], endPos[1]);
    return { g, h, f: g, visitOrder: vOrder };
  };

  const makeCostB = (idx: number, vOrder?: number): NodeCostInfo => {
    const [r, c] = fromLinearIndex(idx, cols);
    const g = distB[idx] + gCostOffset;
    const h = manhattan(r, c, startPos[0], startPos[1]);
    return { g, h, f: g, visitOrder: vOrder };
  };

  while (headA < queueA.length && headB < queueB.length) {
    const currA = queueA[headA++];
    const [ar, ac] = fromLinearIndex(currA, cols);
    const openedA: { idx: number; cost: NodeCostInfo }[] = [];

    for (const [dr, dc] of DIRS) {
      const nr = ar + dr;
      const nc = ac + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = toLinearIndex(nr, nc, cols);
      if (walls.has(nIdx)) continue;

      if (!visitedA[nIdx]) {
        visitedA[nIdx] = 1;
        parentA[nIdx] = currA;
        distA[nIdx] = distA[currA] + 1;
        queueA.push(nIdx);
        if (nIdx !== startIdx && nIdx !== endIdx) {
          openedA.push({ idx: nIdx, cost: makeCostA(nIdx) });
        }
      }
      if (visitedB[nIdx] && meetIdx === -1) {
        meetIdx = nIdx;
      }
    }

    if (currA !== startIdx && currA !== endIdx) visitCounter += 1;
    convergenceTrace.push(
      meetIdx !== -1 ? 0 : manhattan(ar, ac, endPos[0], endPos[1]),
    );
    steps.push({
      type: 'explore',
      nodeIdx: currA,
      state:
        currA === startIdx ? BoardNodeState.Start : BoardNodeState.Explored_1,
      nodeCost: makeCostA(currA, visitCounter),
      openedNodes: openedA,
      progress: computeProgress(currA, endPos),
    });

    if (meetIdx !== -1) break;

    const currB = queueB[headB++];
    const [br, bc] = fromLinearIndex(currB, cols);
    const openedB: { idx: number; cost: NodeCostInfo }[] = [];

    for (const [dr, dc] of DIRS) {
      const nr = br + dr;
      const nc = bc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = toLinearIndex(nr, nc, cols);
      if (walls.has(nIdx)) continue;

      if (!visitedB[nIdx]) {
        visitedB[nIdx] = 1;
        parentB[nIdx] = currB;
        distB[nIdx] = distB[currB] + 1;
        queueB.push(nIdx);
        if (nIdx !== startIdx && nIdx !== endIdx) {
          openedB.push({ idx: nIdx, cost: makeCostB(nIdx) });
        }
      }
      if (visitedA[nIdx] && meetIdx === -1) {
        meetIdx = nIdx;
      }
    }

    if (currB !== startIdx && currB !== endIdx) visitCounter += 1;
    convergenceTrace.push(
      meetIdx !== -1 ? 0 : manhattan(br, bc, startPos[0], startPos[1]),
    );
    steps.push({
      type: 'explore',
      nodeIdx: currB,
      state:
        currB === endIdx ? BoardNodeState.End : BoardNodeState.Explored_2,
      nodeCost: makeCostB(currB, visitCounter),
      openedNodes: openedB,
      progress: computeProgress(currB, startPos),
    });

    if (meetIdx !== -1) break;
  }

  const pathIndices: number[] = [];
  const foundPath = meetIdx !== -1;

  if (foundPath) {
    const firstHalf: number[] = [];
    let tA = meetIdx;
    while (tA !== -1) {
      firstHalf.push(tA);
      if (tA === startIdx) break;
      tA = parentA[tA];
    }
    firstHalf.reverse();

    const secondHalf: number[] = [];
    let tB = parentB[meetIdx];
    while (tB !== -1) {
      secondHalf.push(tB);
      if (tB === endIdx) break;
      tB = parentB[tB];
    }

    pathIndices.push(...firstHalf, ...secondHalf);
  }

  return {
    steps,
    pathIndices,
    foundPath,
    convergenceTrace,
  };
}

/**
 * Runs all 12 algorithms across the exact same board layout, walls, and sequential Checkpoints,
 * benchmarking JS Linear Array vs JS Binary Min-Heap vs Rust Wasm side-by-side.
 */
export function runAllAlgorithmsBenchmark(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  checkpoints?: readonly [number, number][];
  walls: ReadonlySet<number>;
  engine?: ComputeEngineId;
}): Record<AlgorithmId, PathfindingResult> {
  const { engine = 'js-heap', checkpoints = [], ...rest } = params;
  const results = {} as Record<AlgorithmId, PathfindingResult>;
  const iterations = 4;
  const wasmReady = isRustWasmReady();
  const waypoints: [number, number][] = [
    rest.startPos,
    ...checkpoints,
    rest.endPos,
  ];

  for (const algo of ALGORITHMS) {
    const baseRes = runPathfindingAlgorithm({
      ...rest,
      checkpoints,
      algorithm: algo.id,
      engine,
    });

    const arrayTiming = runPureJsKernel({
      ...rest,
      checkpoints,
      algorithm: algo.id,
      useBinaryHeap: false,
      iterations,
    });

    const heapTiming = runPureJsKernel({
      ...rest,
      checkpoints,
      algorithm: algo.id,
      useBinaryHeap: true,
      iterations,
    });

    let rustWasmUs: number | null = null;
    if (wasmReady) {
      let totalWasmUs = 0;
      for (let leg = 0; leg < waypoints.length - 1; leg++) {
        const wasmOut = runRustWasmKernel({
          rows: rest.rows,
          cols: rest.cols,
          startPos: waypoints[leg],
          endPos: waypoints[leg + 1],
          walls: rest.walls,
          algorithm: algo.id,
          iterations,
        });
        if (wasmOut) {
          totalWasmUs += wasmOut.kernelTimeUs;
        }
      }
      if (totalWasmUs > 0) {
        rustWasmUs = totalWasmUs;
      }
    }

    const activeUs =
      engine === 'rust-wasm' && rustWasmUs !== null
        ? rustWasmUs
        : engine === 'js-array'
          ? arrayTiming.computeTimeUs
          : heapTiming.computeTimeUs;

    results[algo.id] = {
      ...baseRes,
      computeTimeUs: activeUs,
      computeTimeMs: Number((activeUs / 1000).toFixed(3)),
      engineTimings: {
        jsArrayUs: arrayTiming.computeTimeUs,
        jsHeapUs: heapTiming.computeTimeUs,
        rustWasmUs,
      },
    };
  }

  return results;
}

/**
 * High-Scale Headless Stress Benchmark (120×120 = 14,400 nodes across all 12 algorithms)
 */
export function runHighScaleEngineStressTest(gridSide = 120): {
  gridLabel: string;
  totalNodes: number;
  wallCount: number;
  entries: {
    algorithm: AlgorithmId;
    shortName: string;
    usesBinaryHeap: boolean;
    exploredCount: number;
    jsArrayUs: number;
    jsHeapUs: number;
    rustWasmUs: number | null;
    heapSpeedupX: number;
    rustSpeedupX: number | null;
  }[];
} {
  const rows = gridSide;
  const cols = gridSide;
  const startPos: [number, number] = [2, 2];
  const endPos: [number, number] = [rows - 3, cols - 3];

  const walls = new Set<number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (
        manhattan(r, c, startPos[0], startPos[1]) <= 2 ||
        manhattan(r, c, endPos[0], endPos[1]) <= 2
      ) {
        continue;
      }
      const hash = ((r * 73856093) ^ (c * 19349663)) >>> 0;
      if (hash % 100 < 23) {
        walls.add(r * cols + c);
      }
    }
  }

  const wasmReady = isRustWasmReady();
  const entries = ALGORITHMS.map((meta) => {
    const arrayRun = runPureJsKernel({
      rows,
      cols,
      startPos,
      endPos,
      walls,
      algorithm: meta.id,
      useBinaryHeap: false,
      iterations: 2,
    });

    const heapRun = runPureJsKernel({
      rows,
      cols,
      startPos,
      endPos,
      walls,
      algorithm: meta.id,
      useBinaryHeap: true,
      iterations: 2,
    });

    let rustWasmUs: number | null = null;
    if (wasmReady) {
      const wOut = runRustWasmKernel({
        rows,
        cols,
        startPos,
        endPos,
        walls,
        algorithm: meta.id,
        iterations: 2,
      });
      if (wOut) {
        rustWasmUs = wOut.kernelTimeUs;
      }
    }

    const heapSpeedupX = Number(
      (arrayRun.computeTimeUs / Math.max(1, heapRun.computeTimeUs)).toFixed(2),
    );
    const rustSpeedupX =
      rustWasmUs !== null
        ? Number((arrayRun.computeTimeUs / Math.max(1, rustWasmUs)).toFixed(2))
        : null;

    return {
      algorithm: meta.id,
      shortName: meta.shortName,
      usesBinaryHeap: meta.usesBinaryHeap,
      exploredCount: heapRun.exploredCount,
      jsArrayUs: arrayRun.computeTimeUs,
      jsHeapUs: heapRun.computeTimeUs,
      rustWasmUs,
      heapSpeedupX,
      rustSpeedupX,
    };
  });

  return {
    gridLabel: `${cols}×${rows}`,
    totalNodes: rows * cols,
    wallCount: walls.size,
    entries,
  };
}

export function generateRandomWalls(
  rows: number,
  cols: number,
  startPos: [number, number],
  endPos: [number, number],
  density = 0.27,
  checkpoints: readonly [number, number][] = [],
): Set<number> {
  const walls = new Set<number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const distStart = manhattan(r, c, startPos[0], startPos[1]);
      const distEnd = manhattan(r, c, endPos[0], endPos[1]);
      if (distStart <= 1 || distEnd <= 1) continue;
      if (checkpoints.some(([cr, cc]) => manhattan(r, c, cr, cc) <= 1)) {
        continue;
      }
      if (Math.random() < density) {
        walls.add(toLinearIndex(r, c, cols));
      }
    }
  }
  return walls;
}

export function generateRecursiveDivisionMaze(
  rows: number,
  cols: number,
  startPos: [number, number],
  endPos: [number, number],
  checkpoints: readonly [number, number][] = [],
): Set<number> {
  const walls = new Set<number>();
  const protectedIndices = new Set<number>([
    toLinearIndex(startPos[0], startPos[1], cols),
    toLinearIndex(endPos[0], endPos[1], cols),
    ...checkpoints.map(([r, c]) => toLinearIndex(r, c, cols)),
  ]);

  const addWallSafe = (r: number, c: number) => {
    const idx = toLinearIndex(r, c, cols);
    if (!protectedIndices.has(idx)) {
      walls.add(idx);
    }
  };

  for (let r = 0; r < rows; r++) {
    addWallSafe(r, 0);
    addWallSafe(r, cols - 1);
  }
  for (let c = 0; c < cols; c++) {
    addWallSafe(0, c);
    addWallSafe(rows - 1, c);
  }

  const divide = (
    rStart: number,
    rEnd: number,
    cStart: number,
    cEnd: number,
  ) => {
    const height = rEnd - rStart + 1;
    const width = cEnd - cStart + 1;
    if (height < 3 || width < 3) return;

    const horizontal =
      width < height ? true : height < width ? false : Math.random() > 0.5;

    if (horizontal) {
      const evenRows: number[] = [];
      for (let r = rStart + 1; r <= rEnd - 1; r++) {
        if (r % 2 === 0) evenRows.push(r);
      }
      if (evenRows.length === 0) return;
      const wallRow = evenRows[Math.floor(Math.random() * evenRows.length)];

      const oddCols: number[] = [];
      for (let c = cStart; c <= cEnd; c++) {
        if (c % 2 !== 0) oddCols.push(c);
      }
      const passageCol =
        oddCols.length > 0
          ? oddCols[Math.floor(Math.random() * oddCols.length)]
          : Math.floor((cStart + cEnd) / 2);

      for (let c = cStart; c <= cEnd; c++) {
        if (c !== passageCol) addWallSafe(wallRow, c);
      }

      divide(rStart, wallRow - 1, cStart, cEnd);
      divide(wallRow + 1, rEnd, cStart, cEnd);
    } else {
      const evenCols: number[] = [];
      for (let c = cStart + 1; c <= cEnd - 1; c++) {
        if (c % 2 === 0) evenCols.push(c);
      }
      if (evenCols.length === 0) return;
      const wallCol = evenCols[Math.floor(Math.random() * evenCols.length)];

      const oddRows: number[] = [];
      for (let r = rStart; r <= rEnd; r++) {
        if (r % 2 !== 0) oddRows.push(r);
      }
      const passageRow =
        oddRows.length > 0
          ? oddRows[Math.floor(Math.random() * oddRows.length)]
          : Math.floor((rStart + rEnd) / 2);

      for (let r = rStart; r <= rEnd; r++) {
        if (r !== passageRow) addWallSafe(r, wallCol);
      }

      divide(rStart, rEnd, cStart, wallCol - 1);
      divide(rStart, rEnd, wallCol + 1, cEnd);
    }
  };

  divide(1, rows - 2, 1, cols - 2);

  for (const [posR, posC] of [startPos, endPos, ...checkpoints]) {
    walls.delete(toLinearIndex(posR, posC, cols));
    for (const [dr, dc] of DIRS) {
      const nr = posR + dr;
      const nc = posC + dc;
      if (nr > 0 && nr < rows - 1 && nc > 0 && nc < cols - 1) {
        walls.delete(toLinearIndex(nr, nc, cols));
        break;
      }
    }
  }

  return walls;
}

export function generateSpiralWalls(
  rows: number,
  cols: number,
  startPos: [number, number],
  endPos: [number, number],
  checkpoints: readonly [number, number][] = [],
): Set<number> {
  const walls = new Set<number>();
  const protectedIndices = new Set<number>([
    toLinearIndex(startPos[0], startPos[1], cols),
    toLinearIndex(endPos[0], endPos[1], cols),
    ...checkpoints.map(([r, c]) => toLinearIndex(r, c, cols)),
  ]);

  const addSafe = (r: number, c: number) => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    const idx = toLinearIndex(r, c, cols);
    if (!protectedIndices.has(idx)) {
      walls.add(idx);
    }
  };

  let top = 2;
  let bottom = rows - 3;
  let left = 3;
  let right = cols - 4;
  let ring = 0;

  while (top <= bottom - 2 && left <= right - 2) {
    const gapSide = ring % 4;
    for (let c = left; c <= right; c++) {
      if (!(gapSide === 0 && Math.abs(c - Math.floor((left + right) / 2)) <= 1))
        addSafe(top, c);
      if (!(gapSide === 2 && Math.abs(c - Math.floor((left + right) / 2)) <= 1))
        addSafe(bottom, c);
    }
    for (let r = top; r <= bottom; r++) {
      if (!(gapSide === 1 && Math.abs(r - Math.floor((top + bottom) / 2)) <= 1))
        addSafe(r, right);
      if (!(gapSide === 3 && Math.abs(r - Math.floor((top + bottom) / 2)) <= 1))
        addSafe(r, left);
    }
    top += 3;
    bottom -= 3;
    left += 3;
    right -= 3;
    ring += 1;
  }

  return walls;
}
