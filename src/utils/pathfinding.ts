import {
  type AlgorithmId,
  BoardNodeState,
  type TBoardNodeState,
} from '../components/Board/type';

export interface AlgorithmMeta {
  id: AlgorithmId;
  name: string;
  shortName: string;
  badge: string;
  color: string;
  guaranteesShortest: boolean;
  description: string;
}

export const ALGORITHMS: readonly AlgorithmMeta[] = [
  {
    id: 'astar',
    name: 'A* Search',
    shortName: 'A*',
    badge: 'f(n) = g(n) + h(n)',
    color: '#ff7b29',
    guaranteesShortest: true,
    description:
      'Combines exact step cost g(n) from Start with Manhattan heuristic h(n) to Target.',
  },
  {
    id: 'dijkstra',
    name: "Dijkstra's Algorithm",
    shortName: 'Dijkstra',
    badge: 'Cost g(n)',
    color: '#3b82f6',
    guaranteesShortest: true,
    description:
      'Explores outward uniformly by cumulative step distance g(n), guaranteeing the shortest path.',
  },
  {
    id: 'bfs',
    name: 'Breadth-First Search',
    shortName: 'BFS',
    badge: 'Wavefront',
    color: '#10b981',
    guaranteesShortest: true,
    description:
      'Expands layer by layer in an unweighted diamond wavefront; guarantees the shortest route.',
  },
  {
    id: 'greedy',
    name: 'Greedy Best-First',
    shortName: 'Greedy',
    badge: 'Heuristic h(n)',
    color: '#eab308',
    guaranteesShortest: false,
    description:
      'Rushes toward the goal using only heuristic distance h(n). Fast, but can take detours around walls.',
  },
  {
    id: 'bidirectional',
    name: 'Bidirectional Swarm',
    shortName: 'Bi-BFS',
    badge: 'Dual Frontier',
    color: '#8b5cf6',
    guaranteesShortest: true,
    description:
      'Launches two simultaneous wavefronts from Start and Target that meet in the middle.',
  },
  {
    id: 'dfs',
    name: 'Depth-First Search',
    shortName: 'DFS',
    badge: 'Deep Corridor',
    color: '#ec4899',
    guaranteesShortest: false,
    description:
      'Plunges deep along one direction before backtracking. Explores winding corridors rather than shortest paths.',
  },
] as const;

export interface NodeCostInfo {
  /** Exact step distance from Start (or from active frontier origin) */
  g: number;
  /** Manhattan heuristic distance to Target */
  h: number;
  /** Total score f = g + h (or algorithm priority value rounded to int) */
  f: number;
  /** 1-based exploration order when the node was evaluated */
  visitOrder?: number;
  /** 1-based step index along the final shortest path */
  pathOrder?: number;
}

export interface AnimationStep {
  type: 'explore' | 'path';
  /** Linear cell index (row * cols + col) */
  nodeIdx: number;
  /** Target visual state for nodeIdx */
  state: TBoardNodeState;
  /** Cost info for nodeIdx */
  nodeCost?: NodeCostInfo;
  /** Newly queued frontier (open) neighbors discovered during this step, with their cost info */
  openedNodes: { idx: number; cost: NodeCostInfo }[];
  /** Normalized [0..1] closeness to target (used for audio pitch & visual feedback) */
  progress: number;
}

export interface PathfindingResult {
  algorithm: AlgorithmId;
  steps: AnimationStep[];
  pathIndices: number[];
  foundPath: boolean;
  /** Number of nodes evaluated/closed during search */
  exploredCount: number;
  /** Total unique nodes ever added to the open frontier */
  totalOpenedCount: number;
  /** Remaining open frontier nodes still queued when search ended */
  remainingOpenCount: number;
  /** Number of steps in the final tracked shortest path */
  pathLength: number;
  /** Number of walls on the board during this run */
  wallCount: number;
  /** Ratio of pathLength / exploredCount as a percentage [0..100] */
  efficiencyPct: number;
  /** Execution time in milliseconds (high-precision) */
  computeTimeMs: number;
  /** Execution time in microseconds */
  computeTimeUs: number;
  /** Remaining Manhattan distance to Target at each exploration step (for convergence chart) */
  convergenceTrace: number[];
}

const DIRS: readonly [number, number][] = [
  [-1, 0], // Up
  [0, 1], // Right
  [1, 0], // Down
  [0, -1], // Left
];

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

