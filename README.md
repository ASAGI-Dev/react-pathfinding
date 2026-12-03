<div align="center">
  <img src="./public/og-preview.jpg" alt="Motorways 3D — Interactive 3D WebGL & Rust WebAssembly Pathfinding Lab" width="100%" />

  <h1>Motorways 3D — Interactive Pathfinding &amp; Rust Wasm Lab</h1>

  <p>
    <strong>An interactive 3D WebGL pathfinding sandbox &amp; benchmarking laboratory powered by GPU Instancing, Zero-Copy Rust WebAssembly, Apache ECharts, and 12 foundational &amp; research graph-search algorithms.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Three.js-R3F%20InstancedMesh-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
    <img src="https://img.shields.io/badge/Rust-WebAssembly-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust WebAssembly" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Apache_ECharts-6-AA344D?style=flat-square&logo=apacheecharts&logoColor=white" alt="Apache ECharts" />
    <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
  </p>
</div>

---

## About This Project

What began as a personal side-project to understand how classic 2D grid pathfinding algorithms work on the web evolved into a full-fledged **3D interactive algorithm playground and performance benchmark lab**.

Instead of rendering thousands of heavy DOM nodes that lag on larger grids, **Motorways 3D** offloads grid rendering to the **GPU in a single WebGL draw call** (`THREE.InstancedMesh` with spring physics inside `useFrame`) and pits **three compute engines** head-to-head in real time:

1. **🦀 Zero-Copy Rust WebAssembly (`wasm32-unknown-unknown`)** — Runs directly in shared `WebAssembly.Memory` linear buffers with zero JS $\leftrightarrow$ Wasm serialization overhead.
2. **⚡ JS Flat Binary Min-Heap (`O(log N)`)** — TypedArray priority queue inspired by Sebastian Lague's Heap Optimization.
3. **JS Linear Array (`O(N)`)** — Classic baseline array scan to visualize the exact microsecond (`μs`) impact of data structures at scale.

---

## Key Features

