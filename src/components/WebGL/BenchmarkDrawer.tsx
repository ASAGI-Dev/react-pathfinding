import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';

import * as echarts from 'echarts';

import { cn } from '../../utils/helper';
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
  isDockedSidebar: boolean;
  onToggleDockedSidebar: () => void;
  isMobile: boolean;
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
  checkpointCount: number;
  theme: ThemePalette;
}

type ChartTab = 'showcase' | 'bars' | 'engines' | 'convergence' | 'table';

export interface EChartsBoxHandle {
  downloadPng: (filename: string, bgColor: string) => void;
  resetZoom: () => void;
}

interface EChartsBoxProps {
  option: echarts.EChartsOption;
  isDark: boolean;
  heightClass?: string;
  onSelectAlgo?: (algoId: AlgorithmId) => void;
  chartHandleRef?: React.Ref<EChartsBoxHandle>;
}

const EChartsBox: React.FC<EChartsBoxProps> = ({
  option,
  isDark,
  heightClass = 'h-72',
  onSelectAlgo,
  chartHandleRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useImperativeHandle(chartHandleRef, () => ({
    downloadPng: (filename: string, bgColor: string) => {
      const instance = chartRef.current;
      if (!instance) return;
      const dataUrl = instance.getDataURL({
        type: 'png',
        pixelRatio: 2,
        backgroundColor: bgColor,
      });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    },
    resetZoom: () => {
      const instance = chartRef.current;
      if (!instance) return;
      instance.dispatchAction({
        type: 'dataZoom',
        start: 0,
        end: 100,
      });
    },
  }));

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

  return <div ref={containerRef} className={cn('w-full', heightClass)} />;
};

const BenchmarkDrawer: React.FC<BenchmarkDrawerProps> = ({
  isOpen,
  onClose,
  isDockedSidebar,
  onToggleDockedSidebar,
  isMobile,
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
  checkpointCount,
  theme,
}) => {
  const [activeTab, setActiveTab] = useState<ChartTab>('bars');
  const [isWideModal, setIsWideModal] = useState<boolean>(false);
  const [stressTestData, setStressTestData] = useState<ReturnType<
    typeof runHighScaleEngineStressTest
  > | null>(null);
  const [engineChartMode, setEngineChartMode] = useState<'board' | 'stress'>(
    'board',
  );

  const activeChartRef = useRef<EChartsBoxHandle | null>(null);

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

  // Tab 1: Grouped Bar + Compute Time Dual-Axis ECharts Option (with inside + slider dataZoom)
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
        textStyle: { color: textColor, fontSize: 10.5, fontWeight: 600 },
        data: [
          'Open Frontier (Queued)',
          'Explored (Visited)',
          'Tracked Path (Steps)',
          'Compute Time (μs)',
        ],
      },
      grid: {
        top: 80, // default 40 but it's overlapped with legends
        left: 45,
        right: 52,
        bottom: 48,
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: 0,
        },
        {
          type: 'slider',
          xAxisIndex: 0,
          height: 16,
          bottom: 4,
          borderColor: gridBorderColor,
          textStyle: { color: textColor, fontSize: 9 },
        },
      ],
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
          emphasis: {
            focus: 'series',
          },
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
          emphasis: {
            focus: 'series',
          },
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
          emphasis: {
            focus: 'series',
          },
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
          emphasis: {
            focus: 'series',
          },
        },
      ],
    };
  }, [populatedEntries, theme.isDark]);

  // Tab 2: Engine Showdown Chart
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
      : populatedEntries.map((e) => e.result?.engineTimings?.rustWasmUs ?? 0);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      legend: {
        top: 0,
        textStyle: { color: textColor, fontSize: 10.5, fontWeight: 600 },
        data: [
          'JS Linear Array O(N)',
          'JS Binary Min-Heap O(log N)',
          'Rust Wasm + Binary Heap',
        ],
      },
      grid: {
        top: 80, // default 40 but it's overlapped with legends
        left: 55,
        right: 24,
        bottom: 48,
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: 0,
        },
        {
          type: 'slider',
          xAxisIndex: 0,
          height: 16,
          bottom: 4,
          borderColor: gridBorderColor,
          textStyle: { color: textColor, fontSize: 9 },
        },
      ],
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
          emphasis: {
            focus: 'series',
          },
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
          emphasis: {
            focus: 'series',
          },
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
          emphasis: {
            focus: 'series',
          },
        },
      ],
    };
  }, [engineChartMode, stressTestData, populatedEntries, theme.isDark]);

  // Tab 3: Step-by-Step Manhattan Distance Convergence Curve (with DataZoom Slider + Mouse Wheel Zoom)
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
        emphasis: {
          focus: 'series',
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
        textStyle: { color: textColor, fontSize: 10.5, fontWeight: 600 },
      },
      grid: {
        top: 80, // default 40 but it's overlapped with legends
        left: 48,
        right: 24,
        bottom: 58,
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: 0,
          filterMode: 'none',
        },
        {
          type: 'slider',
          xAxisIndex: 0,
          height: 20,
          bottom: 4,
          borderColor: gridBorderColor,
          fillerColor: 'rgba(59, 130, 246, 0.22)',
          textStyle: { color: textColor, fontSize: 9 },
        },
      ],
      xAxis: {
        type: 'category',
        name: 'Exploration Step # (Scroll or Drag Slider to Zoom)',
        nameLocation: 'middle',
        nameGap: 20,
        nameTextStyle: { color: textColor, fontSize: 10, fontWeight: 600 },
        data: xSteps,
        axisLabel: { color: textColor, fontSize: 10 },
        axisLine: { lineStyle: { color: gridBorderColor } },
      },
      yAxis: {
        type: 'value',
        name: 'Manhattan Dist',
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

  // Download active ECharts canvas as high-resolution PNG
  const handleDownloadChartPng = useCallback(() => {
    const bgHex = theme.isDark ? '#0f172a' : '#faf7f0';
    const filename = `pathfinding-benchmark-${activeTab}-${cols}x${rows}.png`;
    activeChartRef.current?.downloadPng(filename, bgHex);
  }, [activeTab, cols, rows, theme.isDark]);

  // Download benchmark summary table as CSV file
  const handleDownloadCsv = useCallback(() => {
    const headers = [
      'Algorithm',
      'Queue_Structure',
      'Found_Path',
      'Open_Frontier',
      'Explored_Nodes',
      'Tracked_Path_Steps',
      'Efficiency_Pct',
      'JS_Array_us',
      'JS_Binary_Heap_us',
      'Rust_Wasm_us',
    ];
    const lines = [headers.join(',')];
    for (const { meta, result } of orderedEntries) {
      if (!result) continue;
      lines.push(
        [
          `"${meta.name}"`,
          `"${meta.queueStructureLabel}"`,
          result.foundPath,
          result.totalOpenedCount,
          result.exploredCount,
          result.pathLength,
          result.efficiencyPct,
          result.engineTimings?.jsArrayUs ?? result.computeTimeUs,
          result.engineTimings?.jsHeapUs ?? result.computeTimeUs,
          result.engineTimings?.rustWasmUs ?? '',
        ].join(','),
      );
    }
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pathfinding-benchmark-${cols}x${rows}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [orderedEntries, cols, rows]);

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

  const breakdownTable = (
    <div
      className={cn(
        'hover-scrollbar overflow-x-auto rounded-xl border',
        !isDockedSidebar && !isWideModal && 'max-h-72 overflow-y-auto',
        subCardBg,
      )}
    >
      <table className='w-full text-left text-xs'>
        <thead className='border-b border-current/10 text-[10px] uppercase opacity-65'>
          <tr>
            <th className='px-2.5 py-2'>Algorithm</th>
            <th className='px-1.5 py-2 text-right'>Open</th>
            <th className='px-1.5 py-2 text-right'>Expl</th>
            <th className='px-1.5 py-2 text-right'>Path</th>
            <th className='px-1.5 py-2 text-right'>Array</th>
            <th className='px-1.5 py-2 text-right text-blue-500'>JS Heap</th>
            <th className='px-1.5 py-2 text-right text-orange-500'>🦀 Wasm</th>
            <th className='px-2 py-2 text-right'>3D</th>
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
                className={cn(
                  'cursor-pointer transition',
                  isCurrent
                    ? 'bg-blue-500/15 font-semibold'
                    : 'hover:bg-current/5',
                )}
              >
                <td className='px-2.5 py-2'>
                  <div className='flex flex-col'>
                    <div className='flex items-center gap-1.5'>
                      <span
                        className='inline-block h-2.5 w-2.5 shrink-0 rounded-full'
                        style={{ backgroundColor: meta.color }}
                      />
                      <span>{meta.shortName}</span>
                    </div>
                    <span className='pl-4 text-[9.5px] opacity-60'>
                      {meta.queueStructureLabel}
                    </span>
                  </div>
                </td>
                <td className='px-1.5 py-2 text-right font-mono'>
                  {result ? result.totalOpenedCount : '—'}
                </td>
                <td className='px-1.5 py-2 text-right font-mono'>
                  {result ? result.exploredCount : '—'}
                </td>
                <td className='px-1.5 py-2 text-right font-mono'>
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
                <td className='px-1.5 py-2 text-right font-mono opacity-75'>
                  {result?.engineTimings
                    ? `${result.engineTimings.jsArrayUs}`
                    : '—'}
                </td>
                <td className='px-1.5 py-2 text-right font-mono font-bold text-blue-500'>
                  {result?.engineTimings
                    ? `${result.engineTimings.jsHeapUs}`
                    : result
                      ? `${result.computeTimeUs}`
                      : '—'}
                </td>
                <td className='px-1.5 py-2 text-right font-mono font-bold text-orange-500'>
                  {result?.engineTimings?.rustWasmUs != null
                    ? `${result.engineTimings.rustWasmUs}`
                    : '—'}
                </td>
                <td className='px-2 py-2 text-right'>
                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviewAlgorithm(meta.id);
                    }}
                    className={cn(
                      'cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition',
                      isCurrent
                        ? 'bg-blue-600 text-white'
                        : 'bg-current/10 hover:bg-current/20',
                    )}
                  >
                    {isCurrent ? 'On' : 'View'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const drawerContent = (
    <aside
      className={cn(
        'hover-scrollbar pointer-events-auto z-20 flex flex-col gap-3 transition-all duration-200 select-none',
        isWideModal
          ? 'max-h-[92vh] w-[min(96vw,1360px)] overflow-y-auto rounded-3xl border p-5 shadow-2xl'
          : isDockedSidebar
            ? 'h-full w-full overflow-y-auto border-l p-4 shadow-2xl'
            : isMobile
              ? 'fixed inset-2 overflow-y-auto rounded-2xl border p-4 shadow-2xl backdrop-blur-xl'
              : 'fixed right-4 bottom-16 max-h-[82vh] w-[min(95vw,760px)] overflow-y-auto rounded-2xl border p-4 shadow-2xl backdrop-blur-xl',
      )}
      style={{
        backgroundColor: theme.isDark
          ? 'rgba(15, 23, 42, 0.96)'
          : 'rgba(250, 247, 240, 0.98)',
        borderColor: theme.isDark
          ? 'rgba(51, 65, 85, 0.88)'
          : 'rgba(214, 211, 209, 0.92)',
        color: theme.isDark ? '#f1f5f9' : '#1c1917',
      }}
    >
      {/* Top Drawer Header */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2.5'>
          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-sm font-bold text-amber-500'>
            📊
          </span>
          <div>
            <div className='flex flex-wrap items-center gap-1.5'>
              <h3 className='text-sm font-extrabold tracking-tight'>
                Benchmark & Convergence
              </h3>
              <span className='rounded-md bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-500'>
                {engineLabel}
                {wasmReady ? ' • Wasm Ready' : ''}
              </span>
            </div>
            <p className='text-[11px] opacity-65'>
              Board: {cols}×{rows} ({rows * cols}) • Walls:{' '}
              <strong>{wallCount}</strong>
              {checkpointCount > 0 && (
                <>
                  {' '}
                  • CPs: <strong>{checkpointCount}</strong>
                </>
              )}
              {minFoundPathLength !== null && (
                <>
                  {' '}
                  • Optimal: <strong>{minFoundPathLength} steps</strong>
                </>
              )}
            </p>
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-1.5'>
          <button
            type='button'
            onClick={() => {
              setEngineChartMode('board');
              onRunAllBenchmark();
            }}
            className='cursor-pointer rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-95'
          >
            ⚡ Run All {ALGORITHMS.length}
          </button>

          {populatedEntries.length >= 2 && (
            <button
              type='button'
              onClick={onToggleShowAllPaths3D}
              className={cn(
                'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition',
                showAllPaths3D
                  ? 'border-purple-500 bg-purple-600 text-white shadow-sm'
                  : cn(subCardBg, 'opacity-85 hover:opacity-100'),
              )}
              title='Race all 12 algorithms simultaneously on the 3D board'
            >
              {showAllPaths3D ? '🏎️ 3D Race: ON' : '🏎️ 3D Race'}
            </button>
          )}

          {/* Wide Full Report Modal Toggle (Instagram Showcase Mode!) */}
          <button
            type='button'
            onClick={() => {
              setIsWideModal((w) => {
                const next = !w;
                if (next) {
                  setActiveTab('showcase');
                } else if (activeTab === 'showcase') {
                  setActiveTab('bars');
                }
                return next;
              });
            }}
            className={cn(
              'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition',
              isWideModal
                ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                : cn(subCardBg, 'hover:opacity-100'),
            )}
            title='Expand to Wide Full Report Showcase Modal (great for full charts & social sharing)'
          >
            {isWideModal ? '↙ Exit Full Report' : '📺 Full Report'}
          </button>

          {/* Toggle between 70:30 Docked Sidebar and Floating Popup on Desktop */}
          {!isMobile && !isWideModal && (
            <button
              type='button'
              onClick={onToggleDockedSidebar}
              className={cn(
                'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition',
                subCardBg,
                'hover:opacity-100',
              )}
              title='Toggle between 70:30 Docked Right Sidebar and Floating Popup'
            >
              {isDockedSidebar ? '⧉ Float' : '◫ Dock 70:30'}
            </button>
          )}

          <button
            type='button'
            onClick={() => {
              setIsWideModal(false);
              onClose();
            }}
            className={cn(
              'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold transition hover:opacity-80',
              subCardBg,
            )}
            title='Close Benchmark Panel'
          >
            ✕
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs + Export / Zoom Action Bar */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div
          className={cn(
            'flex flex-wrap items-center gap-1 rounded-xl border p-1',
            subCardBg,
          )}
        >
          {isWideModal && (
            <button
              type='button'
              onClick={() => setActiveTab('showcase')}
              className={cn(
                'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition',
                activeTab === 'showcase'
                  ? tabActiveClass
                  : 'opacity-70 hover:opacity-100',
              )}
            >
              🍱 Bento Showcase (All Charts)
            </button>
          )}
          <button
            type='button'
            onClick={() => setActiveTab('bars')}
            className={cn(
              'cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold transition',
              activeTab === 'bars'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100',
            )}
          >
            📊 Nodes & Time
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('engines')}
            className={cn(
              'cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold transition',
              activeTab === 'engines'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100',
            )}
          >
            🦀 Heap vs. Wasm
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('convergence')}
            className={cn(
              'cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold transition',
              activeTab === 'convergence'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100',
            )}
          >
            📈 Convergence
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('table')}
            className={cn(
              'cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold transition',
              activeTab === 'table'
                ? tabActiveClass
                : 'opacity-70 hover:opacity-100',
            )}
          >
            🏆 Table ({populatedEntries.length}/{ALGORITHMS.length})
          </button>
        </div>

        {/* Zoom Reset + Chart PNG & CSV Export Controls */}
        {populatedEntries.length > 0 && (
          <div className='flex items-center gap-1'>
            {activeTab !== 'table' && (
              <>
                <button
                  type='button'
                  onClick={() => activeChartRef.current?.resetZoom()}
                  className={cn(
                    'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition hover:opacity-100',
                    subCardBg,
                  )}
                  title='Reset chart zoom to 100%'
                >
                  🔍 Reset Zoom
                </button>
                <button
                  type='button'
                  onClick={handleDownloadChartPng}
                  className={cn(
                    'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition hover:opacity-100',
                    subCardBg,
                  )}
                  title='Download current ECharts visualization as 2x high-res PNG'
                >
                  📷 PNG
                </button>
              </>
            )}
            <button
              type='button'
              onClick={handleDownloadCsv}
              className={cn(
                'cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition hover:opacity-100',
                subCardBg,
              )}
              title='Download benchmark comparison table as CSV'
            >
              📥 CSV
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {populatedEntries.length === 0 ? (
        <div
          className={cn(
            'flex h-60 flex-col items-center justify-center gap-3 rounded-xl border p-6 text-center',
            subCardBg,
          )}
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
          {activeTab === 'showcase' && isWideModal && (
            <div className='flex flex-col gap-3'>
              <div className='grid grid-cols-1 gap-3 lg:grid-cols-2'>
                <div className={cn('rounded-2xl border p-3', subCardBg)}>
                  <div className='mb-1.5 text-xs font-extrabold opacity-80'>
                    📊 All {ALGORITHMS.length} Algorithms — Open Frontier vs.
                    Explored vs. Path & Compute Time
                  </div>
                  <EChartsBox
                    chartHandleRef={activeChartRef}
                    option={barChartOption}
                    isDark={theme.isDark}
                    heightClass='h-80'
                    onSelectAlgo={onPreviewAlgorithm}
                  />
                </div>

                <div className={cn('rounded-2xl border p-3', subCardBg)}>
                  <div className='mb-1.5 text-xs font-extrabold opacity-80'>
                    📈 Multi-Stage Target Convergence Curve (Scroll or Drag
                    Slider to Zoom)
                  </div>
                  <EChartsBox
                    option={convergenceChartOption}
                    isDark={theme.isDark}
                    heightClass='h-80'
                    onSelectAlgo={onPreviewAlgorithm}
                  />
                </div>
              </div>

              <div className={cn('rounded-2xl border p-3', subCardBg)}>
                <div className='mb-1.5 flex flex-wrap items-center justify-between gap-2'>
                  <span className='text-xs font-extrabold opacity-80'>
                    🦀 Compute Engine Showdown: JS Linear Array O(N) vs. JS
                    Binary Min-Heap O(log N) vs. Rust Wasm
                  </span>
                  <button
                    type='button'
                    onClick={() => {
                      const stressRes = runHighScaleEngineStressTest(120);
                      setStressTestData(stressRes);
                      setEngineChartMode((m) =>
                        m === 'stress' ? 'board' : 'stress',
                      );
                    }}
                    className='cursor-pointer rounded-lg border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-bold text-orange-500 hover:bg-orange-500/25'
                  >
                    {engineChartMode === 'stress'
                      ? `Showing 120×120 (14,400 Nodes) Stress Test — Click for Active Board`
                      : `🔥 Toggle 120×120 (14,400 Nodes) Stress Test`}
                  </button>
                </div>
                <EChartsBox
                  option={engineShowdownOption}
                  isDark={theme.isDark}
                  heightClass='h-72'
                  onSelectAlgo={onPreviewAlgorithm}
                />
              </div>
            </div>
          )}

          {activeTab === 'bars' && (
            <div className={cn('rounded-xl border p-2.5', subCardBg)}>
              <EChartsBox
                chartHandleRef={activeChartRef}
                option={barChartOption}
                isDark={theme.isDark}
                heightClass={isWideModal ? 'h-96' : 'h-72'}
                onSelectAlgo={onPreviewAlgorithm}
              />
            </div>
          )}

          {activeTab === 'engines' && (
            <div className='flex flex-col gap-2'>
              <div className='flex flex-wrap items-center justify-between gap-2 px-1'>
                <div className='flex flex-wrap items-center gap-1.5 text-[11px]'>
                  <button
                    type='button'
                    onClick={() => setEngineChartMode('board')}
                    className={cn(
                      'cursor-pointer rounded-lg border px-2.5 py-1 font-semibold transition',
                      engineChartMode === 'board'
                        ? tabActiveClass
                        : cn(subCardBg, 'opacity-75 hover:opacity-100'),
                    )}
                  >
                    Active Board ({cols}×{rows})
                  </button>
                  <button
                    type='button'
                    onClick={handleRunStressTest}
                    className={cn(
                      'cursor-pointer rounded-lg border px-2.5 py-1 font-bold transition',
                      engineChartMode === 'stress'
                        ? 'border-orange-500 bg-orange-500 text-white'
                        : 'border-orange-500/40 bg-orange-500/15 text-orange-500 hover:bg-orange-500/25',
                    )}
                  >
                    🔥 120×120 (14.4K Nodes) Stress Test
                  </button>
                </div>
              </div>

              <div className={cn('rounded-xl border p-2.5', subCardBg)}>
                <EChartsBox
                  chartHandleRef={activeChartRef}
                  option={engineShowdownOption}
                  isDark={theme.isDark}
                  heightClass={isWideModal ? 'h-96' : 'h-72'}
                  onSelectAlgo={onPreviewAlgorithm}
                />
              </div>

              {engineChartMode === 'stress' && stressTestData && (
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-500/10 px-3 py-1.5 text-[11px]'>
                  <span>
                    <strong>120×120 Stress Test:</strong> A* & Dijkstra drop
                    from{' '}
                    <span className='font-mono font-bold'>
                      {stressTestData.entries[1]?.jsArrayUs} μs
                    </span>{' '}
                    (Array) to{' '}
                    <span className='font-mono font-bold text-blue-500'>
                      {stressTestData.entries[1]?.jsHeapUs} μs
                    </span>{' '}
                    (JS Heap) and{' '}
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
            <div className={cn('rounded-xl border p-2.5', subCardBg)}>
              <EChartsBox
                chartHandleRef={activeChartRef}
                option={convergenceChartOption}
                isDark={theme.isDark}
                heightClass={isWideModal ? 'h-96' : 'h-76'}
                onSelectAlgo={onPreviewAlgorithm}
              />
            </div>
          )}

          {/* In Docked 70:30 Sidebar mode or Full Report Showcase mode, show the full Breakdown Table right below the charts! */}
          {(activeTab === 'table' ||
            activeTab === 'showcase' ||
            isDockedSidebar) &&
            breakdownTable}

          {/* Quick Interactive Algorithm Pills Footer */}
          <div className='flex flex-wrap items-center justify-between gap-1.5 pt-0.5'>
            <div className='flex flex-wrap items-center gap-1.5'>
              {orderedEntries.map(({ meta, result }) => {
                const isCurrent = meta.id === activeAlgorithm;
                return (
                  <button
                    key={meta.id}
                    type='button'
                    onClick={() => onPreviewAlgorithm(meta.id)}
                    className={cn(
                      'flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition',
                      isCurrent
                        ? 'border-blue-500 bg-blue-500/20'
                        : cn(cardBg, 'opacity-75 hover:opacity-100'),
                    )}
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
    </aside>
  );

  if (isWideModal) {
    return (
      <div className='pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm'>
        {drawerContent}
      </div>
    );
  }

  return drawerContent;
};

export default BenchmarkDrawer;