/**
 * Cross-product tie-breaker nudges A* to prefer clean straight-line paths toward the goal
 */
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
 * Ensures fast mouse dragging never skips cells between frames.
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

export function runPathfindingAlgorithm(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  walls: ReadonlySet<number>;
  algorithm: AlgorithmId;
}): PathfindingResult {
  const t0 = performance.now();
  const { rows, cols, startPos, endPos, walls, algorithm } = params;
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
    return runBidirectionalBfs({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      t0,
      computeProgress,
    });
  }

  if (algorithm === 'dfs') {
    return runDfs({
      rows,
      cols,
      startPos,
      endPos,
      startIdx,
      endIdx,
      walls,
      t0,
      computeProgress,
    });
  }

  // Unified Priority / FIFO search for A*, Dijkstra, BFS, Greedy Best-First
  const gScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const fScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const hScore = new Int32Array(totalCells).fill(0);
  const parent = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);
  const inOpen = new Uint8Array(totalCells);

  const startH = manhattan(startPos[0], startPos[1], endPos[0], endPos[1]);
  gScore[startIdx] = 0;
  hScore[startIdx] = startH;
  fScore[startIdx] =
    algorithm === 'astar' || algorithm === 'greedy' ? startH : 0;

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  const openedSet = new Set<number>();
  let foundPath = false;
  let discoveryOrder = 0;
  let visitCounter = 0;
  const orderTie = new Int32Array(totalCells);

  const buildCostInfo = (idx: number, vOrder?: number): NodeCostInfo => {
    const g = Number.isFinite(gScore[idx]) ? Math.round(gScore[idx]) : 0;
    const h = hScore[idx];
    const f =
      algorithm === 'astar'
        ? g + h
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

  while (openList.length > 0) {
    let currIdx = -1;

    if (algorithm === 'bfs') {
      currIdx = openList.shift()!;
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

    if (closed[currIdx]) continue;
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
            openedSet.add(nIdx);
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

        if (algorithm === 'astar') {
          fScore[nIdx] = tentativeG + h + tie;
        } else if (algorithm === 'greedy') {
          fScore[nIdx] = h + tie;
        } else {
          // Dijkstra
          fScore[nIdx] = tentativeG + tie * 0.1;
        }

        if (!inOpen[nIdx]) {
          inOpen[nIdx] = 1;
          discoveryOrder += 1;
          orderTie[nIdx] = discoveryOrder;
          openList.push(nIdx);
        }
        if (nIdx !== startIdx && nIdx !== endIdx) {
          newlyOpened.push({
            idx: nIdx,
            cost: buildCostInfo(nIdx),
          });
          openedSet.add(nIdx);
        }
      }
    }

    if (currIdx !== startIdx && currIdx !== endIdx) {
      visitCounter += 1;
      const ringState =
        Math.round(gScore[currIdx]) % 6 === 0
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
        nodeCost: buildCostInfo(currIdx, 0),
        openedNodes: newlyOpened,
        progress: computeProgress(currIdx),
      });
    }
  }

  // Reconstruct shortest path from Start -> End
  const pathIndices: number[] = [];
  if (foundPath) {
    let trace = endIdx;
    while (trace !== -1) {
      pathIndices.push(trace);
      if (trace === startIdx) break;
      trace = parent[trace];
    }
    pathIndices.reverse();

    const innerLen = Math.max(1, pathIndices.length);
    pathIndices.forEach((pIdx, index) => {
      if (pIdx !== startIdx && pIdx !== endIdx) {
        const baseCost = buildCostInfo(pIdx);
        steps.push({
          type: 'path',
          nodeIdx: pIdx,
          state: BoardNodeState.Path,
          nodeCost: {
            ...baseCost,
            pathOrder: index,
          },
          openedNodes: [],
          progress: index / innerLen,
        });
      }
    });
  }

  const elapsedMs = performance.now() - t0;
  const exploredCount = steps.filter(
    (s) =>
      s.type === 'explore' && s.nodeIdx !== startIdx && s.nodeIdx !== endIdx,
  ).length;
  const pathLength = foundPath ? Math.max(0, pathIndices.length - 1) : 0;
  const remainingOpenCount = Math.max(0, openedSet.size - exploredCount);
  const efficiencyPct =
    exploredCount > 0
      ? Number(Math.min(100, (pathLength / exploredCount) * 100).toFixed(1))
      : 0;

  return {
    algorithm,
    steps,
    pathIndices,
    foundPath,
    exploredCount,
    totalOpenedCount: openedSet.size,
    remainingOpenCount,
    pathLength,
    wallCount: walls.size,
    efficiencyPct,
    computeTimeMs: Number(elapsedMs.toFixed(3)),
    computeTimeUs: Math.max(1, Math.round(elapsedMs * 1000)),
    convergenceTrace,
  };
}

