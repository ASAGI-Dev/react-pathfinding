import React, { useEffect, useMemo, useRef, useState } from 'react';

import * as echarts from 'echarts';

import {
  ALGORITHMS,
  type PathfindingResult,
  runHighScaleEngineStressTest,
} from '../../utils/pathfinding';
import { type ThemePalette } from '../../utils/themes';

import { type AlgorithmId, type ComputeEngineId } from '../Board/type';

export interface BenchmarkDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  benchmarkResults: Partial<Record<AlgorithmId, PathfindingResult>>;
  activeAlgorithm: AlgorithmId;
  activeEngine: ComputeEngineId;
  wasmReady: boolean;
  showAllPaths3D: boolean;
  onToggleShowAllPaths3D: () => void;
  onRunAllBenchmark: () => void;
  onPreviewAlgorithm: (algoId: AlgorithmId) => void;
  rows: number;
  cols: number;
  wallCount: number;
  theme: ThemePalette;
}

type ChartTab = 'bars' | 'engines' | 'convergence' | 'table';

interface EChartsBoxProps {
  option: echarts.EChartsOption;
  isDark: boolean;
  onSelectAlgo?: (algoId: AlgorithmId) => void;
}

const EChartsBox: React.FC<EChartsBoxProps> = ({
  option,
  isDark,
  onSelectAlgo,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el, isDark ? 'dark' : undefined, {
      renderer: 'canvas',
    });
    chartRef.current = instance;

    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, [isDark]);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance) return;
    instance.setOption(option, { notMerge: true });
  }, [option]);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || !onSelectAlgo) return;

    const handleClick = (params: echarts.ECElementEvent) => {
      const clickedName = params.name;
      const found = ALGORITHMS.find(
        (a) =>
          a.shortName === clickedName ||
          a.name === clickedName ||
          clickedName.startsWith(a.shortName),
      );
      if (found) {
        onSelectAlgo(found.id);
      }
    };

    instance.on('click', handleClick);
    return () => {
      instance.off('click', handleClick);
    };
  }, [onSelectAlgo]);

  return <div ref={containerRef} className='h-72 w-full' />;
};

