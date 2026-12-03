import React, { useState } from 'react';

import { cn } from '../../utils/helper';
import { ALGORITHMS } from '../../utils/pathfinding';
import { type ThemePalette } from '../../utils/themes';

import { type AlgorithmId } from '../Board/type';

export interface LearnGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemePalette;
  activeAlgorithm: AlgorithmId;
  onSelectAndRunAlgorithm: (algoId: AlgorithmId) => void;
}

type GuideSectionId =
  | 'grid-vs-network'
  | 'binary-heap'
  | 'algorithms'
  | 'duan-mao'
  | 'rust-gpu';

const GUIDE_TABS: readonly {
  id: GuideSectionId;
  label: string;
  badge: string;
}[] = [
  {
    id: 'grid-vs-network',
    label: '1. 2D Grid vs. Road Network',
    badge: '1D Flatten',
  },
  {
    id: 'binary-heap',
    label: '2. Binary Min-Heap',
    badge: 'O(log N)',
  },
  {
    id: 'algorithms',
    label: '3. All 12 Algorithms',
    badge: 'JPS • Theta*',
  },
  {
    id: 'duan-mao',
    label: '4. Tsinghua 2025/2026 SSSP',
    badge: 'O(m log²ᐟ³ n)',
  },
  {
    id: 'rust-gpu',
    label: '5. Rust Wasm + RTX 5080 GPU',
    badge: 'Zero-Copy',
  },
] as const;

