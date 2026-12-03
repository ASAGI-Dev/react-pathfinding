import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { Vector3 } from 'three';
import { useMediaQuery } from 'usehooks-ts';

import { cn } from '../../utils/helper';
import {
  ALGORITHMS,
  type AnimationStep,
  type NodeCostInfo,
  type PathfindingResult,
  generateRandomWalls,
  generateRecursiveDivisionMaze,
  generateSpiralWalls,
  runAllAlgorithmsBenchmark,
  runPathfindingAlgorithm,
  toLinearIndex,
} from '../../utils/pathfinding';
import { soundEngine } from '../../utils/sound-engine';
import { THEMES } from '../../utils/themes';
import { initRustWasmEngine } from '../../utils/wasm-bridge';

import {
  type AlgorithmId,
  BoardNodeState,
  type CameraMode,
  type ComputeEngineId,
  type DrawTool,
  type NodeLabelMode,
  type RunStatus,
  type SpeedId,
  type TBoardNodeState,
  type ThemeId,
} from '../Board/type';

import Grid3F, { type ComparisonPathOverlay, TILE_STEP } from './Grid3F';

// Code-split heavy optional panels so ECharts (~1MB) and the Interactive Handbook
// are only downloaded on-demand when the user opens them!
const BenchmarkDrawer = lazy(() => import('./BenchmarkDrawer'));
const LearnGuideModal = lazy(() => import('./LearnGuideModal'));

interface GridPreset {
  id: string;
  label: string;
  rows: number;
  cols: number;
}

const GRID_PRESETS: readonly GridPreset[] = [
  { id: 'small', label: '16×10', rows: 10, cols: 16 },
  { id: 'standard', label: '22×14', rows: 14, cols: 22 },
  { id: 'large', label: '32×20', rows: 20, cols: 32 },
  { id: 'massive', label: '44×26', rows: 26, cols: 44 },
  { id: 'ultra', label: '60×34 (2K GPU)', rows: 34, cols: 60 },
] as const;

const SPEED_CONFIG: Record<
  SpeedId,
  { label: string; intervalMs: number; stepsPerTick: number }
> = {
  slow: { label: 'Slow', intervalMs: 55, stepsPerTick: 1 },
  normal: { label: 'Normal', intervalMs: 22, stepsPerTick: 1 },
  fast: { label: 'Fast', intervalMs: 16, stepsPerTick: 4 },
  instant: { label: 'Instant', intervalMs: 0, stepsPerTick: 99999 },
};

const LABEL_MODES: readonly { id: NodeLabelMode; label: string }[] = [
  { id: 'cost', label: 'Cost (f/g/h)' },
  { id: 'order', label: 'Order #' },
  { id: 'path', label: 'Path Steps' },
  { id: 'off', label: 'Off' },
] as const;

const ENGINE_OPTIONS: readonly {
  id: ComputeEngineId;
  label: string;
  title: string;
}[] = [
  {
    id: 'rust-wasm',
    label: '🦀 Rust Wasm',
    title:
      'Zero-Copy WebAssembly + Flat Binary Min-Heap compiled from rust-pathfinding/src/lib.rs',
  },
  {
    id: 'js-heap',
    label: '⚡ JS Binary Heap',
    title:
      'V8 TypedArray Flat Binary Min-Heap O(log N) (Sebastian Lague Heap Optimization)',
  },
  {
    id: 'js-array',
    label: 'JS Array O(N)',
    title: 'Baseline O(N) linear array scan + splice',
  },
] as const;

const THEME_IDS: readonly ThemeId[] = [
  'motorways-day',
  'motorways-night',
  'classic-indigo',
  'night-city',
  'nature-forest',
  'nature-autumn',
] as const;

interface CameraRigProps {
  rows: number;
  cols: number;
  cameraMode: CameraMode;
}

const CameraRig: React.FC<CameraRigProps> = ({ rows, cols, cameraMode }) => {
  const { camera } = useThree();

  useEffect(() => {
    const maxSpan = Math.max(cols * TILE_STEP, rows * TILE_STEP * 1.35);
    const dist = Math.max(12, maxSpan * 0.86);

    if (cameraMode === 'top-down') {
      camera.position.set(0, dist * 1.06, 0.01);
    } else {
      camera.position.set(0, dist * 0.82, dist * 0.54);
    }
    camera.lookAt(new Vector3(0, 0, 0));
    camera.updateProjectionMatrix();
  }, [rows, cols, cameraMode, camera]);

  return null;
};