function runDfs(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  t0: number;
  computeProgress: (idx: number) => number;
}): PathfindingResult {
  const {
    rows,
    cols,
    endPos,
    startIdx,
    endIdx,
    walls,
    t0,
    computeProgress,
  } = params;
  const totalCells = rows * cols;
  const visited = new Uint8Array(totalCells);
  const parent = new Int32Array(totalCells).fill(-1);
  const depthArr = new Int32Array(totalCells).fill(0);
  const stack: number[] = [startIdx];
  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  const openedSet = new Set<number>();
  let foundPath = false;
  let visitCounter = 0;

  const makeCost = (idx: number, vOrder?: number): NodeCostInfo => {
    const [r, c] = fromLinearIndex(idx, cols);
    const g = depthArr[idx];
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
        openedSet.add(nIdx);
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

    const innerLen = Math.max(1, pathIndices.length);
    pathIndices.forEach((pIdx, index) => {
      if (pIdx !== startIdx && pIdx !== endIdx) {
        steps.push({
          type: 'path',
          nodeIdx: pIdx,
          state: BoardNodeState.Path,
          nodeCost: {
            ...makeCost(pIdx),
            g: index,
            f: index,
            pathOrder: index,
          },
          openedNodes: [],
          progress: index / innerLen,
        });
      }
    });
  }

  const elapsedMs = performance.now() - t0;
  const exploredCount = steps.filter(
    (s) =>
      s.type === 'explore' && s.nodeIdx !== startIdx && s.nodeIdx !== endIdx,
  ).length;
  const pathLength = foundPath ? Math.max(0, pathIndices.length - 1) : 0;
  const remainingOpenCount = Math.max(0, openedSet.size - exploredCount);
  const efficiencyPct =
    exploredCount > 0
      ? Number(Math.min(100, (pathLength / exploredCount) * 100).toFixed(1))
      : 0;

  return {
    algorithm: 'dfs',
    steps,
    pathIndices,
    foundPath,
    exploredCount,
    totalOpenedCount: openedSet.size,
    remainingOpenCount,
    pathLength,
    wallCount: walls.size,
    efficiencyPct,
    computeTimeMs: Number(elapsedMs.toFixed(3)),
    computeTimeUs: Math.max(1, Math.round(elapsedMs * 1000)),
    convergenceTrace,
  };
}