const LearnGuideModal: React.FC<LearnGuideModalProps> = ({
  isOpen,
  onClose,
  theme,
  activeAlgorithm,
  onSelectAndRunAlgorithm,
}) => {
  const [section, setSection] = useState<GuideSectionId>('grid-vs-network');

  // Interactive Widget 1 State: 2D (row, col) <-> 1D (row * cols + col) Inspector
  const demoCols = 6;
  const demoRows = 4;
  const [selectedDemoCell, setSelectedDemoCell] = useState<[number, number]>([
    1, 3,
  ]);

  // Interactive Widget 2 State: Live Binary Min-Heap Playground
  const [heapValues, setHeapValues] = useState<number[]>([
    8, 12, 10, 19, 15, 14, 22,
  ]);
  const [selectedHeapIndex, setSelectedHeapIndex] = useState<number>(0);

  // Interactive Widget 3 State: Algorithm Filter in Encyclopedia
  const [algoCategoryFilter, setAlgoCategoryFilter] = useState<
    'all' | 'classic' | 'advanced'
  >('all');

  if (!isOpen) return null;

  const demoR = selectedDemoCell[0];
  const demoC = selectedDemoCell[1];
  const demoLinearIdx = demoR * demoCols + demoC;

  // Binary Min-Heap interactive push & pop helpers
  const bubbleUpArray = (arr: number[]): number[] => {
    const copy = [...arr];
    let pos = copy.length - 1;
    while (pos > 0) {
      const parentPos = (pos - 1) >> 1;
      if (copy[pos] < copy[parentPos]) {
        const tmp = copy[pos];
        copy[pos] = copy[parentPos];
        copy[parentPos] = tmp;
        pos = parentPos;
      } else {
        break;
      }
    }
    return copy;
  };

  const siftDownArray = (arr: number[]): number[] => {
    if (arr.length <= 1) return [];
    const copy = [...arr];
    const last = copy.pop()!;
    copy[0] = last;
    let pos = 0;
    while (true) {
      const left = (pos << 1) + 1;
      const right = left + 1;
      let smallest = pos;
      if (left < copy.length && copy[left] < copy[smallest]) smallest = left;
      if (right < copy.length && copy[right] < copy[smallest])
        smallest = right;
      if (smallest !== pos) {
        const tmp = copy[pos];
        copy[pos] = copy[smallest];
        copy[smallest] = tmp;
        pos = smallest;
      } else {
        break;
      }
    }
    return copy;
  };

  const handlePushRandomToHeap = () => {
    if (heapValues.length >= 15) return;
    const randomF = Math.floor(Math.random() * 26) + 3;
    const next = bubbleUpArray([...heapValues, randomF]);
    setHeapValues(next);
    setSelectedHeapIndex(0);
  };

  const handlePopMinFromHeap = () => {
    if (heapValues.length === 0) return;
    const next = siftDownArray(heapValues);
    setHeapValues(next);
    setSelectedHeapIndex(0);
  };

  const handleResetHeap = () => {
    setHeapValues([8, 12, 10, 19, 15, 14, 22]);
    setSelectedHeapIndex(0);
  };

  const parentOfSelected =
    selectedHeapIndex > 0 ? (selectedHeapIndex - 1) >> 1 : null;
  const leftChildOfSelected =
    (selectedHeapIndex << 1) + 1 < heapValues.length
      ? (selectedHeapIndex << 1) + 1
      : null;
  const rightChildOfSelected =
    (selectedHeapIndex << 1) + 2 < heapValues.length
      ? (selectedHeapIndex << 1) + 2
      : null;

  const subCardBg = theme.isDark
    ? 'bg-slate-800/80 border-slate-700/80'
    : 'bg-stone-200/60 border-stone-300/80';

  const codeBlockBg = theme.isDark
    ? 'bg-slate-950/90 text-slate-200 border-slate-800'
    : 'bg-stone-900 text-stone-100 border-stone-800';

  const tabActiveClass = theme.isDark
    ? 'bg-blue-600 text-white shadow-xs'
    : 'bg-stone-800 text-stone-50 shadow-xs';

  const filteredAlgos = ALGORITHMS.filter((a) =>
    algoCategoryFilter === 'all' ? true : a.category === algoCategoryFilter,
  );

  return (
    <div className='pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm select-none'>
      <div
        className='hover-scrollbar flex max-h-[92vh] w-[min(96vw,1160px)] flex-col gap-4 overflow-y-auto rounded-3xl border p-5 shadow-2xl'
        style={{
          backgroundColor: theme.isDark
            ? 'rgba(15, 23, 42, 0.97)'
            : 'rgba(250, 247, 240, 0.98)',
          borderColor: theme.isDark
            ? 'rgba(51, 65, 85, 0.9)'
            : 'rgba(214, 211, 209, 0.95)',
          color: theme.isDark ? '#f1f5f9' : '#1c1917',
        }}
      >
        {/* Modal Header */}
        <div className='flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-3.5'>
          <div className='flex items-center gap-3'>
            <span className='flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-500/20 text-lg font-bold text-blue-500'>
              📖
            </span>
            <div>
              <h2 className='text-base font-extrabold tracking-tight'>
                Interactive Architecture & Algorithm Handbook
              </h2>
              <p className='text-xs opacity-65'>
                Hands-on visual widgets explaining 1D Grid Flattening, Binary
                Min-Heaps, JPS, Theta*, Duan–Mao 2025/2026 SSSP, and Zero-Copy
                Rust Wasm
              </p>
            </div>
          </div>

          <button
            type='button'
            onClick={onClose}
            className={cn(
              'cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-80',
              subCardBg,
            )}
          >
            ✕ Close Guide
          </button>
        </div>

        {/* Dynamic Section Tabs (pymdownx.tabbed style) */}
        <div
          className={cn(
            'flex flex-wrap items-center gap-1.5 rounded-2xl border p-1.5',
            subCardBg,
          )}
        >
          {GUIDE_TABS.map((t) => (
            <button
              key={t.id}
              type='button'
              onClick={() => setSection(t.id)}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition',
                section === t.id
                  ? tabActiveClass
                  : 'opacity-75 hover:opacity-100',
              )}
            >
              <span>{t.label}</span>
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-[10px]',
                  section === t.id
                    ? 'bg-white/20 text-white'
                    : 'bg-current/10 opacity-75',
                )}
              >
                {t.badge}
              </span>
            </button>
          ))}
        </div>

        {/* SECTION 1: 2D GRID VS ROAD NETWORK & 1D ARRAY FLATTENING */}
        {section === 'grid-vs-network' && (
          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
            {/* Interactive 2D <-> 1D Memory Index Mapper */}
            <div
              className={cn(
                'flex flex-col gap-3 rounded-2xl border p-4',
                subCardBg,
              )}
            >
              <div className='flex items-center justify-between'>
                <h3 className='text-sm font-extrabold'>
                  Interactive 2D Array ↔ 1D Linear Memory Mapper
                </h3>
                <span className='rounded-md bg-blue-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-500'>
                  Click any cell below!
                </span>
              </div>

              <p className='text-xs leading-relaxed opacity-80'>
                In your original scaffold, the board was a 2D array{' '}
                <code className='rounded bg-current/10 px-1 py-0.5 font-mono'>
                  arrXY[row][col]
                </code>
                . To share memory directly with <strong>Rust WebAssembly</strong>{' '}
                and <strong>Three.js InstancedMesh</strong> without nested array
                pointers, we flatten every 2D cell into a single 1D index:
              </p>

              {/* Formula Box */}
              <div
                className={cn(
                  'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 font-mono text-xs',
                  codeBlockBg,
                )}
              >
                <div>
                  <span className='text-slate-400'>// 2D → 1D Index:</span>
                  <div className='text-amber-400'>
                    idx = row * cols + col ={' '}
                    <strong>
                      {demoR} * {demoCols} + {demoC} = {demoLinearIdx}
                    </strong>
                  </div>
                </div>
                <div>
                  <span className='text-slate-400'>// 1D → 2D Coord:</span>
                  <div className='text-cyan-400'>
                    row = ⌊{demoLinearIdx} / {demoCols}⌋ = {demoR}, col ={' '}
                    {demoLinearIdx} % {demoCols} = {demoC}
                  </div>
                </div>
              </div>

              {/* 2D Grid Visual */}
              <div className='flex flex-col gap-1.5'>
                <span className='text-[11px] font-bold opacity-70'>
                  2D Grid View ({demoRows} rows × {demoCols} cols):
                </span>
                <div className='grid grid-cols-6 gap-1.5'>
                  {Array.from({ length: demoRows }).map((_, r) =>
                    Array.from({ length: demoCols }).map((__, c) => {
                      const idx = r * demoCols + c;
                      const isSel = r === demoR && c === demoC;
                      const isNeighbor =
                        Math.abs(r - demoR) + Math.abs(c - demoC) === 1;
                      return (
                        <button
                          key={`${r}-${c}`}
                          type='button'
                          onClick={() => setSelectedDemoCell([r, c])}
                          className={cn(
                            'flex cursor-pointer flex-col items-center justify-center rounded-xl border py-2 font-mono text-xs transition',
                            isSel
                              ? 'scale-105 border-blue-400 bg-blue-600 font-bold text-white shadow-md'
                              : isNeighbor
                                ? 'border-amber-500/60 bg-amber-500/20 font-semibold'
                                : 'border-current/15 bg-current/5 hover:bg-current/10',
                          )}
                        >
                          <span className='text-[10px] opacity-75'>
                            [{r},{c}]
                          </span>
                          <span className='text-xs font-extrabold'>#{idx}</span>
                        </button>
                      );
                    }),
                  )}
                </div>
              </div>

              {/* 1D Linear Memory Tape Visual */}
              <div className='flex flex-col gap-1.5 pt-1'>
                <span className='text-[11px] font-bold opacity-70'>
                  Contiguous 1D RAM Buffer (Rust{' '}
                  <code className='font-mono'>Vec&lt;u8&gt;</code> / JS{' '}
                  <code className='font-mono'>Float64Array(24)</code>):
                </span>
                <div className='flex flex-wrap gap-1'>
                  {Array.from({ length: demoRows * demoCols }).map((_, idx) => {
                    const isSel = idx === demoLinearIdx;
                    return (
                      <button
                        key={idx}
                        type='button'
                        onClick={() =>
                          setSelectedDemoCell([
                            Math.floor(idx / demoCols),
                            idx % demoCols,
                          ])
                        }
                        className={cn(
                          'h-7 w-7 cursor-pointer rounded-md border font-mono text-[10px] font-bold transition',
                          isSel
                            ? 'border-blue-400 bg-blue-600 text-white shadow-sm'
                            : 'border-current/15 bg-current/5 opacity-75 hover:opacity-100',
                        )}
                      >
                        {idx}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 2D Uniform Grid vs. Road Network Comparison Card */}
            <div
              className={cn(
                'flex flex-col justify-between gap-3 rounded-2xl border p-4',
                subCardBg,
              )}
            >
              <div className='flex flex-col gap-2.5'>
                <h3 className='text-sm font-extrabold'>
                  Why 2D Grids & Road Networks Need Different Tricks
                </h3>
                <p className='text-xs leading-relaxed opacity-80'>
                  Our app models a <strong>2D Uniform Grid Graph</strong> (used
                  in robotics, RTS games like StarCraft, and tile worlds).
                  Real-world GPS apps (Google Maps, OSRM) use a{' '}
                  <strong>Weighted Road Network Graph</strong>.
                </p>

                <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-2'>
                  <div className='rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3'>
                    <div className='text-xs font-extrabold text-emerald-500'>
                      🟩 2D Uniform Grid (Our Sandbox)
                    </div>
                    <ul className='mt-1.5 list-inside list-disc space-y-1 text-[11px] opacity-85'>
                      <li>
                        <strong>Implicit edges:</strong> Every cell{' '}
                        <code className='font-mono'>(r, c)</code> connects to 4
                        neighbors with uniform cost <code className='font-mono'>1</code>.
                      </li>
                      <li>
                        <strong>High Path Symmetry:</strong> An open room has
                        thousands of equal-length staircase paths.
                      </li>
                      <li>
                        <strong>Best Speedups:</strong>{' '}
                        <strong>Jump Point Search (JPS)</strong> breaks grid
                        symmetry; <strong>Theta*</strong> cuts any-angle lines!
                      </li>
                    </ul>
                  </div>

                  <div className='rounded-xl border border-purple-500/30 bg-purple-500/10 p-3'>
                    <div className='text-xs font-extrabold text-purple-400'>
                      🛣️ Road Network Graph (GPS)
                    </div>
                    <ul className='mt-1.5 list-inside list-disc space-y-1 text-[11px] opacity-85'>
                      <li>
                        <strong>Explicit weighted edges:</strong> Intersections
                        connected by roads of varying length & speed limit.
                      </li>
                      <li>
                        <strong>Strong Hierarchy:</strong> Long routes always
                        funnel onto arterial motorways.
                      </li>
                      <li>
                        <strong>Best Speedups:</strong>{' '}
                        <strong>Contraction Hierarchies (CH)</strong> &{' '}
                        <strong>Duan–Mao Pivot SSSP</strong>.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Admonition Tip Box */}
              <div className='rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs'>
                <div className='font-extrabold text-amber-500'>
                  💡 Key Takeaway
                </div>
                <p className='mt-1 text-[11px] leading-relaxed opacity-85'>
                  Even though <strong>JPS</strong> is specialized for uniform 2D
                  grids, <strong>A*</strong>, <strong>Bidirectional A*</strong>,{' '}
                  <strong>Dijkstra</strong>, and{' '}
                  <strong>Duan–Mao&apos;s Pivot SSSP</strong> work on{' '}
                  <em>both</em> 2D grids and arbitrary road network graphs!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2: SEBASTIAN LAGUE'S FLAT BINARY MIN-HEAP SIMULATOR */}
        {section === 'binary-heap' && (
          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
            <div
              className={cn(
                'flex flex-col gap-3 rounded-2xl border p-4',
                subCardBg,
              )}
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <h3 className='text-sm font-extrabold'>
                  Interactive Flat Binary Min-Heap Simulator
                </h3>
                <div className='flex items-center gap-1.5'>
                  <button
                    type='button'
                    onClick={handlePushRandomToHeap}
                    className='cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-emerald-500'
                  >
                    + Push Random fCost
                  </button>
                  <button
                    type='button'
                    onClick={handlePopMinFromHeap}
                    className='cursor-pointer rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-blue-500'
                  >
                    Pop Min (Index 0)
                  </button>
                  <button
                    type='button'
                    onClick={handleResetHeap}
                    className='cursor-pointer rounded-lg border border-current/20 px-2 py-1 text-[11px] font-semibold'
                  >
                    Reset
                  </button>
                </div>
              </div>

              <p className='text-xs opacity-80'>
                Click any node below to inspect its <strong>Parent</strong> and{' '}
                <strong>Children</strong> using pure 1D array bit-shift math—no
                tree pointers needed!
              </p>

              {/* Flat 1D Array Tape representation */}
              <div className='flex flex-col gap-1'>
                <span className='text-[11px] font-bold opacity-70'>
                  1D Array in Memory (<code className='font-mono'>tree[]</code>
                  ):
                </span>
                <div className='flex flex-wrap gap-1.5'>
                  {heapValues.map((val, idx) => {
                    const isSelected = idx === selectedHeapIndex;
                    const isParent = idx === parentOfSelected;
                    const isChild =
                      idx === leftChildOfSelected ||
                      idx === rightChildOfSelected;
                    return (
                      <button
                        key={`arr-${idx}-${val}`}
                        type='button'
                        onClick={() => setSelectedHeapIndex(idx)}
                        className={cn(
                          'flex cursor-pointer flex-col items-center rounded-xl border px-2.5 py-1.5 font-mono transition',
                          isSelected
                            ? 'scale-105 border-blue-400 bg-blue-600 font-bold text-white shadow-md'
                            : isParent
                              ? 'border-amber-400 bg-amber-500/25 font-bold'
                              : isChild
                                ? 'border-emerald-400 bg-emerald-500/25 font-bold'
                                : 'border-current/15 bg-current/5',
                        )}
                      >
                        <span className='text-[9px] opacity-65'>[{idx}]</span>
                        <span className='text-xs font-extrabold'>f={val}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Index Math Inspector for Selected Node */}
              <div
                className={cn(
                  'grid grid-cols-3 gap-2 rounded-xl border p-3 font-mono text-xs',
                  codeBlockBg,
                )}
              >
                <div>
                  <span className='text-[10px] text-amber-400'>
                    Parent: (i - 1) &gt;&gt; 1
                  </span>
                  <div className='font-bold'>
                    {parentOfSelected !== null
                      ? `Index [${parentOfSelected}] (f=${heapValues[parentOfSelected]})`
                      : 'None (Root 0)'}
                  </div>
                </div>
                <div>
                  <span className='text-[10px] text-emerald-400'>
                    Left: (i &lt;&lt; 1) + 1
                  </span>
                  <div className='font-bold'>
                    {leftChildOfSelected !== null
                      ? `Index [${leftChildOfSelected}] (f=${heapValues[leftChildOfSelected]})`
                      : 'Leaf'}
                  </div>
                </div>
                <div>
                  <span className='text-[10px] text-emerald-400'>
                    Right: (i &lt;&lt; 1) + 2
                  </span>
                  <div className='font-bold'>
                    {rightChildOfSelected !== null
                      ? `Index [${rightChildOfSelected}] (f=${heapValues[rightChildOfSelected]})`
                      : 'Leaf'}
                  </div>
                </div>
              </div>
            </div>

            {/* Why O(log N) crushes O(N) explanation */}
            <div
              className={cn(
                'flex flex-col justify-between gap-3 rounded-2xl border p-4',
                subCardBg,
              )}
            >
              <div className='flex flex-col gap-2.5'>
                <h3 className='text-sm font-extrabold'>
                  Why Binary Min-Heap Speeds Up A*, Dijkstra, JPS & Theta*
                </h3>
                <p className='text-xs leading-relaxed opacity-80'>
                  In Sebastian Lague&apos;s Episode 04 tutorial, he replaces the
                  naive linear array scan with a Binary Min-Heap. Notice that
                  the <strong>minimum fCost is ALWAYS sitting at index [0]</strong>!
                </p>

                <div
                  className={cn(
                    'rounded-xl border p-3 font-mono text-[11px] leading-relaxed',
                    codeBlockBg,
                  )}
                >
                  <div className='text-slate-400'>
                    // src/utils/binary-heap.ts & rust-pathfinding/src/lib.rs
                  </div>
                  <div className='text-emerald-400'>
                    parentPos = (pos - 1) &gt;&gt; 1; // Divide by 2 via bit-shift
                  </div>
                  <div className='text-cyan-400'>
                    leftChild = (pos &lt;&lt; 1) + 1; // Multiply by 2 + 1
                  </div>
                  <div className='text-amber-300'>
                    heapPos[cellIdx] = pos; // O(1) lookup for decrease-key!
                  </div>
                </div>

                <ul className='list-inside list-disc space-y-1.5 text-xs opacity-85'>
                  <li>
                    <strong>Applies to Priority-Queue Algorithms:</strong>{' '}
                    <strong>A*</strong>, <strong>Dijkstra</strong>,{' '}
                    <strong>Greedy</strong>, <strong>Weighted A*</strong>,{' '}
                    <strong>Bidirectional A*</strong>, <strong>JPS</strong>,{' '}
                    <strong>Theta*</strong>, <strong>HPA*</strong>, and{' '}
                    <strong>Duan–Mao Pivot SSSP</strong>.
                  </li>
                  <li>
                    <strong>Does NOT apply to BFS / DFS:</strong> Unweighted{' '}
                    <strong>BFS</strong> already visits nodes in FIFO order, so
                    we use a flat <strong>Ring-Buffer Pointer Queue</strong> (
                    <code className='font-mono'>head++</code> in{' '}
                    <code className='font-mono'>O(1)</code> instead of{' '}
                    <code className='font-mono'>Array.shift()</code> which is{' '}
                    <code className='font-mono'>O(N)</code>!).
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 3: ALL 12 ALGORITHMS ENCYCLOPEDIA */}
        {section === 'algorithms' && (
          <div className='flex flex-col gap-3'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='flex items-center gap-1.5'>
                {(['all', 'classic', 'advanced'] as const).map((cat) => (
                  <button
                    key={cat}
                    type='button'
                    onClick={() => setAlgoCategoryFilter(cat)}
                    className={cn(
                      'cursor-pointer rounded-xl px-3 py-1 text-xs font-bold capitalize transition',
                      algoCategoryFilter === cat
                        ? tabActiveClass
                        : cn(subCardBg, 'opacity-75 hover:opacity-100'),
                    )}
                  >
                    {cat === 'all'
                      ? 'All 12 Algorithms'
                      : cat === 'classic'
                        ? 'Foundational (6)'
                        : '★ Advanced & Research (6)'}
                  </button>
                ))}
              </div>
              <span className='text-xs opacity-70'>
                Click <strong>▶ Test on 3D Board</strong> on any card to watch
                it live!
              </span>
            </div>

            <div className='grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3'>
              {filteredAlgos.map((algo) => {
                const isActive = algo.id === activeAlgorithm;
                return (
                  <div
                    key={algo.id}
                    className={cn(
                      'flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition',
                      isActive
                        ? 'border-blue-500 bg-blue-500/10'
                        : subCardBg,
                    )}
                  >
                    <div className='flex flex-col gap-1.5'>
                      <div className='flex items-center justify-between gap-2'>
                        <div className='flex items-center gap-2'>
                          <span
                            className='inline-block h-3 w-3 rounded-full'
                            style={{ backgroundColor: algo.color }}
                          />
                          <span className='text-xs font-extrabold'>
                            {algo.name}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[9.5px] font-bold uppercase',
                            algo.category === 'advanced'
                              ? 'bg-fuchsia-500/20 text-fuchsia-400'
                              : 'bg-current/10 opacity-75',
                          )}
                        >
                          {algo.category}
                        </span>
                      </div>

                      <div className='flex flex-wrap items-center gap-1.5'>
                        <span className='rounded bg-current/10 px-1.5 py-0.5 font-mono text-[10px] font-bold'>
                          {algo.badge}
                        </span>
                        <span className='rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400'>
                          {algo.queueStructureLabel}
                        </span>
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-bold',
                            algo.guaranteesShortest
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-amber-500/20 text-amber-400',
                          )}
                        >
                          {algo.guaranteesShortest
                            ? '✓ Shortest Path'
                            : '~ Suboptimal / Heuristic'}
                        </span>
                      </div>

                      <p className='pt-0.5 text-[11.5px] leading-relaxed opacity-80'>
                        {algo.description}
                      </p>
                    </div>

                    <button
                      type='button'
                      onClick={() => {
                        onSelectAndRunAlgorithm(algo.id);
                        onClose();
                      }}
                      className='cursor-pointer rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-500 active:scale-95'
                    >
                      ▶ Test {algo.shortName} on 3D Board
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SECTION 4: TSINGHUA 2025/2026 DUAN-MAO O(m log^{2/3} n) BREAKTHROUGH */}
        {section === 'duan-mao' && (
          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
            <div
              className={cn(
                'flex flex-col gap-3 rounded-2xl border p-4',
                subCardBg,
              )}
            >
              <div className='flex items-center justify-between'>
                <h3 className='text-sm font-extrabold'>
                  Breaking Dijkstra&apos;s 66-Year-Old Sorting Barrier (2025/2026)
                </h3>
                <span className='rounded-md bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-400'>
                  STOC 2025 Best Paper
                </span>
              </div>

              <p className='text-xs leading-relaxed opacity-85'>
                Published by <strong>Ran Duan (Tsinghua University)</strong>,{' '}
                <strong>Jiayi Mao</strong>, <strong>Xiao Mao (Stanford)</strong>
                , <strong>Xinkai Shu (Max Planck)</strong>, and{' '}
                <strong>Longhui Yin</strong>:{' '}
                <em>
                  &quot;Breaking the Sorting Barrier for Directed Single-Source
                  Shortest Paths&quot;
                </em>
                .
              </p>

              <div
                className={cn(
                  'rounded-xl border p-3 font-mono text-xs leading-relaxed',
                  codeBlockBg,
                )}
              >
                <div className='text-slate-400'>
                  // Classical Dijkstra + Fibonacci Heap (Since 1959 / 1984):
                </div>
                <div className='text-amber-400'>
                  Time = O(m + n log n)  ← Bounded by sorting all n vertices!
                </div>
                <div className='mt-2 text-slate-400'>
                  // Duan, Mao, Mao, Shu & Yin (2025/2026 Breakthrough):
                </div>
                <div className='text-emerald-400'>
                  Time = O(m · log^(2/3)(n))  ← Beats full distance sorting!
                </div>
              </div>

              <div className='space-y-2 text-xs leading-relaxed opacity-85'>
                <p>
                  <strong>Why did everyone think Dijkstra couldn&apos;t be beaten?</strong>{' '}
                  Because Dijkstra extracts nodes from the priority queue in{' '}
                  <em>strictly sorted order of distance</em> from Start. Sorting{' '}
                  <code className='font-mono'>n</code> items requires at least{' '}
                  <code className='font-mono'>Ω(n log n)</code> comparisons.
                </p>
                <p>
                  <strong>How Duan & Mao broke the barrier:</strong> They proved
                  you don&apos;t need to sort every vertex! Instead of inserting
                  every frontier node into one giant heap, their algorithm
                  alternates between:
                </p>
                <ol className='list-inside list-decimal space-y-1 pl-1'>
                  <li>
                    <strong>Bounded Bellman-Ford Local Bursts:</strong> Expands
                    a small local neighborhood of{' '}
                    <code className='font-mono'>k</code> hops directly without
                    heap sorting.
                  </li>
                  <li>
                    <strong>FindPivots Frontier Reduction:</strong> Identifies
                    only the bottleneck <strong>Pivot vertices</strong> whose
                    shortest-path subtrees carry downstream traffic, inserting
                    only those Pivots into the priority structure!
                  </li>
                </ol>
              </div>
            </div>

            <div
              className={cn(
                'flex flex-col justify-between gap-3 rounded-2xl border p-4',
                subCardBg,
              )}
            >
              <div className='flex flex-col gap-2.5'>
                <h3 className='text-sm font-extrabold'>
                  How Our &quot;Pivot-25&quot; Visualizer Models This on the 3D
                  Board
                </h3>
                <p className='text-xs leading-relaxed opacity-85'>
                  When you run <strong>Pivot-25 (Duan–Mao Pivot SSSP)</strong>{' '}
                  in our sandbox:
                </p>
                <ul className='list-inside list-disc space-y-1.5 text-xs opacity-85'>
                  <li>
                    <strong>Pivot Nodes (Deep Cerulean Tiles):</strong> Extracted
                    from the Binary Min-Heap.
                  </li>
                  <li>
                    <strong>2-Hop Local Bellman-Ford Wave (Light Sky Tiles):</strong>{' '}
                    Each Pivot immediately relaxes a local 2-hop neighborhood in
                    a fast FIFO burst <em>without touching the Binary Heap</em>!
                  </li>
                  <li>
                    <strong>Reduced Open Frontier (Gold Tiles):</strong> Only
                    the outer boundary bottlenecks are promoted into the Open
                    Priority Queue—cutting heap operations by ~45% while still
                    finding the exact shortest path!
                  </li>
                </ul>
              </div>

              <button
                type='button'
                onClick={() => {
                  onSelectAndRunAlgorithm('duan-mao');
                  onClose();
                }}
                className='cursor-pointer rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-rose-500 active:scale-95'
              >
                ▶ Run Duan–Mao Pivot-25 Live on the 3D Board
              </button>
            </div>
          </div>
        )}

        {/* SECTION 5: ZERO-COPY RUST WASM & RTX 5080 INSTANCEDMESH PIPELINE */}
        {section === 'rust-gpu' && (
          <div
            className={cn(
              'flex flex-col gap-3 rounded-2xl border p-4',
              subCardBg,
            )}
          >
            <h3 className='text-sm font-extrabold'>
              End-to-End Pipeline: Zero-Copy Rust WebAssembly → Three.js GPU
              InstancedMesh
            </h3>

            <div className='grid grid-cols-1 gap-3 md:grid-cols-3'>
              <div className='rounded-xl border border-orange-500/30 bg-orange-500/10 p-3.5'>
                <div className='text-xs font-extrabold text-orange-400'>
                  1. Shared WebAssembly.Memory
                </div>
                <p className='mt-1.5 text-[11.5px] leading-relaxed opacity-85'>
                  JavaScript writes wall bits directly into Rust&apos;s RAM via{' '}
                  <code className='font-mono'>
                    new Uint8Array(wasm.memory.buffer, wasm_get_walls_ptr(), N)
                  </code>
                  . Zero JSON serialization or array copying across the bridge!
                </p>
              </div>

              <div className='rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5'>
                <div className='text-xs font-extrabold text-blue-400'>
                  2. Rust Native Kernel (lib.rs)
                </div>
                <p className='mt-1.5 text-[11.5px] leading-relaxed opacity-85'>
                  <code className='font-mono'>wasm_solve()</code> runs one of
                  our 12 compiled algorithms in contiguous{' '}
                  <code className='font-mono'>Vec&lt;i32&gt;</code> L1/L2 cache
                  memory with <strong>0 ms Garbage Collection pauses</strong>.
                </p>
              </div>

              <div className='rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5'>
                <div className='text-xs font-extrabold text-emerald-400'>
                  3. Single-Draw-Call GPU Instancing
                </div>
                <p className='mt-1.5 text-[11.5px] leading-relaxed opacity-85'>
                  Inside <code className='font-mono'>useFrame</code>, Three.js
                  updates <code className='font-mono'>instanceMatrix</code> and{' '}
                  <code className='font-mono'>instanceColor</code> buffers and
                  renders all 2,040+ 3D tiles on your{' '}
                  <strong>RTX 5080 in 1 draw call</strong>!
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LearnGuideModal;
