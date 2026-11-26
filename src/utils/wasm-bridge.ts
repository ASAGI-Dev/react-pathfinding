import { type AlgorithmId } from '../components/Board/type';

export interface RustWasmExports {
  memory: WebAssembly.Memory;
  wasm_get_walls_ptr: () => number;
  wasm_get_explored_ptr: () => number;
  wasm_get_path_ptr: () => number;
  wasm_get_g_score_ptr: () => number;
  wasm_get_h_score_ptr: () => number;
  wasm_get_explored_count: () => number;
  wasm_get_opened_count: () => number;
  wasm_get_path_len: () => number;
  wasm_solve: (
    rows: number,
    cols: number,
    startR: number,
    startC: number,
    endR: number,
    endC: number,
    algoCode: number,
  ) => number;
}

const ALGO_TO_CODE: Record<AlgorithmId, number> = {
  astar: 0,
  dijkstra: 1,
  bfs: 2,
  greedy: 3,
  bidirectional: 4,
  dfs: 5,
  'weighted-astar': 6,
  'bi-astar': 7,
  jps: 8,
  'theta-star': 9,
  'hpa-star': 10,
  'duan-mao': 11,
};

let wasmExports: RustWasmExports | null = null;
let loadPromise: Promise<RustWasmExports | null> | null = null;

/**
 * Loads and instantiates `/wasm/rust_pathfinding.wasm` (compiled from `rust-pathfinding/src/lib.rs`)
 */
export async function initRustWasmEngine(): Promise<RustWasmExports | null> {
  if (wasmExports) return wasmExports;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const response = await fetch('/wasm/rust_pathfinding.wasm');
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      wasmExports = instance.exports as unknown as RustWasmExports;
      return wasmExports;
    } catch {
      return null;
    }
  })();

  return loadPromise;
}

export function isRustWasmReady(): boolean {
  return wasmExports !== null;
}

export interface WasmSolveRawOutput {
  foundPath: boolean;
  exploredCount: number;
  openedCount: number;
  pathIndices: number[];
  exploredOrder: number[];
  gScores: Int32Array;
  hScores: Int32Array;
  kernelTimeMs: number;
  kernelTimeUs: number;
}

/**
 * Executes the pathfinding kernel inside Rust WebAssembly using Zero-Copy Shared Linear Memory.
 */
export function runRustWasmKernel(params: {
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  walls: ReadonlySet<number>;
  algorithm: AlgorithmId;
  iterations?: number;
}): WasmSolveRawOutput | null {
  if (!wasmExports) return null;

  const {
    rows,
    cols,
    startPos,
    endPos,
    walls,
    algorithm,
    iterations = 1,
  } = params;
  const totalCells = rows * cols;
  const algoCode = ALGO_TO_CODE[algorithm];

  // Zero-Copy write directly into Rust's WALLS buffer in WebAssembly.Memory
  const wallsPtr = wasmExports.wasm_get_walls_ptr();
  const wallsView = new Uint8Array(
    wasmExports.memory.buffer,
    wallsPtr,
    totalCells,
  );
  wallsView.fill(0);
  walls.forEach((idx) => {
    if (idx >= 0 && idx < totalCells) {
      wallsView[idx] = 1;
    }
  });

  // Measure pure Rust Wasm kernel execution
  let foundInt = 0;
  const t0 = performance.now();
  for (let i = 0; i < iterations; i++) {
    foundInt = wasmExports.wasm_solve(
      rows,
      cols,
      startPos[0],
      startPos[1],
      endPos[0],
      endPos[1],
      algoCode,
    );
  }
  const avgMs = (performance.now() - t0) / iterations;

  const exploredCount = wasmExports.wasm_get_explored_count();
  const openedCount = wasmExports.wasm_get_opened_count();
  const pathLen = wasmExports.wasm_get_path_len();

  const memBuf = wasmExports.memory.buffer;
  const exploredView = new Int32Array(
    memBuf,
    wasmExports.wasm_get_explored_ptr(),
    exploredCount,
  );
  const pathView = new Int32Array(
    memBuf,
    wasmExports.wasm_get_path_ptr(),
    pathLen,
  );
  const gView = new Int32Array(
    memBuf,
    wasmExports.wasm_get_g_score_ptr(),
    totalCells,
  );
  const hView = new Int32Array(
    memBuf,
    wasmExports.wasm_get_h_score_ptr(),
    totalCells,
  );

  return {
    foundPath: foundInt === 1,
    exploredCount,
    openedCount,
    pathIndices: Array.from(pathView),
    exploredOrder: Array.from(exploredView),
    gScores: new Int32Array(gView),
    hScores: new Int32Array(hView),
    kernelTimeMs: Number(avgMs.toFixed(4)),
    kernelTimeUs: Math.max(1, Math.round(avgMs * 1000)),
  };
}