function runBidirectionalBfs(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  startIdx: number;
  endIdx: number;
  walls: ReadonlySet<number>;
  t0: number;
  computeProgress: (idx: number, target?: [number, number]) => number;
}): PathfindingResult {
  const {
    rows,
    cols,
    startPos,
    endPos,
    startIdx,
    endIdx,
    walls,
    t0,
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
  visitedA[startIdx] = 1;
  visitedB[endIdx] = 1;

  const steps: AnimationStep[] = [];
  const convergenceTrace: number[] = [];
  const openedSet = new Set<number>();
  let meetIdx = -1;
  let visitCounter = 0;

  const makeCostA = (idx: number, vOrder?: number): NodeCostInfo => {
    const [r, c] = fromLinearIndex(idx, cols);
    const g = distA[idx];
    const h = manhattan(r, c, endPos[0], endPos[1]);
    return { g, h, f: g, visitOrder: vOrder };
  };

  const makeCostB = (idx: number, vOrder?: number): NodeCostInfo => {
    const [r, c] = fromLinearIndex(idx, cols);
    const g = distB[idx];
    const h = manhattan(r, c, startPos[0], startPos[1]);
    return { g, h, f: g, visitOrder: vOrder };
  };

  while (queueA.length > 0 && queueB.length > 0) {
    // Step from Start frontier (Explored_1)
    const currA = queueA.shift()!;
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
          openedSet.add(nIdx);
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

    // Step from Target frontier (Explored_2)
    const currB = queueB.shift()!;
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
          openedSet.add(nIdx);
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
    const innerLen = Math.max(1, pathIndices.length);
    pathIndices.forEach((pIdx, index) => {
      if (pIdx !== startIdx && pIdx !== endIdx) {
        steps.push({
          type: 'path',
          nodeIdx: pIdx,
          state: BoardNodeState.Path,
          nodeCost: {
            ...makeCostA(pIdx),
            g: index,
            f: index,
            pathOrder: index,
          },
          openedNodes: [],
          progress: index / innerLen,
        });
      }
    });
  }

  const elapsedMs = performance.now() - t0;
  const exploredCount = steps.filter(
    (s) =>
      s.type === 'explore' && s.nodeIdx !== startIdx && s.nodeIdx !== endIdx,
  ).length;
  const pathLength = foundPath ? Math.max(0, pathIndices.length - 1) : 0;
  const remainingOpenCount = Math.max(0, openedSet.size - exploredCount);
  const efficiencyPct =
    exploredCount > 0
      ? Number(Math.min(100, (pathLength / exploredCount) * 100).toFixed(1))
      : 0;

  return {
    algorithm: 'bidirectional',
    steps,
    pathIndices,
    foundPath,
    exploredCount,
    totalOpenedCount: openedSet.size,
    remainingOpenCount,
    pathLength,
    wallCount: walls.size,
    efficiencyPct,
    computeTimeMs: Number(elapsedMs.toFixed(3)),
    computeTimeUs: Math.max(1, Math.round(elapsedMs * 1000)),
    convergenceTrace,
  };
}

/**
 * Runs all 6 algorithms across the exact same board layout & walls for direct ECharts comparison.
 * Performs 5 warm-up + measurement iterations per algorithm for stable sub-millisecond timing.
 */
export function runAllAlgorithmsBenchmark(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  walls: ReadonlySet<number>;
}): Record<AlgorithmId, PathfindingResult> {
  const results = {} as Record<AlgorithmId, PathfindingResult>;
  const iterations = 5;

  for (const algo of ALGORITHMS) {
    let lastRes: PathfindingResult | null = null;
    const tStart = performance.now();
    for (let k = 0; k < iterations; k++) {
      lastRes = runPathfindingAlgorithm({
        ...params,
        algorithm: algo.id,
      });
    }
    const avgMs = (performance.now() - tStart) / iterations;
    if (lastRes) {
      results[algo.id] = {
        ...lastRes,
        computeTimeMs: Number(avgMs.toFixed(3)),
        computeTimeUs: Math.max(1, Math.round(avgMs * 1000)),
      };
    }
  }

  return results;
}

/**
 * Generates random scattered walls while keeping Start and End and their immediate neighbors clear.
 */
export function generateRandomWalls(
  rows: number,
  cols: number,
  startPos: [number, number],
  endPos: [number, number],
  density = 0.27,
): Set<number> {
  const walls = new Set<number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const distStart = manhattan(r, c, startPos[0], startPos[1]);
      const distEnd = manhattan(r, c, endPos[0], endPos[1]);
      if (distStart <= 1 || distEnd <= 1) continue;
      if (Math.random() < density) {
        walls.add(toLinearIndex(r, c, cols));
      }
    }
  }
  return walls;
}

/**
 * Recursive Division Maze Generator
 */
export function generateRecursiveDivisionMaze(
  rows: number,
  cols: number,
  startPos: [number, number],
  endPos: [number, number],
): Set<number> {
  const walls = new Set<number>();
  const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
  const endIdx = toLinearIndex(endPos[0], endPos[1], cols);

  const addWallSafe = (r: number, c: number) => {
    const idx = toLinearIndex(r, c, cols);
    if (idx !== startIdx && idx !== endIdx) {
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

  for (const [posR, posC] of [startPos, endPos]) {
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

/**
 * Generates an architectural spiral obstacle course great for comparing Greedy vs A* vs BFS
 */
export function generateSpiralWalls(
  rows: number,
  cols: number,
  startPos: [number, number],
  endPos: [number, number],
): Set<number> {
  const walls = new Set<number>();
  const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
  const endIdx = toLinearIndex(endPos[0], endPos[1], cols);

  const addSafe = (r: number, c: number) => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    const idx = toLinearIndex(r, c, cols);
    if (idx !== startIdx && idx !== endIdx) {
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