const Board3F: React.FC = () => {
  const isDesktopWide = useMediaQuery('(min-width: 1180px)');
  const isMobile = useMediaQuery('(max-width: 767px)');

  const [presetId, setPresetId] = useState<string>('standard');
  const currentPreset = useMemo(
    () => GRID_PRESETS.find((p) => p.id === presetId) ?? GRID_PRESETS[1],
    [presetId],
  );
  const { rows, cols } = currentPreset;

  const [startPos, setStartPos] = useState<[number, number]>([
    Math.floor(rows / 2),
    Math.max(1, Math.floor(cols * 0.16)),
  ]);
  const [endPos, setEndPos] = useState<[number, number]>([
    Math.floor(rows / 2),
    Math.min(cols - 2, Math.floor(cols * 0.84)),
  ]);

  const [checkpoints, setCheckpoints] = useState<[number, number][]>([]);
  const [checkpointBurstTrigger, setCheckpointBurstTrigger] = useState<{
    cpNumber: number;
    nonce: number;
  } | null>(null);

  const [walls, setWalls] = useState<Set<number>>(() => new Set());
  const [visualStates, setVisualStates] = useState<
    Map<number, TBoardNodeState>
  >(() => new Map());
  const [nodeCosts, setNodeCosts] = useState<Map<number, NodeCostInfo>>(
    () => new Map(),
  );
  const [trackedPath, setTrackedPath] = useState<number[]>([]);

  const [algorithm, setAlgorithm] = useState<AlgorithmId>('astar');
  const [computeEngine, setComputeEngine] =
    useState<ComputeEngineId>('rust-wasm');
  const [wasmReady, setWasmReady] = useState<boolean>(false);
  const [runStatus, setRunStatus] = useState<RunStatus>('idle');
  const [speed, setSpeed] = useState<SpeedId>('normal');
  const [labelMode, setLabelMode] = useState<NodeLabelMode>('cost');
  const [themeId, setThemeId] = useState<ThemeId>('motorways-day');
  const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
  const [freeOrbit, setFreeOrbit] = useState<boolean>(false);
  const [drawTool, setDrawTool] = useState<DrawTool>('wall');
  const [isBoardDragging, setIsBoardDragging] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [celebrationTrigger, setCelebrationTrigger] = useState<number>(0);

  // Apache ECharts Benchmark & Layout Mode (70:30 Docked Sidebar vs Floating) + Learn Guide Modal
  const [isBenchmarkOpen, setIsBenchmarkOpen] = useState<boolean>(false);
  const [isLearnGuideOpen, setIsLearnGuideOpen] = useState<boolean>(false);
  const [preferDockedSidebar, setPreferDockedSidebar] = useState<boolean>(true);
  const [showAllPaths3D, setShowAllPaths3D] = useState<boolean>(false);
  const [benchmarkResults, setBenchmarkResults] = useState<
    Partial<Record<AlgorithmId, PathfindingResult>>
  >({});

  const isDockedSidebar =
    isBenchmarkOpen && isDesktopWide && preferDockedSidebar;

  useEffect(() => {
    void initRustWasmEngine().then((exports) => {
      if (exports) {
        setWasmReady(true);
      } else {
        setComputeEngine('js-heap');
      }
    });
  }, []);

  const stepsRef = useRef<AnimationStep[]>([]);
  const fullPathIndicesRef = useRef<number[]>([]);
  const stepCursorRef = useRef<number>(0);
  const foundPathRef = useRef<boolean>(false);
  const activeRunResultRef = useRef<PathfindingResult | null>(null);
  const visualStatesRef = useRef<Map<number, TBoardNodeState>>(new Map());
  const nodeCostsRef = useRef<Map<number, NodeCostInfo>>(new Map());
  const activePathRef = useRef<number[]>([]);

  const [metrics, setMetrics] = useState<{
    openCount: number;
    exploredCount: number;
    pathLength: number;
    computeTimeMs: number;
    computeTimeUs: number;
    foundPath: boolean | null;
  }>({
    openCount: 0,
    exploredCount: 0,
    pathLength: 0,
    computeTimeMs: 0,
    computeTimeUs: 0,
    foundPath: null,
  });

  const theme = THEMES[themeId];
  const currentAlgoMeta = useMemo(
    () => ALGORITHMS.find((a) => a.id === algorithm) ?? ALGORITHMS[0],
    [algorithm],
  );

  const comparisonPaths = useMemo<ComparisonPathOverlay[]>(() => {
    if (!showAllPaths3D) return [];
    const list: ComparisonPathOverlay[] = [];
    for (const meta of ALGORITHMS) {
      const res = benchmarkResults[meta.id];
      if (res && res.foundPath && res.pathIndices.length >= 2) {
        list.push({
          algorithm: meta.id,
          shortName: meta.shortName,
          color: meta.color,
          pathIndices: res.ribbonWaypoints ?? res.pathIndices,
        });
      }
    }
    return list;
  }, [showAllPaths3D, benchmarkResults]);

  const clearPathOverlay = useCallback((playSfx = false) => {
    stepsRef.current = [];
    fullPathIndicesRef.current = [];
    stepCursorRef.current = 0;
    activeRunResultRef.current = null;
    visualStatesRef.current = new Map();
    nodeCostsRef.current = new Map();
    activePathRef.current = [];
    setVisualStates(new Map());
    setNodeCosts(new Map());
    setTrackedPath([]);
    setShowAllPaths3D(false);
    setRunStatus('idle');
    setMetrics({
      openCount: 0,
      exploredCount: 0,
      pathLength: 0,
      computeTimeMs: 0,
      computeTimeUs: 0,
      foundPath: null,
    });
    if (playSfx) {
      soundEngine.playReset();
    }
  }, []);

  const applyStepsUpTo = useCallback(
    (targetStepIndex: number, playAudio: boolean) => {
      const steps = stepsRef.current;
      const fromCursor = stepCursorRef.current;
      const toCursor = Math.min(steps.length, targetStepIndex);

      const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
      const endIdx = toLinearIndex(endPos[0], endPos[1], cols);

      const vMap = visualStatesRef.current;
      const cMap = nodeCostsRef.current;
      let latestStep: AnimationStep | null = null;
      let newlyReachedCpNumber: number | null = null;

      for (let i = fromCursor; i < toCursor; i++) {
        const step = steps[i];
        if (!step) continue;
        latestStep = step;

        if (step.reachedCheckpointNumber) {
          newlyReachedCpNumber = step.reachedCheckpointNumber;
        }

        for (const opened of step.openedNodes) {
          if (opened.idx === startIdx || opened.idx === endIdx) continue;
          const existing = vMap.get(opened.idx);
          if (
            !existing ||
            existing === BoardNodeState.Default ||
            existing === BoardNodeState.Open
          ) {
            vMap.set(opened.idx, BoardNodeState.Open);
            cMap.set(opened.idx, opened.cost);
          }
        }

        if (step.nodeIdx !== startIdx && step.nodeIdx !== endIdx) {
          vMap.set(step.nodeIdx, step.state);
          if (step.nodeCost) {
            const prevCost = cMap.get(step.nodeIdx);
            cMap.set(step.nodeIdx, {
              ...prevCost,
              ...step.nodeCost,
            });
          }
        }

        if (step.type === 'path') {
          if (activePathRef.current.length === 0) {
            activePathRef.current = [startIdx];
          }
          activePathRef.current.push(step.nodeIdx);
        }
      }

      stepCursorRef.current = toCursor;

      if (newlyReachedCpNumber !== null) {
        setCheckpointBurstTrigger({
          cpNumber: newlyReachedCpNumber,
          nonce: performance.now(),
        });
        if (playAudio) {
          soundEngine.playCheckpointReached(newlyReachedCpNumber);
        }
      }

      if (
        toCursor >= steps.length &&
        foundPathRef.current &&
        fullPathIndicesRef.current.length > 0
      ) {
        const finalRibbon =
          activeRunResultRef.current?.ribbonWaypoints ??
          fullPathIndicesRef.current;
        activePathRef.current = [...finalRibbon];
      }

      if (playAudio && latestStep && newlyReachedCpNumber === null) {
        if (latestStep.type === 'path') {
          const totalPathSteps = Math.max(
            1,
            fullPathIndicesRef.current.length - 2,
          );
          const currentPathIdx = Math.round(
            latestStep.progress * totalPathSteps,
          );
          soundEngine.playPathNode(currentPathIdx, totalPathSteps);
        } else {
          soundEngine.playExploreNode(latestStep.progress);
          if (latestStep.openedNodes.length > 0) {
            soundEngine.playOpenNode(latestStep.progress);
          }
        }
      }

      let openCnt = 0;
      let exploredCnt = 0;
      let pathCnt = 0;
      vMap.forEach((st) => {
        if (st === BoardNodeState.Open) openCnt += 1;
        else if (
          st === BoardNodeState.Explored_1 ||
          st === BoardNodeState.Explored_2
        )
          exploredCnt += 1;
        else if (st === BoardNodeState.Path) pathCnt += 1;
      });

      setVisualStates(new Map(vMap));
      setNodeCosts(new Map(cMap));
      setTrackedPath(
        activePathRef.current.length >= 2 ? [...activePathRef.current] : [],
      );

      const isComplete = toCursor >= steps.length;
      setMetrics((m) => ({
        ...m,
        openCount: openCnt,
        exploredCount: exploredCnt,
        pathLength:
          isComplete && foundPathRef.current
            ? Math.max(0, fullPathIndicesRef.current.length - 1)
            : pathCnt > 0
              ? pathCnt
              : 0,
        foundPath: isComplete ? foundPathRef.current : m.foundPath,
      }));

      if (isComplete) {
        setRunStatus('finished');
        soundEngine.playFinished(foundPathRef.current);

        if (foundPathRef.current) {
          setCelebrationTrigger((c) => c + 1);
        }

        const finishedRes = activeRunResultRef.current;
        if (finishedRes) {
          setBenchmarkResults((prev) => ({
            ...prev,
            [finishedRes.algorithm]: finishedRes,
          }));
        }
      }
    },
    [startPos, endPos, cols],
  );

  const displayResultInstantly = useCallback(
    (result: PathfindingResult) => {
      stepsRef.current = result.steps;
      fullPathIndicesRef.current = result.pathIndices;
      foundPathRef.current = result.foundPath;
      activeRunResultRef.current = result;
      stepCursorRef.current = 0;
      visualStatesRef.current = new Map();
      nodeCostsRef.current = new Map();
      activePathRef.current = [];

      setMetrics({
        openCount: 0,
        exploredCount: 0,
        pathLength: 0,
        computeTimeMs: result.computeTimeMs,
        computeTimeUs: result.computeTimeUs,
        foundPath: result.foundPath,
      });

      applyStepsUpTo(result.steps.length, false);
    },
    [applyStepsUpTo],
  );

  const startNewRun = useCallback(() => {
    const result = runPathfindingAlgorithm({
      rows,
      cols,
      startPos,
      endPos,
      checkpoints,
      walls,
      algorithm,
      engine: computeEngine,
    });

    stepsRef.current = result.steps;
    fullPathIndicesRef.current = result.pathIndices;
    foundPathRef.current = result.foundPath;
    activeRunResultRef.current = result;
    stepCursorRef.current = 0;
    visualStatesRef.current = new Map();
    nodeCostsRef.current = new Map();
    activePathRef.current = [];

    setVisualStates(new Map());
    setNodeCosts(new Map());
    setTrackedPath([]);
    setMetrics({
      openCount: 0,
      exploredCount: 0,
      pathLength: 0,
      computeTimeMs: result.computeTimeMs,
      computeTimeUs: result.computeTimeUs,
      foundPath: null,
    });

    if (speed === 'instant' || result.steps.length === 0) {
      applyStepsUpTo(result.steps.length, false);
      return;
    }

    soundEngine.playStart();
    setRunStatus('running');
  }, [
    rows,
    cols,
    startPos,
    endPos,
    checkpoints,
    walls,
    algorithm,
    computeEngine,
    speed,
    applyStepsUpTo,
  ]);

  const handleRunAllBenchmark = useCallback(() => {
    const allResults = runAllAlgorithmsBenchmark({
      rows,
      cols,
      startPos,
      endPos,
      checkpoints,
      walls,
      engine: computeEngine,
    });
    setBenchmarkResults(allResults);
    setIsBenchmarkOpen(true);

    const activeRes = allResults[algorithm] ?? allResults.astar;
    if (activeRes) {
      displayResultInstantly(activeRes);
    }
  }, [
    rows,
    cols,
    startPos,
    endPos,
    checkpoints,
    walls,
    computeEngine,
    algorithm,
    displayResultInstantly,
  ]);

  const handlePreviewAlgorithm = useCallback(
    (algoId: AlgorithmId) => {
      setAlgorithm(algoId);
      const cached = benchmarkResults[algoId];
      if (cached) {
        displayResultInstantly(cached);
      } else {
        const computed = runPathfindingAlgorithm({
          rows,
          cols,
          startPos,
          endPos,
          checkpoints,
          walls,
          algorithm: algoId,
          engine: computeEngine,
        });
        setBenchmarkResults((prev) => ({
          ...prev,
          [algoId]: computed,
        }));
        displayResultInstantly(computed);
      }
    },
    [
      benchmarkResults,
      displayResultInstantly,
      rows,
      cols,
      startPos,
      endPos,
      checkpoints,
      walls,
      computeEngine,
    ],
  );

  const handlePrimaryAction = useCallback(() => {
    if (runStatus === 'idle' || runStatus === 'finished') {
      startNewRun();
    } else if (runStatus === 'running') {
      setRunStatus('paused');
      soundEngine.playPause();
    } else if (runStatus === 'paused') {
      setRunStatus('running');
      soundEngine.playStart();
    }
  }, [runStatus, startNewRun]);

  const handleStepForward = useCallback(() => {
    if (runStatus === 'idle' || runStatus === 'finished') {
      const result = runPathfindingAlgorithm({
        rows,
        cols,
        startPos,
        endPos,
        checkpoints,
        walls,
        algorithm,
        engine: computeEngine,
      });
      stepsRef.current = result.steps;
      fullPathIndicesRef.current = result.pathIndices;
      foundPathRef.current = result.foundPath;
      activeRunResultRef.current = result;
      stepCursorRef.current = 0;
      visualStatesRef.current = new Map();
      nodeCostsRef.current = new Map();
      activePathRef.current = [];

      setVisualStates(new Map());
      setNodeCosts(new Map());
      setTrackedPath([]);
      setMetrics({
        openCount: 0,
        exploredCount: 0,
        pathLength: 0,
        computeTimeMs: result.computeTimeMs,
        computeTimeUs: result.computeTimeUs,
        foundPath: null,
      });
      setRunStatus('paused');
      applyStepsUpTo(Math.min(1, result.steps.length), true);
      return;
    }

    if (runStatus === 'paused') {
      const nextCursor = Math.min(
        stepsRef.current.length,
        stepCursorRef.current + 1,
      );
      applyStepsUpTo(nextCursor, true);
    }
  }, [
    runStatus,
    rows,
    cols,
    startPos,
    endPos,
    checkpoints,
    walls,
    algorithm,
    computeEngine,
    applyStepsUpTo,
  ]);

  useEffect(() => {
    if (runStatus !== 'running') return;

    const cfg = SPEED_CONFIG[speed];
    if (speed === 'instant') {
      applyStepsUpTo(stepsRef.current.length, false);
      return;
    }

    const timer = window.setInterval(() => {
      const total = stepsRef.current.length;
      if (stepCursorRef.current >= total) {
        window.clearInterval(timer);
        return;
      }
      const nextTarget = Math.min(
        total,
        stepCursorRef.current + cfg.stepsPerTick,
      );
      applyStepsUpTo(nextTarget, true);
    }, cfg.intervalMs);

    return () => window.clearInterval(timer);
  }, [runStatus, speed, applyStepsUpTo]);

  const handlePresetChange = (newPresetId: string) => {
    const preset =
      GRID_PRESETS.find((p) => p.id === newPresetId) ?? GRID_PRESETS[1];
    setPresetId(preset.id);
    const newStart: [number, number] = [
      Math.floor(preset.rows / 2),
      Math.max(1, Math.floor(preset.cols * 0.15)),
    ];
    const newEnd: [number, number] = [
      Math.floor(preset.rows / 2),
      Math.min(preset.cols - 2, Math.floor(preset.cols * 0.85)),
    ];
    setStartPos(newStart);
    setEndPos(newEnd);
    setCheckpoints([]);
    setWalls(new Set());
    setBenchmarkResults({});
    if (preset.id === 'ultra') {
      setLabelMode('off');
    }
    clearPathOverlay(true);
  };

  const handleToggleCheckpoint = useCallback(
    (cell: [number, number]) => {
      if (runStatus === 'running') return;
      if (runStatus === 'finished' || runStatus === 'paused') {
        clearPathOverlay(false);
      }

      const [r, c] = cell;
      if (
        (r === startPos[0] && c === startPos[1]) ||
        (r === endPos[0] && c === endPos[1])
      ) {
        return;
      }

      const idx = toLinearIndex(r, c, cols);
      setWalls((prev) => {
        if (!prev.has(idx)) return prev;
        const next = new Set(prev);
        next.delete(idx);
        return next;
      });

      setCheckpoints((prev) => {
        const existingIndex = prev.findIndex(
          ([cr, cc]) => cr === r && cc === c,
        );
        setBenchmarkResults({});
        if (existingIndex !== -1) {
          soundEngine.playWallErase();
          return prev.filter((_, i) => i !== existingIndex);
        }
        soundEngine.playCheckpointReached(prev.length + 1);
        return [...prev, [r, c]];
      });
    },
    [runStatus, clearPathOverlay, startPos, endPos, cols],
  );

  const handleAddRandomCheckpoint = () => {
    if (runStatus === 'running') return;
    if (runStatus === 'finished' || runStatus === 'paused') {
      clearPathOverlay(false);
    }

    const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
    const endIdx = toLinearIndex(endPos[0], endPos[1], cols);
    const cpSet = new Set(
      checkpoints.map(([r, c]) => toLinearIndex(r, c, cols)),
    );

    const candidates: [number, number][] = [];
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        const idx = toLinearIndex(r, c, cols);
        if (
          idx !== startIdx &&
          idx !== endIdx &&
          !walls.has(idx) &&
          !cpSet.has(idx)
        ) {
          candidates.push([r, c]);
        }
      }
    }
    if (candidates.length === 0) return;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    setCheckpoints((prev) => {
      const next = [...prev, picked];
      soundEngine.playCheckpointReached(next.length);
      return next;
    });
    setBenchmarkResults({});
  };

  const handlePaintWalls = useCallback(
    (cells: [number, number][], mode: 'add' | 'remove') => {
      if (runStatus === 'running') return;
      if (runStatus === 'finished' || runStatus === 'paused') {
        clearPathOverlay(false);
      }

      const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
      const endIdx = toLinearIndex(endPos[0], endPos[1], cols);
      const cpSet = new Set(
        checkpoints.map(([r, c]) => toLinearIndex(r, c, cols)),
      );

      setWalls((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const [r, c] of cells) {
          const idx = toLinearIndex(r, c, cols);
          if (idx === startIdx || idx === endIdx || cpSet.has(idx)) continue;
          if (mode === 'add' && !next.has(idx)) {
            next.add(idx);
            changed = true;
          } else if (mode === 'remove' && next.has(idx)) {
            next.delete(idx);
            changed = true;
          }
        }
        if (changed) {
          setBenchmarkResults({});
          if (mode === 'add') {
            soundEngine.playWallDraw(next.size);
          } else {
            soundEngine.playWallErase();
          }
          return next;
        }
        return prev;
      });
    },
    [runStatus, clearPathOverlay, startPos, endPos, checkpoints, cols],
  );

  const handleMoveStart = useCallback(
    (pos: [number, number]) => {
      if (runStatus === 'running') return;
      if (runStatus === 'finished' || runStatus === 'paused') {
        clearPathOverlay(false);
      }
      setStartPos(pos);
      setBenchmarkResults({});
      soundEngine.playNodeMove(true);
    },
    [runStatus, clearPathOverlay],
  );

  const handleMoveEnd = useCallback(
    (pos: [number, number]) => {
      if (runStatus === 'running') return;
      if (runStatus === 'finished' || runStatus === 'paused') {
        clearPathOverlay(false);
      }
      setEndPos(pos);
      setBenchmarkResults({});
      soundEngine.playNodeMove(false);
    },
    [runStatus, clearPathOverlay],
  );

  const handleApplyMaze = (type: 'recursive' | 'random' | 'spiral') => {
    clearPathOverlay(false);
    let generated: Set<number>;
    if (type === 'recursive') {
      generated = generateRecursiveDivisionMaze(
        rows,
        cols,
        startPos,
        endPos,
        checkpoints,
      );
    } else if (type === 'spiral') {
      generated = generateSpiralWalls(
        rows,
        cols,
        startPos,
        endPos,
        checkpoints,
      );
    } else {
      generated = generateRandomWalls(
        rows,
        cols,
        startPos,
        endPos,
        0.27,
        checkpoints,
      );
    }
    setWalls(generated);
    setBenchmarkResults({});
    soundEngine.playStart();
  };

  const handleClearAllWalls = () => {
    clearPathOverlay(false);
    setWalls(new Set());
    setBenchmarkResults({});
    soundEngine.playReset();
  };

  const handleClearCheckpoints = () => {
    clearPathOverlay(false);
    setCheckpoints([]);
    setBenchmarkResults({});
    soundEngine.playReset();
  };

  const handleToggleMute = () => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  };

  const handleToggleBenchmarkDrawer = () => {
    if (!isBenchmarkOpen && Object.keys(benchmarkResults).length === 0) {
      handleRunAllBenchmark();
    } else {
      setIsBenchmarkOpen((o) => !o);
    }
  };

  useEffect(() => {
    const preventContext = (e: MouseEvent) => e.preventDefault();
    window.addEventListener('contextmenu', preventContext);
    return () => window.removeEventListener('contextmenu', preventContext);
  }, []);

  const surfaceCardClass = theme.isDark
    ? 'bg-slate-900/88 text-slate-100 border-slate-700/80 shadow-xl backdrop-blur-md'
    : 'bg-[#faf7f0]/92 text-stone-800 border-stone-300/80 shadow-lg backdrop-blur-md';

  const subtleBtnClass = theme.isDark
    ? 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white border-slate-700'
    : 'bg-stone-200/75 text-stone-700 hover:bg-stone-300/80 hover:text-stone-900 border-stone-300/60';

  const activePillClass = theme.isDark
    ? 'bg-blue-600 text-white shadow-sm'
    : 'bg-stone-800 text-stone-50 shadow-sm';

  const benchmarkCount = Object.keys(benchmarkResults).length;

  const wallLegendLabel = theme.natureSeason
    ? 'Trees & Rocks'
    : theme.isNightCity
      ? 'Buildings'
      : 'Wall';

  return (
    <div
      className='relative flex h-screen w-screen overflow-hidden select-none'
      style={{ backgroundColor: theme.appBgHex }}
    >
      {/* LEFT / MAIN 3D STAGE (100% width normally, 70% width when Docked 70:30 Sidebar is active on Desktop) */}
      <div
        className={cn(
          'relative h-full transition-all duration-200',
          isDockedSidebar ? 'w-[68%] xl:w-[70%]' : 'w-full',
        )}
      >
        {/* 3D THREE.JS CANVAS (Fills 100% of stage so floating HUDs sit atop without pushing footer off-screen!) */}
        <div className='absolute inset-0'>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [0, 16, 10], fov: 42, near: 0.1, far: 250 }}
          >
            <color attach='background' args={[theme.canvasBgHex]} />

            <CameraRig rows={rows} cols={cols} cameraMode={cameraMode} />

            <OrbitControls
              makeDefault
              enableRotate={freeOrbit && !isBoardDragging}
              enablePan={freeOrbit && !isBoardDragging}
              enableZoom={true}
              minDistance={6}
              maxDistance={95}
              maxPolarAngle={Math.PI / 2.15}
            />

            <EffectComposer>
              <Bloom
                luminanceThreshold={theme.bloomThreshold}
                intensity={theme.bloomIntensity}
                mipmapBlur
              />
            </EffectComposer>

            {/* Studio, Night City & Nature Forest Lighting */}
            <ambientLight intensity={theme.ambientIntensity} />
            <hemisphereLight
              color='#ffffff'
              groundColor={theme.boardBaseHex}
              intensity={0.55}
              position={[0, 20, 0]}
            />
            <directionalLight
              castShadow
              position={[12, 24, 14]}
              intensity={theme.dirLightIntensity}
              shadow-mapSize-width={2048}
              shadow-mapSize-height={2048}
              shadow-camera-near={1}
              shadow-camera-far={95}
              shadow-camera-left={-38}
              shadow-camera-right={38}
              shadow-camera-top={30}
              shadow-camera-bottom={-30}
              shadow-bias={-0.0005}
            />

            <Grid3F
              rows={rows}
              cols={cols}
              startPos={startPos}
              endPos={endPos}
              checkpoints={checkpoints}
              checkpointBurstTrigger={checkpointBurstTrigger}
              walls={walls}
              visualStates={visualStates}
              nodeCosts={nodeCosts}
              trackedPath={trackedPath}
              comparisonPaths={comparisonPaths}
              isTargetReached={metrics.foundPath === true}
              celebrationTrigger={celebrationTrigger}
              algorithm={algorithm}
              labelMode={labelMode}
              themeId={themeId}
              drawTool={drawTool}
              isInteractive={runStatus !== 'running'}
              onPaintWalls={handlePaintWalls}
              onToggleCheckpoint={handleToggleCheckpoint}
              onMoveStart={handleMoveStart}
              onMoveEnd={handleMoveEnd}
              onDragStateChange={setIsBoardDragging}
            />
          </Canvas>
        </div>

        {/* FLOATING TOP HUD OVERLAY (Sits atop Three.js stage) */}
        <div className='pointer-events-none absolute top-3 right-3 left-3 z-10 flex flex-col gap-2'>
          {/* Row 1: Primary Header */}
          <header className='flex w-full flex-wrap items-center justify-between gap-2'>
            {/* Left: Brand + Algorithm Selector */}
            <div
              className={cn(
                'pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-2xl border px-3 py-1.5 *:shrink-0',
                surfaceCardClass,
              )}
            >
              <div className='mr-1 flex items-center gap-2 pr-1'>
                <span
                  className='inline-block h-3.5 w-3.5 rounded-full shadow-inner'
                  style={{ backgroundColor: theme.nodes[BoardNodeState.Path] }}
                />
                <div className='flex flex-col'>
                  <span className='text-xs font-extrabold tracking-tight uppercase'>
                    Motorways 3D
                  </span>
                  {/* <span className='text-[9.5px] opacity-60'>
                    Rust Wasm • @indra_journey • 3D Assets by Kenney
                  </span> */}
                  <span className='text-[9.5px] font-bold opacity-60'>
                    <a
                      href='https://www.instagram.com/indra.journey/'
                      target='_blank'
                      className='font-bold text-red-500 hover:text-red-600 dark:text-inherit dark:hover:text-orange-500'
                    >
                      @indra_journey
                    </a>{' '}
                    • 3D Assets by Kenney
                  </span>
                </div>
              </div>

              <div className='flex items-center gap-1'>
                {ALGORITHMS.map((algo) => {
                  const isSelected = algo.id === algorithm;
                  return (
                    <button
                      key={algo.id}
                      type='button'
                      onClick={() => {
                        setAlgorithm(algo.id);
                        if (benchmarkResults[algo.id] && isBenchmarkOpen) {
                          handlePreviewAlgorithm(algo.id);
                        } else if (
                          runStatus === 'finished' ||
                          runStatus === 'paused'
                        ) {
                          clearPathOverlay(true);
                        }
                      }}
                      disabled={runStatus === 'running'}
                      title={`${algo.name} (${algo.queueStructureLabel}): ${algo.description}`}
                      className={cn(
                        'flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50',
                        isSelected
                          ? activePillClass
                          : 'opacity-75 hover:opacity-100',
                      )}
                    >
                      <span
                        className='inline-block h-2 w-2 rounded-full'
                        style={{ backgroundColor: algo.color }}
                      />
                      <span>{algo.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Center: Playback + Benchmark Controls */}
            <div
              className={cn(
                'pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border px-3 py-1.5 *:shrink-0',
                surfaceCardClass,
              )}
            >
              <button
                type='button'
                onClick={handlePrimaryAction}
                className={cn(
                  'flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-transform active:scale-95',
                  runStatus === 'running'
                    ? 'bg-amber-500 hover:bg-amber-600'
                    : runStatus === 'paused'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : runStatus === 'finished'
                        ? 'bg-indigo-600 hover:bg-indigo-500'
                        : 'bg-[#3563e9] hover:bg-blue-600',
                )}
              >
                {runStatus === 'idle' && <span>▶ Start</span>}
                {runStatus === 'running' && <span>⏸ Stop</span>}
                {runStatus === 'paused' && <span>▶ Resume</span>}
                {runStatus === 'finished' && <span>↻ Restart</span>}
              </button>

              {(runStatus === 'running' || runStatus === 'paused') && (
                <button
                  type='button'
                  onClick={startNewRun}
                  className={cn(
                    'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition',
                    subtleBtnClass,
                  )}
                >
                  ↻ Restart
                </button>
              )}

              {runStatus !== 'running' && (
                <button
                  type='button'
                  onClick={handleStepForward}
                  className={cn(
                    'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition',
                    subtleBtnClass,
                  )}
                  title='Advance one step at a time'
                >
                  ⏭ Step
                </button>
              )}

              <button
                type='button'
                disabled={runStatus === 'running'}
                onClick={handleToggleBenchmarkDrawer}
                className={cn(
                  'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-40',
                  isBenchmarkOpen
                    ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                    : subtleBtnClass,
                )}
              >
                📊 Benchmark{' '}
                {benchmarkCount > 0
                  ? `(${benchmarkCount}/${ALGORITHMS.length})`
                  : 'All'}
              </button>

              <button
                type='button'
                onClick={() => setIsLearnGuideOpen(true)}
                className={cn(
                  'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition',
                  isLearnGuideOpen
                    ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                    : subtleBtnClass,
                )}
                title='Open Interactive Architecture & Algorithm Handbook'
              >
                📖 How It Works
              </button>

              <button
                type='button'
                onClick={() => clearPathOverlay(true)}
                disabled={
                  runStatus === 'idle' &&
                  visualStates.size === 0 &&
                  trackedPath.length === 0
                }
                className={cn(
                  'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                  subtleBtnClass,
                )}
              >
                Clear Path
              </button>

              <button
                type='button'
                onClick={handleClearAllWalls}
                disabled={runStatus === 'running' || walls.size === 0}
                className={cn(
                  'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                  subtleBtnClass,
                )}
              >
                Clear Walls
              </button>
            </div>

            {/* Right: Speed, Grid Size, Audio */}
            <div
              className={cn(
                'pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-2xl border px-3 py-1.5 *:shrink-0',
                surfaceCardClass,
              )}
            >
              <div className='flex items-center gap-1'>
                <span className='text-[11px] font-semibold opacity-60'>
                  Speed:
                </span>
                {(['slow', 'normal', 'fast', 'instant'] as const).map((sp) => (
                  <button
                    key={sp}
                    type='button'
                    onClick={() => setSpeed(sp)}
                    className={cn(
                      'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                      speed === sp
                        ? activePillClass
                        : 'opacity-70 hover:opacity-100',
                    )}
                  >
                    {SPEED_CONFIG[sp].label}
                  </button>
                ))}
              </div>

              <span className='h-4 w-px bg-current opacity-15' />

              <div className='flex items-center gap-1'>
                <span className='text-[11px] font-semibold opacity-60'>
                  Grid:
                </span>
                {GRID_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type='button'
                    disabled={runStatus === 'running'}
                    onClick={() => handlePresetChange(preset.id)}
                    className={cn(
                      'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40',
                      presetId === preset.id
                        ? activePillClass
                        : 'opacity-70 hover:opacity-100',
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <span className='h-4 w-px bg-current opacity-15' />

              <button
                type='button'
                onClick={handleToggleMute}
                className={cn(
                  'cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-semibold transition',
                  subtleBtnClass,
                )}
              >
                {isMuted ? '🔇 Muted' : '🔊 SFX'}
              </button>
            </div>
          </header>

          {/* Row 2: Sub-Header Controls (Horizontally scrollable on narrow screens so it never pushes footer down) */}
          <div className='flex w-full flex-wrap items-center justify-between gap-2'>
            {/* Left: Algorithm Info + Engine Switcher */}
            <div
              className={cn(
                'pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-xl border px-3 py-1.5 text-xs *:shrink-0',
                surfaceCardClass,
              )}
            >
              <span
                className='rounded-md px-2 py-0.5 text-[11px] font-bold text-white'
                style={{ backgroundColor: currentAlgoMeta.color }}
              >
                {currentAlgoMeta.name} • {currentAlgoMeta.badge}
              </span>

              <span
                className={cn(
                  'rounded-md px-2 py-0.5 text-[10.5px] font-bold',
                  currentAlgoMeta.usesBinaryHeap
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                    : 'bg-stone-500/15 opacity-80',
                )}
              >
                {currentAlgoMeta.queueStructureLabel}
              </span>

              <span className='h-3.5 w-px bg-current opacity-15' />

              <div className='flex items-center gap-1'>
                <span className='text-[11px] font-semibold opacity-60'>
                  Engine:
                </span>
                {ENGINE_OPTIONS.map((eng) => {
                  const disabled =
                    runStatus === 'running' ||
                    (eng.id === 'rust-wasm' && !wasmReady);
                  return (
                    <button
                      key={eng.id}
                      type='button'
                      disabled={disabled}
                      onClick={() => setComputeEngine(eng.id)}
                      title={eng.title}
                      className={cn(
                        'cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40',
                        computeEngine === eng.id
                          ? eng.id === 'rust-wasm'
                            ? 'bg-orange-500 text-white shadow-xs'
                            : activePillClass
                          : 'opacity-70 hover:opacity-100',
                      )}
                    >
                      {eng.label}
                    </button>
                  );
                })}
              </div>

              {checkpoints.length > 0 && (
                <span className='rounded-md bg-cyan-500/20 px-2 py-0.5 text-[11px] font-bold text-cyan-600 dark:text-cyan-300'>
                  ⚑ Start →{' '}
                  {checkpoints.map((_, i) => `CP ${i + 1}`).join(' → ')} →
                  Target
                </span>
              )}

              {metrics.foundPath === true && (
                <span className='rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300'>
                  ✓ Reached ({metrics.pathLength} steps •{' '}
                  {metrics.computeTimeUs} μs)
                </span>
              )}
              {metrics.foundPath === false && (
                <span className='rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300'>
                  ✕ Route Blocked
                </span>
              )}
            </div>

            {/* Right: Brushes + Numbers + Presets + Camera + 6 Themes (including Kenney Nature & Autumn!) */}
            <div
              className={cn(
                'pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl border px-3 py-1.5 text-xs *:shrink-0',
                surfaceCardClass,
              )}
            >
              <div className='flex items-center gap-1'>
                <button
                  type='button'
                  onClick={() => setDrawTool('wall')}
                  className={cn(
                    'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                    drawTool === 'wall'
                      ? activePillClass
                      : 'opacity-70 hover:opacity-100',
                  )}
                >
                  ✎ Wall
                </button>
                <button
                  type='button'
                  onClick={() => setDrawTool('checkpoint')}
                  className={cn(
                    'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                    drawTool === 'checkpoint'
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'opacity-75 hover:opacity-100',
                  )}
                >
                  ⚑ CP ({checkpoints.length})
                </button>
                <button
                  type='button'
                  onClick={() => setDrawTool('erase')}
                  className={cn(
                    'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                    drawTool === 'erase'
                      ? 'bg-rose-500 text-white shadow-xs'
                      : 'opacity-70 hover:opacity-100',
                  )}
                >
                  ⌫ Erase
                </button>
                <button
                  type='button'
                  disabled={runStatus === 'running'}
                  onClick={handleAddRandomCheckpoint}
                  className={cn(
                    'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold transition disabled:opacity-40',
                    subtleBtnClass,
                  )}
                >
                  +CP
                </button>
                {checkpoints.length > 0 && (
                  <button
                    type='button'
                    disabled={runStatus === 'running'}
                    onClick={handleClearCheckpoints}
                    className={cn(
                      'cursor-pointer rounded-lg border px-1.5 py-1 text-[10.5px] font-semibold transition disabled:opacity-40',
                      subtleBtnClass,
                    )}
                  >
                    ✕ CPs
                  </button>
                )}
              </div>

              <span className='h-3.5 w-px bg-current opacity-15' />

              <span className='text-[11px] font-semibold opacity-60'>
                Numbers:
              </span>
              {LABEL_MODES.map((m) => (
                <button
                  key={m.id}
                  type='button'
                  onClick={() => setLabelMode(m.id)}
                  className={cn(
                    'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                    labelMode === m.id
                      ? activePillClass
                      : 'opacity-70 hover:opacity-100',
                  )}
                >
                  {m.label}
                </button>
              ))}

              <span className='h-3.5 w-px bg-current opacity-15' />

              <span className='text-[11px] font-semibold opacity-60'>
                Presets:
              </span>
              <button
                type='button'
                disabled={runStatus === 'running'}
                onClick={() => handleApplyMaze('recursive')}
                className={cn(
                  'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40',
                  subtleBtnClass,
                )}
              >
                Maze
              </button>
              <button
                type='button'
                disabled={runStatus === 'running'}
                onClick={() => handleApplyMaze('random')}
                className={cn(
                  'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40',
                  subtleBtnClass,
                )}
              >
                Scatter
              </button>
              <button
                type='button'
                disabled={runStatus === 'running'}
                onClick={() => handleApplyMaze('spiral')}
                className={cn(
                  'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40',
                  subtleBtnClass,
                )}
              >
                Spiral
              </button>

              <span className='h-3.5 w-px bg-current opacity-15' />

              <button
                type='button'
                onClick={() =>
                  setCameraMode((m) =>
                    m === 'isometric' ? 'top-down' : 'isometric',
                  )
                }
                className={cn(
                  'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition',
                  subtleBtnClass,
                )}
              >
                {cameraMode === 'isometric'
                  ? 'View: 3D Tilt'
                  : 'View: Top-Down'}
              </button>
              <button
                type='button'
                onClick={() => setFreeOrbit((f) => !f)}
                className={cn(
                  'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition',
                  freeOrbit ? activePillClass : subtleBtnClass,
                )}
              >
                {freeOrbit ? '3D Orbit: On' : '3D Orbit: Lock'}
              </button>

              <span className='h-3.5 w-px bg-current opacity-15' />

              {/* Theme Switcher: Day, Night, Indigo, Night City, Kenney Nature, Kenney Autumn */}
              {THEME_IDS.map((tId) => (
                <button
                  key={tId}
                  type='button'
                  onClick={() => setThemeId(tId)}
                  className={cn(
                    'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                    themeId === tId
                      ? tId === 'night-city'
                        ? 'bg-fuchsia-600 text-white shadow-xs'
                        : tId === 'nature-forest'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : tId === 'nature-autumn'
                            ? 'bg-amber-700 text-white shadow-xs'
                            : activePillClass
                      : 'opacity-70 hover:opacity-100',
                  )}
                >
                  {THEMES[tId].shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* FLOATING BOTTOM HUD OVERLAY (Pinned atop bottom of Three.js stage so it is never pushed off-screen!) */}
        <footer className='pointer-events-none absolute right-3 bottom-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2'>
          <div
            className={cn(
              'pointer-events-auto flex max-w-full items-center gap-3.5 overflow-x-auto rounded-2xl border px-3.5 py-2 text-xs *:shrink-0',
              surfaceCardClass,
            )}
          >
            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{ backgroundColor: theme.nodes[BoardNodeState.Start] }}
              />
              <span className='font-semibold'>Start</span>
            </div>

            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{
                  backgroundColor: theme.nodes[BoardNodeState.Checkpoint],
                }}
              />
              <span className='font-semibold'>CPs ({checkpoints.length})</span>
            </div>

            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{ backgroundColor: theme.nodes[BoardNodeState.End] }}
              />
              <span className='font-semibold'>Target</span>
            </div>

            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{ backgroundColor: theme.nodes[BoardNodeState.Open] }}
              />
              <span className='font-semibold'>Open ({metrics.openCount})</span>
            </div>

            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{
                  backgroundColor: theme.nodes[BoardNodeState.Explored_1],
                }}
              />
              <span className='font-semibold'>
                Explored ({metrics.exploredCount})
              </span>
            </div>

            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{ backgroundColor: theme.nodes[BoardNodeState.Path] }}
              />
              <span className='font-semibold'>Path ({metrics.pathLength})</span>
            </div>

            <div className='flex items-center gap-1.5'>
              <span
                className='h-3.5 w-3.5 rounded-md shadow-xs'
                style={{ backgroundColor: theme.nodes[BoardNodeState.Wall] }}
              />
              <span className='font-semibold'>
                {wallLegendLabel} ({walls.size})
              </span>
            </div>
          </div>

          <div
            className={cn(
              'pointer-events-auto flex max-w-full items-center gap-2.5 overflow-x-auto rounded-2xl border px-3.5 py-2 text-[11px] *:shrink-0',
              surfaceCardClass,
            )}
          >
            <span className='opacity-80'>
              <strong>Left-Drag</strong>: Wall •{' '}
              <strong>Shift+Click / ⚑</strong>: CP • <strong>Right-Drag</strong>
              : Erase
            </span>
            <span className='h-3.5 w-px bg-current opacity-20' />
            <span className='font-mono font-semibold'>
              {rows * cols} Nodes •{' '}
              {computeEngine === 'rust-wasm'
                ? '🦀 Rust Wasm'
                : computeEngine === 'js-heap'
                  ? '⚡ JS Heap'
                  : 'JS Array'}{' '}
              • {metrics.computeTimeUs} μs
            </span>
          </div>
        </footer>
      </div>

      {/* RIGHT 30% DOCKED SIDEBAR (on Desktop >= 1180px) OR FLOATING / MOBILE FULLSCREEN DRAWER */}
      {isBenchmarkOpen && (
        <div
          className={cn(
            isDockedSidebar ? 'h-full w-[32%] xl:w-[30%]' : 'contents',
          )}
        >
          <Suspense
            fallback={
              <div
                className={cn(
                  'pointer-events-auto z-20 flex items-center justify-center rounded-2xl border p-6 text-xs font-bold shadow-xl backdrop-blur-md',
                  isDockedSidebar
                    ? 'h-full w-full rounded-none border-l'
                    : 'fixed right-4 bottom-16 w-72',
                  surfaceCardClass,
                )}
              >
                Loading ECharts Benchmark...
              </div>
            }
          >
            <BenchmarkDrawer
              isOpen={isBenchmarkOpen}
              onClose={() => setIsBenchmarkOpen(false)}
              isDockedSidebar={isDockedSidebar}
              onToggleDockedSidebar={() => setPreferDockedSidebar((p) => !p)}
              isMobile={isMobile}
              benchmarkResults={benchmarkResults}
              activeAlgorithm={algorithm}
              activeEngine={computeEngine}
              wasmReady={wasmReady}
              showAllPaths3D={showAllPaths3D}
              onToggleShowAllPaths3D={() => setShowAllPaths3D((v) => !v)}
              onRunAllBenchmark={handleRunAllBenchmark}
              onPreviewAlgorithm={handlePreviewAlgorithm}
              rows={rows}
              cols={cols}
              wallCount={walls.size}
              checkpointCount={checkpoints.length}
              theme={theme}
            />
          </Suspense>
        </div>
      )}
      {/* INTERACTIVE LEARN / HOW IT WORKS MODAL (Lazy-loaded on first click) */}
      {isLearnGuideOpen && (
        <Suspense
          fallback={
            <div className='pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-xs'>
              <div
                className={cn(
                  'rounded-2xl border px-5 py-3 text-xs font-bold shadow-2xl',
                  surfaceCardClass,
                )}
              >
                Loading Interactive Guide...
              </div>
            </div>
          }
        >
          <LearnGuideModal
            isOpen={isLearnGuideOpen}
            onClose={() => setIsLearnGuideOpen(false)}
            theme={theme}
            activeAlgorithm={algorithm}
            onSelectAndRunAlgorithm={(algoId) => {
              handlePreviewAlgorithm(algoId);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default Board3F;