const BenchmarkDrawer: React.FC<BenchmarkDrawerProps> = ({
  isOpen,
  onClose,
  benchmarkResults,
  activeAlgorithm,
  activeEngine,
  wasmReady,
  showAllPaths3D,
  onToggleShowAllPaths3D,
  onRunAllBenchmark,
  onPreviewAlgorithm,
  rows,
  cols,
  wallCount,
  theme,
}) => {
  const [activeTab, setActiveTab] = useState<ChartTab>('bars');
  const [stressTestData, setStressTestData] = useState<ReturnType<
    typeof runHighScaleEngineStressTest
  > | null>(null);
  const [engineChartMode, setEngineChartMode] = useState<'board' | 'stress'>(
    'board',
  );

  const orderedEntries = useMemo(() => {
    return ALGORITHMS.map((meta) => ({
      meta,
      result: benchmarkResults[meta.id] ?? null,
    }));
  }, [benchmarkResults]);

  const populatedEntries = useMemo(
    () => orderedEntries.filter((e) => e.result !== null),
    [orderedEntries],
  );

  const minFoundPathLength = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    for (const entry of populatedEntries) {
      if (entry.result?.foundPath && entry.result.pathLength < min) {
        min = entry.result.pathLength;
      }
    }
    return Number.isFinite(min) ? min : null;
  }, [populatedEntries]);

  // Tab 1: Grouped Bar + Compute Time Dual-Axis ECharts Option
  const barChartOption = useMemo<echarts.EChartsOption>(() => {
    const categories = populatedEntries.map((e) => e.meta.shortName);
    const openData = populatedEntries.map(
      (e) => e.result?.totalOpenedCount ?? 0,
    );
    const exploredData = populatedEntries.map(
      (e) => e.result?.exploredCount ?? 0,
    );
    const pathData = populatedEntries.map((e) => e.result?.pathLength ?? 0);
    const timeUsData = populatedEntries.map(
      (e) => e.result?.computeTimeUs ?? 0,
    );

    const textColor = theme.isDark ? '#e2e8f0' : '#292524';
    const gridBorderColor = theme.isDark
      ? 'rgba(148, 163, 184, 0.16)'
      : 'rgba(120, 113, 108, 0.18)';

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      legend: {
        top: 0,
        textStyle: { color: textColor, fontSize: 11, fontWeight: 600 },
        data: [
          'Open Frontier (Queued)',
          'Explored (Visited)',
          'Tracked Path (Steps)',
          'Compute Time (μs)',
        ],
      },
      grid: {
        top: 38,
        left: 45,
        right: 52,
        bottom: 28,
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: {
          color: textColor,
          fontWeight: 700,
          fontSize: 11,
        },
        axisLine: { lineStyle: { color: gridBorderColor } },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Nodes',
          nameTextStyle: { color: textColor, fontSize: 10 },
          axisLabel: { color: textColor, fontSize: 10 },
          splitLine: { lineStyle: { color: gridBorderColor } },
        },
        {
          type: 'value',
          name: 'Time (μs)',
          nameTextStyle: { color: '#a855f7', fontSize: 10 },
          axisLabel: {
            color: '#a855f7',
            fontSize: 10,
            formatter: '{value} μs',
          },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Open Frontier (Queued)',
          type: 'bar',
          data: openData,
          itemStyle: {
            color: '#f5b83d',
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 22,
        },
        {
          name: 'Explored (Visited)',
          type: 'bar',
          data: exploredData,
          itemStyle: {
            color: '#64a6bd',
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 22,
        },
        {
          name: 'Tracked Path (Steps)',
          type: 'bar',
          data: pathData,
          itemStyle: {
            color: '#ff8533',
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 22,
        },
        {
          name: 'Compute Time (μs)',
          type: 'line',
          yAxisIndex: 1,
          data: timeUsData,
          smooth: 0.25,
          symbol: 'diamond',
          symbolSize: 8,
          lineStyle: {
            width: 2.5,
            type: 'dashed',
            color: '#a855f7',
          },
          itemStyle: {
            color: '#a855f7',
          },
        },
      ],
    };
  }, [populatedEntries, theme.isDark]);

  // Tab 2: Engine Showdown Chart (JS Linear Array vs JS Binary Min-Heap vs Rust Wasm)
  const engineShowdownOption = useMemo<echarts.EChartsOption>(() => {
    const textColor = theme.isDark ? '#e2e8f0' : '#292524';
    const gridBorderColor = theme.isDark
      ? 'rgba(148, 163, 184, 0.16)'
      : 'rgba(120, 113, 108, 0.18)';

    const isStress = engineChartMode === 'stress' && stressTestData !== null;

    const categories = isStress
      ? stressTestData.entries.map(
          (e) => `${e.shortName}${e.usesBinaryHeap ? ' (Heap)' : ''}`,
        )
      : populatedEntries.map(
          (e) => `${e.meta.shortName}${e.meta.usesBinaryHeap ? ' (Heap)' : ''}`,
        );

    const jsArraySeries = isStress
      ? stressTestData.entries.map((e) => e.jsArrayUs)
      : populatedEntries.map(
          (e) =>
            e.result?.engineTimings?.jsArrayUs ?? e.result?.computeTimeUs ?? 0,
        );

    const jsHeapSeries = isStress
      ? stressTestData.entries.map((e) => e.jsHeapUs)
      : populatedEntries.map(
          (e) =>
            e.result?.engineTimings?.jsHeapUs ?? e.result?.computeTimeUs ?? 0,
        );

    const rustWasmSeries = isStress
      ? stressTestData.entries.map((e) => e.rustWasmUs ?? 0)
      : populatedEntries.map(
          (e) => e.result?.engineTimings?.rustWasmUs ?? 0,
        );

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      legend: {
        top: 0,
        textStyle: { color: textColor, fontSize: 11, fontWeight: 600 },
        data: [
          'JS Linear Array O(N)',
          'JS Binary Min-Heap O(log N)',
          'Rust Wasm + Binary Heap',
        ],
      },
      grid: {
        top: 38,
        left: 55,
        right: 24,
        bottom: 28,
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: {
          color: textColor,
          fontWeight: 700,
          fontSize: 10.5,
        },
        axisLine: { lineStyle: { color: gridBorderColor } },
      },
      yAxis: {
        type: 'value',
        name: 'Execution Time (μs — Lower is Faster)',
        nameTextStyle: { color: textColor, fontSize: 10 },
        axisLabel: {
          color: textColor,
          fontSize: 10,
          formatter: '{value} μs',
        },
        splitLine: { lineStyle: { color: gridBorderColor } },
      },
      series: [
        {
          name: 'JS Linear Array O(N)',
          type: 'bar',
          data: jsArraySeries,
          itemStyle: {
            color: '#94a3b8',
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 22,
        },
        {
          name: 'JS Binary Min-Heap O(log N)',
          type: 'bar',
          data: jsHeapSeries,
          itemStyle: {
            color: '#3b82f6',
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 22,
        },
        {
          name: 'Rust Wasm + Binary Heap',
          type: 'bar',
          data: rustWasmSeries,
          itemStyle: {
            color: '#f97316',
            borderRadius: [4, 4, 0, 0],
          },
          barMaxWidth: 22,
        },
      ],
    };
  }, [
    engineChartMode,
    stressTestData,
    populatedEntries,
    theme.isDark,
  ]);

  // Tab 3: Step-by-Step Manhattan Distance Convergence Curve ECharts Option
  const convergenceChartOption = useMemo<echarts.EChartsOption>(() => {
    let maxSteps = 0;
    for (const entry of populatedEntries) {
      const len = entry.result?.convergenceTrace.length ?? 0;
      if (len > maxSteps) maxSteps = len;
    }

    const xSteps = Array.from({ length: maxSteps }, (_, i) => i + 1);
    const textColor = theme.isDark ? '#e2e8f0' : '#292524';
    const gridBorderColor = theme.isDark
      ? 'rgba(148, 163, 184, 0.16)'
      : 'rgba(120, 113, 108, 0.18)';

    const series: echarts.SeriesOption[] = populatedEntries.map((entry) => {
      const isCurrent = entry.meta.id === activeAlgorithm;
      const milestones = entry.result?.checkpointMilestones ?? [];

      return {
        name: entry.meta.shortName,
        type: 'line',
        data: entry.result?.convergenceTrace ?? [],
        showSymbol: false,
        smooth: 0.2,
        lineStyle: {
          width: isCurrent ? 3.2 : 1.8,
          color: entry.meta.color,
        },
        itemStyle: {
          color: entry.meta.color,
        },
        ...(isCurrent && milestones.length > 0
          ? {
              markLine: {
                symbol: ['none', 'circle'],
                lineStyle: {
                  color: '#06b6d4',
                  type: 'dashed',
                  width: 1.8,
                },
                label: {
                  color: '#06b6d4',
                  fontWeight: 'bold',
                  fontSize: 10,
                  formatter: '{b}',
                },
                data: milestones.map((m) => ({
                  name: `⚑ CP ${m.checkpointNumber} (Step ${m.explorationStepIndex})`,
                  xAxis: Math.max(0, m.explorationStepIndex - 1),
                })),
              },
              markPoint: {
                symbol: 'pin',
                symbolSize: 34,
                itemStyle: { color: '#06b6d4' },
                label: {
                  color: '#ffffff',
                  fontWeight: 'bold',
                  fontSize: 9,
                },
                data: milestones.map((m) => ({
                  name: `CP ${m.checkpointNumber}`,
                  value: `CP${m.checkpointNumber}`,
                  coord: [Math.max(0, m.explorationStepIndex - 1), 0],
                })),
              },
            }
          : {}),
      };
    });

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
      },
      legend: {
        top: 0,
        textStyle: { color: textColor, fontSize: 11, fontWeight: 600 },
      },
      grid: {
        top: 38,
        left: 48,
        right: 24,
        bottom: 32,
      },
      xAxis: {
        type: 'category',
        name: 'Exploration Step #',
        nameLocation: 'middle',
        nameGap: 20,
        nameTextStyle: { color: textColor, fontSize: 10, fontWeight: 600 },
        data: xSteps,
        axisLabel: { color: textColor, fontSize: 10 },
        axisLine: { lineStyle: { color: gridBorderColor } },
      },
      yAxis: {
        type: 'value',
        name: 'Manhattan Dist to Target',
        nameTextStyle: { color: textColor, fontSize: 10 },
        axisLabel: { color: textColor, fontSize: 10 },
        splitLine: { lineStyle: { color: gridBorderColor } },
      },
      series,
    };
  }, [populatedEntries, activeAlgorithm, theme.isDark]);

  const handleRunStressTest = () => {
    const stressRes = runHighScaleEngineStressTest(120);
    setStressTestData(stressRes);
    setEngineChartMode('stress');
    setActiveTab('engines');
  };

  if (!isOpen) return null;

  const cardBg = theme.isDark
    ? 'bg-slate-900/95 text-slate-100 border-slate-700/90'
    : 'bg-[#faf7f0]/96 text-stone-800 border-stone-300/90';

  const subCardBg = theme.isDark
    ? 'bg-slate-800/80 border-slate-700'
    : 'bg-stone-200/60 border-stone-300/80';

  const tabActiveClass = theme.isDark
    ? 'bg-blue-600 text-white shadow-xs'
    : 'bg-stone-800 text-stone-50 shadow-xs';

  const engineLabel =
    activeEngine === 'rust-wasm'
      ? '🦀 Rust Wasm + Binary Heap'
      : activeEngine === 'js-heap'
        ? '⚡ JS Binary Min-Heap'
        : 'JS Linear Array';

  return (
    <div
      className='pointer-events-auto fixed right-4 bottom-16 z-20 flex w-[min(95vw,730px)] flex-col gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl transition-all duration-200 select-none'
      style={{
        backgroundColor: theme.isDark
          ? 'rgba(15, 23, 42, 0.94)'
          : 'rgba(250, 247, 240, 0.96)',
        borderColor: theme.isDark
          ? 'rgba(51, 65, 85, 0.85)'
          : 'rgba(214, 211, 209, 0.9)',
        color: theme.isDark ? '#f1f5f9' : '#1c1917',
      }}
    >
      {/* Top Drawer Header */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2.5'>
          <span className='flex h-7 w-7 items-center justify-center rounded-xl bg-amber-500/20 text-sm font-bold text-amber-500'>
            📊
          </span>
          <div>
            <div className='flex items-center gap-2'>
              <h3 className='text-sm font-extrabold tracking-tight'>
                Algorithm & Engine Benchmark
              </h3>
              <span className='rounded-md bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-500'>
                {engineLabel} {wasmReady ? '• Wasm Ready' : ''}
              </span>
            </div>
            <p className='text-[11px] opacity-65'>
              Board: {cols}×{rows} ({rows * cols} nodes) • Walls:{' '}
              <strong>{wallCount}</strong>
              {minFoundPathLength !== null && (
                <>
                  {' '}
                  • Optimal Shortest Route:{' '}
                  <strong>{minFoundPathLength} steps</strong>
                </>
              )}
            </p>
          </div>
        </div>

        <div className='flex items-center gap-1.5'>
          <button
            type='button'
            onClick={() => {
              setEngineChartMode('board');
              onRunAllBenchmark();
            }}
            className='cursor-pointer rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-95'
          >
            ⚡ Benchmark All 6
          </button>

          {populatedEntries.length >= 2 && (
            <button
              type='button'
              onClick={onToggleShowAllPaths3D}
              className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                showAllPaths3D
                  ? 'border-purple-500 bg-purple-600 text-white shadow-sm'
                  : `${subCardBg} opacity-85 hover:opacity-100`
              }`}
              title='Draw all 6 algorithms routes simultaneously as parallel 3D transit lines on the board'
            >
              {showAllPaths3D ? '🛣️ 3D Multi-Path: ON' : '🛣️ Compare 3D Paths'}
            </button>
          )}

          <button
            type='button'
            onClick={onClose}
            className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${subCardBg} hover:opacity-80`}
            title='Close Benchmark Drawer'
          >
            ✕
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div
          className={`flex flex-wrap items-center gap-1 rounded-xl border p-1 ${subCardBg}`}
        >
          <button
            type='button'
            onClick={() => setActiveTab('bars')}
            className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === 'bars'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            📊 Nodes & Time
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('engines')}
            className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === 'engines'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            🦀 Heap vs. Rust Wasm
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('convergence')}
            className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === 'convergence'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            📈 Convergence Curve
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('table')}
            className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === 'table'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            🏆 Breakdown ({populatedEntries.length}/6)
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {populatedEntries.length === 0 ? (
        <div
          className={`flex h-60 flex-col items-center justify-center gap-3 rounded-xl border p-6 text-center ${subCardBg}`}
        >
          <p className='text-xs font-semibold opacity-80'>
            No benchmark data recorded for the current board layout yet.
          </p>
          <button
            type='button'
            onClick={onRunAllBenchmark}
            className='cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400'
          >
            ⚡ Run All 6 Algorithms Now
          </button>
        </div>
      ) : (
        <>
          {activeTab === 'bars' && (
            <div className={`rounded-xl border p-2.5 ${subCardBg}`}>
              <EChartsBox
                option={barChartOption}
                isDark={theme.isDark}
                onSelectAlgo={onPreviewAlgorithm}
              />
            </div>
          )}

          {activeTab === 'engines' && (
            <div className='flex flex-col gap-2'>
              <div className='flex flex-wrap items-center justify-between gap-2 px-1'>
                <div className='flex items-center gap-1.5 text-[11px]'>
                  <button
                    type='button'
                    onClick={() => setEngineChartMode('board')}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 font-semibold transition ${
                      engineChartMode === 'board'
                        ? tabActiveClass
                        : `${subCardBg} opacity-75 hover:opacity-100`
                    }`}
                  >
                    Active Board ({cols}×{rows} = {rows * cols} nodes)
                  </button>
                  <button
                    type='button'
                    onClick={handleRunStressTest}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 font-bold transition ${
                      engineChartMode === 'stress'
                        ? 'border-orange-500 bg-orange-500 text-white'
                        : 'border-orange-500/40 bg-orange-500/15 text-orange-500 hover:bg-orange-500/25'
                    }`}
                  >
                    🔥 Run 120×120 (14,400 Nodes) Scale Stress Test
                  </button>
                </div>

                <span className='text-[10px] opacity-70'>
                  Note: Binary Min-Heap applies to{' '}
                  <strong>A*, Dijkstra, Greedy</strong> (FIFO Ring Queue for
                  BFS).
                </span>
              </div>

              <div className={`rounded-xl border p-2.5 ${subCardBg}`}>
                <EChartsBox
                  option={engineShowdownOption}
                  isDark={theme.isDark}
                  onSelectAlgo={onPreviewAlgorithm}
                />
              </div>

              {engineChartMode === 'stress' && stressTestData && (
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-500/10 px-3 py-1.5 text-[11px]'>
                  <span>
                    <strong>120×120 Stress Test (14,400 nodes):</strong> Notice
                    how <strong>A* & Dijkstra</strong> drop from{' '}
                    <span className='font-mono font-bold'>
                      {stressTestData.entries[1]?.jsArrayUs} μs
                    </span>{' '}
                    (Linear Array) down to{' '}
                    <span className='font-mono font-bold text-blue-500'>
                      {stressTestData.entries[1]?.jsHeapUs} μs
                    </span>{' '}
                    (JS Binary Heap) and{' '}
                    <span className='font-mono font-bold text-orange-500'>
                      {stressTestData.entries[1]?.rustWasmUs ?? '—'} μs
                    </span>{' '}
                    (🦀 Rust Wasm —{' '}
                    <strong>
                      {stressTestData.entries[1]?.rustSpeedupX ??
                        stressTestData.entries[1]?.heapSpeedupX}
                      x faster
                    </strong>
                    )!
                  </span>
                </div>
              )}
            </div>
          )}

          {activeTab === 'convergence' && (
            <div className={`rounded-xl border p-2.5 ${subCardBg}`}>
              <EChartsBox
                option={convergenceChartOption}
                isDark={theme.isDark}
                onSelectAlgo={onPreviewAlgorithm}
              />
            </div>
          )}

          {activeTab === 'table' && (
            <div
              className={`max-h-72 overflow-y-auto rounded-xl border ${subCardBg}`}
            >
              <table className='w-full text-left text-xs'>
                <thead className='border-b border-current/10 text-[10.5px] uppercase opacity-65'>
                  <tr>
                    <th className='px-3 py-2'>Algorithm & Queue Structure</th>
                    <th className='px-2 py-2 text-right'>Open</th>
                    <th className='px-2 py-2 text-right'>Explored</th>
                    <th className='px-2 py-2 text-right'>Path</th>
                    <th className='px-2 py-2 text-right'>JS Array</th>
                    <th className='px-2 py-2 text-right text-blue-500'>
                      JS Heap
                    </th>
                    <th className='px-2 py-2 text-right text-orange-500'>
                      🦀 Rust Wasm
                    </th>
                    <th className='px-2.5 py-2 text-right'>3D</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-current/10'>
                  {orderedEntries.map(({ meta, result }) => {
                    const isCurrent = meta.id === activeAlgorithm;
                    const isOptimal =
                      result?.foundPath &&
                      minFoundPathLength !== null &&
                      result.pathLength === minFoundPathLength;
                    const detourDiff =
                      result?.foundPath && minFoundPathLength !== null
                        ? result.pathLength - minFoundPathLength
                        : 0;

                    return (
                      <tr
                        key={meta.id}
                        onClick={() => result && onPreviewAlgorithm(meta.id)}
                        className={`cursor-pointer transition ${
                          isCurrent
                            ? 'bg-blue-500/15 font-semibold'
                            : 'hover:bg-current/5'
                        }`}
                      >
                        <td className='px-3 py-2'>
                          <div className='flex flex-col'>
                            <div className='flex items-center gap-1.5'>
                              <span
                                className='inline-block h-2.5 w-2.5 rounded-full'
                                style={{ backgroundColor: meta.color }}
                              />
                              <span>{meta.name}</span>
                            </div>
                            <span className='pl-4 text-[10px] opacity-65'>
                              {meta.queueStructureLabel}
                            </span>
                          </div>
                        </td>
                        <td className='px-2 py-2 text-right font-mono'>
                          {result ? result.totalOpenedCount : '—'}
                        </td>
                        <td className='px-2 py-2 text-right font-mono'>
                          {result ? result.exploredCount : '—'}
                        </td>
                        <td className='px-2 py-2 text-right font-mono'>
                          {result ? (
                            result.foundPath ? (
                              <div className='flex items-center justify-end gap-1'>
                                <span>{result.pathLength}</span>
                                {isOptimal ? (
                                  <span className='rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-500'>
                                    Opt
                                  </span>
                                ) : (
                                  <span className='rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-500'>
                                    +{detourDiff}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className='text-rose-500'>Blocked</span>
                            )
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className='px-2 py-2 text-right font-mono opacity-75'>
                          {result?.engineTimings
                            ? `${result.engineTimings.jsArrayUs} μs`
                            : '—'}
                        </td>
                        <td className='px-2 py-2 text-right font-mono font-bold text-blue-500'>
                          {result?.engineTimings
                            ? `${result.engineTimings.jsHeapUs} μs`
                            : result
                              ? `${result.computeTimeUs} μs`
                              : '—'}
                        </td>
                        <td className='px-2 py-2 text-right font-mono font-bold text-orange-500'>
                          {result?.engineTimings?.rustWasmUs != null
                            ? `${result.engineTimings.rustWasmUs} μs`
                            : '—'}
                        </td>
                        <td className='px-2.5 py-2 text-right'>
                          <button
                            type='button'
                            onClick={(e) => {
                              e.stopPropagation();
                              onPreviewAlgorithm(meta.id);
                            }}
                            className={`cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold transition ${
                              isCurrent
                                ? 'bg-blue-600 text-white'
                                : 'bg-current/10 hover:bg-current/20'
                            }`}
                          >
                            {isCurrent ? 'Active' : 'View'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Quick Interactive Algorithm Pills Footer inside Drawer */}
          <div className='flex flex-wrap items-center justify-between gap-1.5 pt-0.5'>
            <div className='flex flex-wrap items-center gap-1.5'>
              {orderedEntries.map(({ meta, result }) => {
                const isCurrent = meta.id === activeAlgorithm;
                return (
                  <button
                    key={meta.id}
                    type='button'
                    onClick={() => onPreviewAlgorithm(meta.id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                      isCurrent
                        ? 'border-blue-500 bg-blue-500/20'
                        : `${cardBg} opacity-75 hover:opacity-100`
                    }`}
                  >
                    <span
                      className='inline-block h-2.5 w-2.5 rounded-full'
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.shortName}</span>
                    {meta.usesBinaryHeap && (
                      <span className='rounded bg-blue-500/20 px-1 text-[9px] text-blue-400'>
                        Heap
                      </span>
                    )}
                    {result && (
                      <span className='font-mono text-[10px] opacity-75'>
                        ({result.pathLength}p / {result.exploredCount}e)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default BenchmarkDrawer;
