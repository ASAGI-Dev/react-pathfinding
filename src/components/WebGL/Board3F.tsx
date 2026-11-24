import React, {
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

import {
  ALGORITHMS,
  type AnimationStep,
  type NodeCostInfo,
  generateRandomWalls,
  generateRecursiveDivisionMaze,
  generateSpiralWalls,
  runPathfindingAlgorithm,
  toLinearIndex,
} from '../../utils/pathfinding';
import { soundEngine } from '../../utils/sound-engine';
import { THEMES } from '../../utils/themes';

import {
  type AlgorithmId,
  BoardNodeState,
  type CameraMode,
  type DrawTool,
  type NodeLabelMode,
  type RunStatus,
  type SpeedId,
  type TBoardNodeState,
  type ThemeId,
} from '../Board/type';

import Grid3F, { TILE_STEP } from './Grid3F';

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
  { id: 'massive', label: '44×26 (GPU)', rows: 26, cols: 44 },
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

  const [walls, setWalls] = useState<Set<number>>(() => new Set());
  const [visualStates, setVisualStates] = useState<
    Map<number, TBoardNodeState>
  >(() => new Map());
  const [nodeCosts, setNodeCosts] = useState<Map<number, NodeCostInfo>>(
    () => new Map(),
  );
  const [trackedPath, setTrackedPath] = useState<number[]>([]);

  const [algorithm, setAlgorithm] = useState<AlgorithmId>('astar');
  const [runStatus, setRunStatus] = useState<RunStatus>('idle');
  const [speed, setSpeed] = useState<SpeedId>('normal');
  const [labelMode, setLabelMode] = useState<NodeLabelMode>('cost');
  const [themeId, setThemeId] = useState<ThemeId>('motorways-day');
  const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
  const [freeOrbit, setFreeOrbit] = useState<boolean>(false);
  const [drawTool, setDrawTool] = useState<DrawTool>('wall');
  const [isBoardDragging, setIsBoardDragging] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Synchronous playback state refs (prevents React 19 async updater race conditions)
  const stepsRef = useRef<AnimationStep[]>([]);
  const fullPathIndicesRef = useRef<number[]>([]);
  const stepCursorRef = useRef<number>(0);
  const foundPathRef = useRef<boolean>(false);
  const visualStatesRef = useRef<Map<number, TBoardNodeState>>(new Map());
  const nodeCostsRef = useRef<Map<number, NodeCostInfo>>(new Map());
  const activePathRef = useRef<number[]>([]);

  // Live metrics for HUD
  const [metrics, setMetrics] = useState<{
    openCount: number;
    exploredCount: number;
    pathLength: number;
    computeTimeMs: number;
    foundPath: boolean | null;
  }>({
    openCount: 0,
    exploredCount: 0,
    pathLength: 0,
    computeTimeMs: 0,
    foundPath: null,
  });

  const theme = THEMES[themeId];
  const currentAlgoMeta = useMemo(
    () => ALGORITHMS.find((a) => a.id === algorithm) ?? ALGORITHMS[0],
    [algorithm],
  );

  // Clear exploration & path states (keeps walls intact)
  const clearPathOverlay = useCallback((playSfx = false) => {
    stepsRef.current = [];
    fullPathIndicesRef.current = [];
    stepCursorRef.current = 0;
    visualStatesRef.current = new Map();
    nodeCostsRef.current = new Map();
    activePathRef.current = [];
    setVisualStates(new Map());
    setNodeCosts(new Map());
    setTrackedPath([]);
    setRunStatus('idle');
    setMetrics({
      openCount: 0,
      exploredCount: 0,
      pathLength: 0,
      computeTimeMs: 0,
      foundPath: null,
    });
    if (playSfx) {
      soundEngine.playReset();
    }
  }, []);

  // Synchronously advance from stepCursorRef.current up to targetStepIndex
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

      for (let i = fromCursor; i < toCursor; i++) {
        const step = steps[i];
        if (!step) continue;
        latestStep = step;

        // 1. Mark newly discovered frontier neighbors as Open and store their g/h/f costs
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

        // 2. Transition evaluated or path node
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

        // 3. Extend tracked path step-by-step along the route
        if (step.type === 'path') {
          if (activePathRef.current.length === 0) {
            activePathRef.current = [startIdx];
          }
          activePathRef.current.push(step.nodeIdx);
        }
      }

      stepCursorRef.current = toCursor;

      // Connect final segment into Target once all path steps have finished
      if (
        toCursor >= steps.length &&
        foundPathRef.current &&
        fullPathIndicesRef.current.length > 0
      ) {
        if (activePathRef.current.length === 0) {
          activePathRef.current = [...fullPathIndicesRef.current];
        } else if (
          activePathRef.current[activePathRef.current.length - 1] !== endIdx
        ) {
          activePathRef.current.push(endIdx);
        }
      }

      // Play audio feedback for the latest processed step
      if (playAudio && latestStep) {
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

      // Compute live counts of Open, Explored, and Path nodes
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

      // Commit immutable clones to React state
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
      }
    },
    [startPos, endPos, cols],
  );

  // Start or Restart the pathfinding visualization
  const startNewRun = useCallback(() => {
    const result = runPathfindingAlgorithm({
      rows,
      cols,
      startPos,
      endPos,
      walls,
      algorithm,
    });

    stepsRef.current = result.steps;
    fullPathIndicesRef.current = result.pathIndices;
    foundPathRef.current = result.foundPath;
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
      foundPath: null,
    });

    if (speed === 'instant' || result.steps.length === 0) {
      applyStepsUpTo(result.steps.length, false);
      return;
    }

    soundEngine.playStart();
    setRunStatus('running');
  }, [rows, cols, startPos, endPos, walls, algorithm, speed, applyStepsUpTo]);

  // Primary Start / Stop / Resume / Restart button handler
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

  // Single step forward when paused or idle
  const handleStepForward = useCallback(() => {
    if (runStatus === 'idle' || runStatus === 'finished') {
      const result = runPathfindingAlgorithm({
        rows,
        cols,
        startPos,
        endPos,
        walls,
        algorithm,
      });
      stepsRef.current = result.steps;
      fullPathIndicesRef.current = result.pathIndices;
      foundPathRef.current = result.foundPath;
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
    walls,
    algorithm,
    applyStepsUpTo,
  ]);

  // Animation loop interval when runStatus === 'running'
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

  // Switch grid size preset cleanly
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
    setWalls(new Set());
    clearPathOverlay(true);
  };

  // Paint or erase walls along a stroke
  const handlePaintWalls = useCallback(
    (cells: [number, number][], mode: 'add' | 'remove') => {
      if (runStatus === 'running') return;
      if (runStatus === 'finished' || runStatus === 'paused') {
        clearPathOverlay(false);
      }

      const startIdx = toLinearIndex(startPos[0], startPos[1], cols);
      const endIdx = toLinearIndex(endPos[0], endPos[1], cols);

      setWalls((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const [r, c] of cells) {
          const idx = toLinearIndex(r, c, cols);
          if (idx === startIdx || idx === endIdx) continue;
          if (mode === 'add' && !next.has(idx)) {
            next.add(idx);
            changed = true;
          } else if (mode === 'remove' && next.has(idx)) {
            next.delete(idx);
            changed = true;
          }
        }
        if (changed) {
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
    [runStatus, clearPathOverlay, startPos, endPos, cols],
  );

  const handleMoveStart = useCallback(
    (pos: [number, number]) => {
      if (runStatus === 'running') return;
      if (runStatus === 'finished' || runStatus === 'paused') {
        clearPathOverlay(false);
      }
      setStartPos(pos);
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
      soundEngine.playNodeMove(false);
    },
    [runStatus, clearPathOverlay],
  );

  // Maze generators
  const handleApplyMaze = (type: 'recursive' | 'random' | 'spiral') => {
    clearPathOverlay(false);
    let generated: Set<number>;
    if (type === 'recursive') {
      generated = generateRecursiveDivisionMaze(rows, cols, startPos, endPos);
    } else if (type === 'spiral') {
      generated = generateSpiralWalls(rows, cols, startPos, endPos);
    } else {
      generated = generateRandomWalls(rows, cols, startPos, endPos);
    }
    setWalls(generated);
    soundEngine.playStart();
  };

  const handleClearAllWalls = () => {
    clearPathOverlay(false);
    setWalls(new Set());
    soundEngine.playReset();
  };

  const handleToggleMute = () => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  };

  // Suppress browser context menu on right-click inside the visualizer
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

  return (
    <div
      className='relative flex h-screen w-screen flex-col overflow-hidden select-none'
      style={{ backgroundColor: theme.appBgHex }}
    >
      {/* TOP CONTROL HUD */}
      <header className='pointer-events-none z-10 flex w-full flex-wrap items-center justify-between gap-3 px-4 pt-3.5'>
        {/* Left: Brand + Algorithm Selector */}
        <div
          className={`pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border px-3.5 py-2 ${surfaceCardClass}`}
        >
          <div className='mr-1 flex items-center gap-2 pr-2'>
            <span
              className='inline-block h-3.5 w-3.5 rounded-full shadow-inner'
              style={{ backgroundColor: theme.nodes[BoardNodeState.Path] }}
            />
            <div className='flex flex-col'>
              <span className='text-xs font-extrabold tracking-tight uppercase'>
                Motorways 3D
              </span>
              <span className='text-[10px] opacity-60'>
                GPU Instanced Pathfinding
              </span>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-1'>
            {ALGORITHMS.map((algo) => {
              const isSelected = algo.id === algorithm;
              return (
                <button
                  key={algo.id}
                  type='button'
                  onClick={() => {
                    setAlgorithm(algo.id);
                    if (runStatus === 'finished' || runStatus === 'paused') {
                      clearPathOverlay(true);
                    }
                  }}
                  disabled={runStatus === 'running'}
                  title={algo.description}
                  className={`cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? activePillClass
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {algo.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Primary Playback Controls (Start / Stop / Resume / Restart / Clear) */}
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-2xl border px-3 py-2 ${surfaceCardClass}`}
        >
          <button
            type='button'
            onClick={handlePrimaryAction}
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-bold text-white shadow-sm transition-transform active:scale-95 ${
              runStatus === 'running'
                ? 'bg-amber-500 hover:bg-amber-600'
                : runStatus === 'paused'
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : runStatus === 'finished'
                    ? 'bg-indigo-600 hover:bg-indigo-500'
                    : 'bg-[#3563e9] hover:bg-blue-600'
            }`}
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
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${subtleBtnClass}`}
              title='Restart animation from step 1'
            >
              ↻ Restart
            </button>
          )}

          {runStatus !== 'running' && (
            <button
              type='button'
              onClick={handleStepForward}
              className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${subtleBtnClass}`}
              title='Advance one step at a time'
            >
              ⏭ Step
            </button>
          )}

          <button
            type='button'
            onClick={() => clearPathOverlay(true)}
            disabled={
              runStatus === 'idle' &&
              visualStates.size === 0 &&
              trackedPath.length === 0
            }
            className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${subtleBtnClass}`}
            title='Clear explored & path tiles while keeping drawn walls'
          >
            Clear Path
          </button>

          <button
            type='button'
            onClick={handleClearAllWalls}
            disabled={runStatus === 'running' || walls.size === 0}
            className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${subtleBtnClass}`}
            title='Remove all walls from the board'
          >
            Clear Walls
          </button>
        </div>

        {/* Right: Speed, Grid Size, Audio */}
        <div
          className={`pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-2 ${surfaceCardClass}`}
        >
          <div className='flex items-center gap-1'>
            <span className='text-[11px] font-semibold opacity-60'>Speed:</span>
            {(['slow', 'normal', 'fast', 'instant'] as const).map((sp) => (
              <button
                key={sp}
                type='button'
                onClick={() => setSpeed(sp)}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  speed === sp ? activePillClass : 'opacity-70 hover:opacity-100'
                }`}
              >
                {SPEED_CONFIG[sp].label}
              </button>
            ))}
          </div>

          <span className='h-4 w-px bg-current opacity-15' />

          <div className='flex items-center gap-1'>
            <span className='text-[11px] font-semibold opacity-60'>Grid:</span>
            {GRID_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type='button'
                disabled={runStatus === 'running'}
                onClick={() => handlePresetChange(preset.id)}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${
                  presetId === preset.id
                    ? activePillClass
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <span className='h-4 w-px bg-current opacity-15' />

          <button
            type='button'
            onClick={handleToggleMute}
            className={`cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${subtleBtnClass}`}
            title={isMuted ? 'Unmute procedural SFX' : 'Mute procedural SFX'}
          >
            {isMuted ? '🔇 Muted' : '🔊 SFX'}
          </button>
        </div>
      </header>

      {/* SUB-HEADER BAR: Algorithm Summary + Numbers Toggle + Maze Presets + View / Theme */}
      <div className='pointer-events-none z-10 flex w-full flex-wrap items-center justify-between gap-2 px-4 pt-2'>
        {/* Algorithm Info & Result Status Banner */}
        <div
          className={`pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-1.5 text-xs ${surfaceCardClass}`}
        >
          <span className='rounded-md bg-blue-500/15 px-2 py-0.5 text-[11px] font-bold text-blue-600 dark:text-blue-300'>
            {currentAlgoMeta.name} • {currentAlgoMeta.badge}
          </span>
          <span className='hidden text-[11px] opacity-75 xl:inline'>
            {currentAlgoMeta.description}
          </span>

          {metrics.foundPath === true && (
            <span className='rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300'>
              ✓ Route Complete ({metrics.pathLength} steps)
            </span>
          )}
          {metrics.foundPath === false && (
            <span className='rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300'>
              ✕ Target Unreachable (Blocked by Walls)
            </span>
          )}
        </div>

        {/* Node Numbers Mode + Quick Obstacles + Camera + Theme */}
        <div
          className={`pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${surfaceCardClass}`}
        >
          {/* Node Numbers Overlay Selector */}
          <span className='text-[11px] font-semibold opacity-60'>Numbers:</span>
          {LABEL_MODES.map((m) => (
            <button
              key={m.id}
              type='button'
              onClick={() => setLabelMode(m.id)}
              className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                labelMode === m.id
                  ? activePillClass
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {m.label}
            </button>
          ))}

          <span className='h-3.5 w-px bg-current opacity-15' />

          {/* Left-click brush mode toggle */}
          <button
            type='button'
            onClick={() =>
              setDrawTool((prev) => (prev === 'wall' ? 'erase' : 'wall'))
            }
            className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
              drawTool === 'erase'
                ? 'border-rose-500 bg-rose-500 text-white'
                : subtleBtnClass
            }`}
            title='Left-click draws walls by default (or toggles existing walls). Right-click always erases.'
          >
            {drawTool === 'wall' ? '✎ Brush: Wall' : '⌫ Brush: Erase'}
          </button>

          <span className='h-3.5 w-px bg-current opacity-15' />

          {/* Maze Presets */}
          <span className='text-[11px] font-semibold opacity-60'>Presets:</span>
          <button
            type='button'
            disabled={runStatus === 'running'}
            onClick={() => handleApplyMaze('recursive')}
            className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${subtleBtnClass}`}
          >
            Maze
          </button>
          <button
            type='button'
            disabled={runStatus === 'running'}
            onClick={() => handleApplyMaze('random')}
            className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${subtleBtnClass}`}
          >
            Scatter
          </button>
          <button
            type='button'
            disabled={runStatus === 'running'}
            onClick={() => handleApplyMaze('spiral')}
            className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${subtleBtnClass}`}
          >
            Spiral
          </button>

          <span className='h-3.5 w-px bg-current opacity-15' />

          {/* Camera Angle & Free Orbit */}
          <button
            type='button'
            onClick={() =>
              setCameraMode((m) =>
                m === 'isometric' ? 'top-down' : 'isometric',
              )
            }
            className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${subtleBtnClass}`}
          >
            {cameraMode === 'isometric' ? 'View: 3D Tilt' : 'View: Top-Down'}
          </button>
          <button
            type='button'
            onClick={() => setFreeOrbit((f) => !f)}
            className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
              freeOrbit ? activePillClass : subtleBtnClass
            }`}
            title='Toggle free 3D camera rotation with mouse drag outside board'
          >
            {freeOrbit ? '3D Orbit: On' : '3D Orbit: Lock'}
          </button>

          <span className='h-3.5 w-px bg-current opacity-15' />

          {/* Theme Palette Switcher */}
          {(
            ['motorways-day', 'motorways-night', 'classic-indigo'] as const
          ).map((tId) => (
            <button
              key={tId}
              type='button'
              onClick={() => setThemeId(tId)}
              className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                themeId === tId
                  ? activePillClass
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {THEMES[tId].name.replace('Motorways ', '')}
            </button>
          ))}
        </div>
      </div>

      {/* 3D THREE.JS CANVAS */}
      <div className='relative flex-1'>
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
            maxDistance={85}
            maxPolarAngle={Math.PI / 2.15}
          />

          <EffectComposer>
            <Bloom
              luminanceThreshold={theme.bloomThreshold}
              intensity={theme.bloomIntensity}
              mipmapBlur
            />
          </EffectComposer>

          {/* Soft Mini Motorways Studio Lighting */}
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
            shadow-camera-far={80}
            shadow-camera-left={-32}
            shadow-camera-right={32}
            shadow-camera-top={26}
            shadow-camera-bottom={-26}
            shadow-bias={-0.0005}
          />

          <Grid3F
            rows={rows}
            cols={cols}
            startPos={startPos}
            endPos={endPos}
            walls={walls}
            visualStates={visualStates}
            nodeCosts={nodeCosts}
            trackedPath={trackedPath}
            algorithm={algorithm}
            labelMode={labelMode}
            themeId={themeId}
            drawTool={drawTool}
            isInteractive={runStatus !== 'running'}
            onPaintWalls={handlePaintWalls}
            onMoveStart={handleMoveStart}
            onMoveEnd={handleMoveEnd}
            onDragStateChange={setIsBoardDragging}
          />
        </Canvas>
      </div>

      {/* BOTTOM HUD: Color Legend & Live Metrics + Controls Hint */}
      <footer className='pointer-events-none z-10 flex w-full flex-wrap items-center justify-between gap-2 px-4 pb-3.5'>
        {/* Color Legend & Node State Counters */}
        <div
          className={`pointer-events-auto flex flex-wrap items-center gap-3.5 rounded-2xl border px-4 py-2 text-xs ${surfaceCardClass}`}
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
              style={{ backgroundColor: theme.nodes[BoardNodeState.End] }}
            />
            <span className='font-semibold'>Target</span>
          </div>

          <div className='flex items-center gap-1.5'>
            <span
              className='h-3.5 w-3.5 rounded-md shadow-xs'
              style={{ backgroundColor: theme.nodes[BoardNodeState.Open] }}
            />
            <span className='font-semibold'>
              Open Frontier ({metrics.openCount})
            </span>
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
            <span className='font-semibold'>
              Tracked Path ({metrics.pathLength})
            </span>
          </div>

          <div className='flex items-center gap-1.5'>
            <span
              className='h-3.5 w-3.5 rounded-md shadow-xs'
              style={{ backgroundColor: theme.nodes[BoardNodeState.Wall] }}
            />
            <span className='font-semibold'>Wall ({walls.size})</span>
          </div>
        </div>

        {/* Interaction Tip & Compute Time */}
        <div
          className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-3.5 py-2 text-[11px] ${surfaceCardClass}`}
        >
          <span className='opacity-80'>
            <strong>Left-Drag</strong>: Draw/Toggle Walls •{' '}
            <strong>Right-Drag</strong>: Erase •{' '}
            <strong>Drag Start/Target</strong>: Move Pins •{' '}
            <strong>Scroll</strong>: Zoom
          </span>
          <span className='h-3.5 w-px bg-current opacity-20' />
          <span className='font-mono font-semibold'>
            {rows * cols} GPU Nodes • {metrics.computeTimeMs}ms
          </span>
        </div>
      </footer>
    </div>
  );
};

export default Board3F;