### Interactive 3D Sandbox & Controls
* **GPU-Instanced 3D Grid (Up to 2,040 Nodes):** Choose from `16×10`, `22×14`, `32×20`, `44×26`, or `60×34 (2K GPU)` boards rendered in 1 WebGL draw call with smooth spring-bounce tile transitions.
* **Gap-Free Freehand Drawing:** Left-click & drag across the board to draw/toggle walls (interpolated with Bresenham's line algorithm so fast strokes never skip cells); right-click & drag to erase.
* **Draggable Start & Target Pins:** Drag the blue **Start** beacon or green **Target** donut ring anywhere on the board.
* **Sequential Checkpoints (`Start → CP 1 → CP 2 → ... → Target`):** Switch to the **`⚑ CP`** tool, hold **`Shift + Click`**, or press **`+CP`** to place ordered waypoints. Each checkpoint triggers its own pickup jump & chime and logs a milestone pin on the ECharts convergence curve.
* **Wall Builder Presets:** Instant 1-click obstacle courses — **`Maze`** (Recursive Division), **`Scatter`** (random terrain), and **`Spiral`** (ideal for exposing Greedy Best-First traps vs. A\*).
* **3D Node Value Overlays:** Inspect live algorithm math right on top of each 3D tile:
  * **`Cost (f/g/h)`** — Shows step cost `g`, heuristic `h`, and total score `f` (plus Mini Motorways highway route shields along the final path).
  * **`Order #`** — Displays the exact exploration sequence number on every visited tile.
  * **`Path Steps`** — Shows only the numbered highway shields along the final route.
  * **`Off`** — Pure minimalist color blocks.
* **Playback & Speed Controls:** Full **`▶ Start` / `⏸ Stop` / `▶ Resume` / `↻ Restart`** lifecycle, **`⏭ Step`** single-step debugging, and 4 playback speeds (**`Slow`**, **`Normal`**, **`Fast`**, **`Instant`**).
* **3D Camera Controls:** Switch between **`View: 3D Tilt`** and **`View: Top-Down`**, zoom with scroll wheel, and toggle **`3D Orbit: On`** for free mouse rotation and right-click panning.

### 6 Visual Themes, 3D Cars & Procedural Web Audio
* **6 Switchable Themes:**
  * **`☀️ Day`**, **`🌙 Night`**, and **`🟦 Indigo`** — Clean Mini Motorways-inspired palettes.
  * **`🌃 Night City`** — Transforms wall blocks into 4 procedural 3D skyscraper archetypes with glowing window grids, aviation beacons, helipads, roadside street lamps, and a starry sky dome.
  * **`🌲 Nature` & `🍂 Autumn`** — Uses 3D `.glb` models from **Kenney's Nature Kit** (pine/oak/fall trees, boulders, logs, base camp tents for Start/Target, campfires for Checkpoints, and trail flowers/mushrooms/signs).
* **3D Mini Motorways Cars & 12-Algorithm Car Race:** Miniature 3D cars with glowing headlights and taillights drive continuously along completed routes—and when **`🏎️ 3D Race`** is enabled, all 12 algorithms spawn color-coded race cars simultaneously so you can watch optimal vs. detour routes race live.
* **Target Reached Celebration & Procedural Web Audio SFX:** Reached targets trigger a "coin-collected" jumping & hyper-spinning donut ring with bursting diamond sparkles, dual expanding shockwaves, and synthesized Web Audio pentatonic chimes (with optional hooks in `src/utils/sound-engine.ts` for custom `.mp3`/`.wav` files).

### Apache ECharts Analytics & Built-In Learning Guide
* **Run All 12 Benchmarks at Once (`📊 Benchmark All`):** Compares every algorithm simultaneously across your active board and walls in microseconds (`μs`).
* **Responsive Multi-Layout Benchmark Panel:**
  * **Desktop (`>= 1180px`):** Docks as a **70:30 split-screen right sidebar** (toggleable to **`⧉ Float`** popup anytime).
  * **Wide Showcase Mode (`📺 Full Report`):** Expands into a centered **Bento Dashboard Modal** displaying all 3 ECharts visualizations + the full 12-algorithm table at once—built for wide analysis and social screenshots.
  * **Interactive `dataZoom` & Exports:** Zoom into dense convergence curves via scroll wheel or range slider, and export charts as **`📷 2x PNG`** or **`📥 CSV`**.
* **120×120 (14,400 Nodes) Engine Stress Test:** 1-click headless stress test comparing **`JS Linear Array O(N)`** vs. **`JS Binary Min-Heap O(log N)`** vs. **`🦀 Rust Wasm`**.
* **Interactive `📖 How It Works` Handbook:** Built-in modal with clickable mini-widgets explaining **2D $\leftrightarrow$ 1D Grid Flattening**, **Binary Min-Heap Bit-Shift Math (`(i - 1) >> 1`)**, **All 12 Algorithms**, **Tsinghua's 2025/2026 SSSP Breakthrough**, and the **Zero-Copy Rust Wasm $\to$ GPU Pipeline**.

---

## Implemented Algorithms & Academic References

All **12 algorithms** are implemented in both TypeScript (`src/utils/pathfinding.ts`) and Rust WebAssembly (`rust-pathfinding/src/lib.rs`) and can be benchmarked simultaneously.

### Foundational Algorithms (6)

| Algorithm | Badge / Formula | Priority Queue Structure | Shortest Path? | Primary Reference |
| :--- | :--- | :--- | :---: | :--- |
| **A\* Search** (`A*`) | $f(n) = g(n) + h(n)$ | Binary Min-Heap $O(\log N)$ | Yes | Hart, Nilsson & Raphael (1968), [*A Formal Basis for the Heuristic Determination of Minimum Cost Paths*](https://doi.org/10.1109/TSSC.1968.300136) (IEEE TSSC) |
| **Dijkstra's Algorithm** (`Dijkstra`) | Cost $g(n)$ | Binary Min-Heap $O(\log N)$ | Yes | Edsger W. Dijkstra (1959), [*A Note on Two Problems in Connexion with Graphs*](https://doi.org/10.1007/BF01386390) (Numerische Mathematik) |
| **Breadth-First Search** (`BFS`) | Unweighted Wavefront | Flat FIFO Ring Queue $O(1)$ | Yes | Edward F. Moore (1959), *The Shortest Path Through a Maze* |
| **Greedy Best-First** (`Greedy`) | Heuristic $h(n)$ | Binary Min-Heap $O(\log N)$ | No | Best-First Heuristic Search; see Pearl (1984), *Heuristics: Intelligent Search Strategies* |
| **Bidirectional BFS** (`Bi-BFS`) | Dual Wavefront | Dual FIFO Queues $O(1)$ | Yes | Ira Pohl (1971), *Bi-directional Search*, Machine Intelligence 6 |
| **Depth-First Search** (`DFS`) | Deep Corridor | LIFO Stack $O(1)$ | No | Robert Tarjan (1972), *Depth-First Search and Linear Graph Algorithms* (SIAM J. Comput.) |

### Advanced & Research Algorithms (6)

| Algorithm | Badge / Strategy | Priority Queue Structure | Shortest Path? | Primary Reference |
| :--- | :--- | :--- | :---: | :--- |
| **Jump Point Search** (`JPS`) | Symmetry-Breaking Leap | Jump-Point Min-Heap $O(\log K)$ | Yes | Harabor & Grastien (2011), [*Online Graph Pruning for Pathfinding on Grid Maps*](https://ojs.aaai.org/index.php/AAAI/article/view/7994) (AAAI-11) |
| **Theta\*** (`Theta*`) | Any-Angle Line-of-Sight | Any-Angle Min-Heap $O(\log N)$ | Yes (Any-Angle) | Daniel, Nash, Koenig & Felner (2010), [*Theta\*: Any-Angle Path Planning on Grids*](https://doi.org/10.1613/jair.2994) (JAIR) |
| **Bidirectional A\*** (`Bi-A*`) | Dual Heuristic Cones | Dual Binary Min-Heaps $O(\log N)$ | Yes | Ira Pohl (1971), *Bi-directional Search*; De Champeaux (1977) |
| **Weighted A\*** (`W-A*`) | $f(n) = g(n) + 2.2 \cdot h(n)$ | Weighted Min-Heap $O(\log N)$ | Bounded ($\le W \cdot \text{Opt}$) | Ira Pohl (1970), [*Heuristic Search Viewed as Path Finding in a Graph*](https://doi.org/10.1016/0004-3702(70)90007-X) (Artificial Intelligence) |
| **Hierarchical A\*** (`HPA*`) | 6×6 Sector Portals | Sector-Portal Min-Heap | Near-Optimal | Botea, Müller & Schaeffer (2004), *Near Optimal Hierarchical Path-Finding* (J. Game Dev.) |
| **Duan–Mao Pivot SSSP** (`Pivot-25`) | $O(m \log^{2/3} n)$ Pivot Wave | Bounded Bellman-Ford + Pivot Heap | Yes | Ran Duan, Jiayi Mao, Xiao Mao, Xinkai Shu & Longhui Yin (2025/2026), [*Breaking the Sorting Barrier for Directed Single-Source Shortest Paths*](https://arxiv.org/html/2504.17033v2) (STOC 2025 Best Paper) |

> **Note on `Pivot-25`:** Our 3D visualization models the core mechanism of Duan & Mao's sorting-barrier breakthrough by alternating bounded 2-hop local Bellman-Ford relaxation waves (without heap sorting) with Pivot frontier promotion, illustrating how reducing heap insertions lowers priority-queue overhead on grid graphs.

---

## Architecture Overview

```text
react-pathfinding/
├── public/
│   ├── favicon.svg                  # Custom Mini Motorways-style SVG favicon
│   ├── og-preview.jpg               # 1200x630 OpenGraph social preview banner
│   └── wasm/
│       └── rust_pathfinding.wasm    # Pre-compiled 47 KB zero-copy Rust WebAssembly binary
├── rust-pathfinding/                # Rust crate (wasm32-unknown-unknown, zero external deps)
│   ├── Cargo.toml
│   └── src/lib.rs                   # All 12 algorithms + BinaryMinHeap in linear memory
├── src/
│   ├── assets/kenny-nature-models/  # Kenney Nature Kit GLTF (.glb) 3D props
│   ├── components/WebGL/
│   │   ├── Board3F.tsx              # Main stage, floating HUD, playback & lazy-loaded panels
│   │   ├── Grid3F.tsx               # 1-draw-call GPU InstancedMesh, spring physics & raycast
│   │   ├── CityAndCars3F.tsx        # Night City skyscrapers, street lamps, checkpoints & 3D cars
│   │   ├── KenneyNature3F.tsx       # Lazy-loaded Kenney 3D forest/autumn scene props
│   │   ├── BenchmarkDrawer.tsx      # Lazy-loaded Apache ECharts (70:30 sidebar / float / Full Report)
│   │   └── LearnGuideModal.tsx      # Lazy-loaded interactive Architecture & Algorithm Handbook
│   └── utils/
│       ├── pathfinding.ts           # 12 algorithms, multi-leg checkpoints & stress benchmark
│       ├── binary-heap.ts           # Flat TypedArray Binary Min-Heap O(log N)
│       ├── wasm-bridge.ts           # Zero-Copy Shared WebAssembly.Memory bridge
│       ├── sound-engine.ts          # Procedural Web Audio synthesizer + custom SFX hooks
│       └── themes.ts                # 6 color & lighting theme palettes
├── vercel.json                      # Wasm MIME/cache headers, asset caching & SPA rewrite
└── vite.config.ts                   # React Compiler, Tailwind v4 & vendor manualChunks
```

### Performance & Bundle Optimization
* **Code-Splitting (`React.lazy` + `<Suspense>`):** `BenchmarkDrawer` (along with the `1.1 MB` Apache ECharts bundle), `LearnGuideModal`, and `KenneyNature3F` are loaded on-demand only when opened—cutting the initial gzipped download size by **~50%**.
* **Vendor Chunk Splitting (`vite.config.ts`):** `react-vendor`, `three-vendor`, and `echarts-vendor` are cached independently across deployments.

---

## Getting Started

### Prerequisites
* **Node.js** `>= 20` and **Yarn** (or `npm`)
* *(Optional — only needed if editing Rust source code)* **Rust toolchain** with the `wasm32-unknown-unknown` target

### Local Development
```bash
# 1. Install dependencies
yarn install

# 2. Start Vite dev server (http://localhost:3000)
yarn dev
```

### Production Build & Preview
```bash
yarn build
yarn preview
```

### Rebuilding the Rust WebAssembly Engine *(Optional)*
A pre-compiled `public/wasm/rust_pathfinding.wasm` binary is already tracked in this repository so you can run or deploy the app without installing Rust. If you modify `rust-pathfinding/src/lib.rs`, rebuild the `.wasm` binary with:
```bash
rustup target add wasm32-unknown-unknown
yarn build:wasm
```

### Deploying to Vercel
This repo is pre-configured for **zero-config Vercel deployment** via `vercel.json`:
1. Import the repository at [vercel.com/new](https://vercel.com/new).
2. Vercel auto-detects **Vite + Yarn** (`yarn build`, output directory `dist`).
3. Click **Deploy** — the pre-compiled `.wasm` engine and lazy-loaded chunks work out of the box.

---

## Credits & Inspirations
* **3D Nature Assets:** [Kenney's Nature Kit](https://kenney.nl/assets/nature-kit) (CC0 Public Domain)
* **Heap Optimization Inspiration:** [Sebastian Lague — A\* Pathfinding (E04: Heap Optimization)](https://www.youtube.com/watch?v=3Dw5d7PlcTM)
* **Visual Aesthetic Inspiration:** *Mini Motorways* by Dinosaur Polo Club

---

## License

This project is open source and built for learning, experimentation, and fun. Feel free to fork, explore the code, and experiment with your own algorithms or themes!
