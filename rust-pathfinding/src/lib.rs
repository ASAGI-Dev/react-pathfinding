//! Zero-Copy WebAssembly Pathfinding Engine in Rust
//!
//! Built with Sebastian Lague's Flat Binary Min-Heap (`O(log N)` priority queue)
//! and direct Linear Memory buffers shared with JavaScript / Three.js.
//!
//! Applicable Priority-Queue Algorithms using `BinaryMinHeap`:
//! - `0`: A* Search (`f(n) = g(n) + h(n) + cross_product_tie_breaker`)
//! - `1`: Dijkstra's Algorithm (`f(n) = g(n)`)
//! - `3`: Greedy Best-First Search (`f(n) = h(n)`)
//!
//! Unweighted Wavefront / Stack Algorithms:
//! - `2`: Breadth-First Search (Flat Ring-Buffer FIFO Queue `O(1)`)
//! - `4`: Bidirectional BFS (Dual FIFO Frontiers `O(1)`)
//! - `5`: Depth-First Search (Flat LIFO Stack `O(1)`)

use std::cell::RefCell;

pub const MAX_CELLS: usize = 65_536; // Up to 256x256 grid in shared linear memory

/// Sebastian Lague's Flat 1D Binary Min-Heap with O(1) index lookup (`heap_pos`)
/// so `push_or_decrease_key` and `pop_min` both run in `O(log N)` time with zero heap allocations.
pub struct BinaryMinHeap {
    /// Stores grid cell indices ordered as a binary min-heap tree
    tree: Vec<usize>,
    /// Stores the f-cost priority for each cell index
    priorities: Vec<f64>,
    /// Secondary tie-breaker (discovery order)
    tie_order: Vec<u32>,
    /// Maps `cell_idx -> position in tree` (or `usize::MAX` if not currently in heap)
    heap_pos: Vec<usize>,
    len: usize,
}

impl BinaryMinHeap {
    pub fn with_capacity(max_cells: usize) -> Self {
        Self {
            tree: vec![0; max_cells],
            priorities: vec![f64::INFINITY; max_cells],
            tie_order: vec![0; max_cells],
            heap_pos: vec![usize::MAX; max_cells],
            len: 0,
        }
    }

    pub fn clear(&mut self, active_cells: usize) {
        self.len = 0;
        for i in 0..active_cells {
            self.priorities[i] = f64::INFINITY;
            self.tie_order[i] = 0;
            self.heap_pos[i] = usize::MAX;
        }
    }

    #[inline]
    pub fn is_empty(&self) -> bool {
        self.len == 0
    }

    /// Compares two cell indices by `(f_score, tie_order)`
    #[inline]
    fn is_higher_priority(&self, cell_a: usize, cell_b: usize) -> bool {
        let fa = self.priorities[cell_a];
        let fb = self.priorities[cell_b];
        if (fa - fb).abs() > 1e-9 {
            fa < fb
        } else {
            self.tie_order[cell_a] < self.tie_order[cell_b]
        }
    }

    #[inline]
    fn swap_nodes(&mut self, pos_a: usize, pos_b: usize) {
        let cell_a = self.tree[pos_a];
        let cell_b = self.tree[pos_b];
        self.tree[pos_a] = cell_b;
        self.tree[pos_b] = cell_a;
        self.heap_pos[cell_a] = pos_b;
        self.heap_pos[cell_b] = pos_a;
    }

    /// SortUp / BubbleUp: restores min-heap property from `pos` up toward root `0` in `O(log N)`
    fn bubble_up(&mut self, mut pos: usize) {
        while pos > 0 {
            let parent_pos = (pos - 1) >> 1;
            if self.is_higher_priority(self.tree[pos], self.tree[parent_pos]) {
                self.swap_nodes(pos, parent_pos);
                pos = parent_pos;
            } else {
                break;
            }
        }
    }

    /// SortDown / SiftDown: restores min-heap property from `pos` down toward leaves in `O(log N)`
    fn sift_down(&mut self, mut pos: usize) {
        loop {
            let left = (pos << 1) + 1;
            let right = left + 1;
            let mut smallest = pos;

            if left < self.len && self.is_higher_priority(self.tree[left], self.tree[smallest]) {
                smallest = left;
            }
            if right < self.len && self.is_higher_priority(self.tree[right], self.tree[smallest]) {
                smallest = right;
            }

            if smallest != pos {
                self.swap_nodes(pos, smallest);
                pos = smallest;
            } else {
                break;
            }
        }
    }

    /// Inserts a cell or decreases its priority in `O(log N)` time
    pub fn push_or_update(&mut self, cell_idx: usize, f_cost: f64, order: u32) {
        self.priorities[cell_idx] = f_cost;
        let existing_pos = self.heap_pos[cell_idx];
        if existing_pos != usize::MAX {
            self.bubble_up(existing_pos);
        } else {
            self.tie_order[cell_idx] = order;
            let pos = self.len;
            self.tree[pos] = cell_idx;
            self.heap_pos[cell_idx] = pos;
            self.len += 1;
            self.bubble_up(pos);
        }
    }

    /// Extracts the cell with the minimum `f_cost` in `O(log N)` time
    pub fn pop_min(&mut self) -> Option<usize> {
        if self.len == 0 {
            return None;
        }
        let min_cell = self.tree[0];
        self.heap_pos[min_cell] = usize::MAX;
        self.len -= 1;

        if self.len > 0 {
            let last_cell = self.tree[self.len];
            self.tree[0] = last_cell;
            self.heap_pos[last_cell] = 0;
            self.sift_down(0);
        }
        Some(min_cell)
    }
}

pub struct PathEngine {
    pub walls: Vec<u8>,
    pub g_score: Vec<i32>,
    pub h_score: Vec<i32>,
    pub parent: Vec<i32>,
    pub parent_b: Vec<i32>,
    pub closed: Vec<u8>,
    pub visited_b: Vec<u8>,
    pub opened_mark: Vec<u8>,
    pub explored_order: Vec<i32>,
    pub path_indices: Vec<i32>,
    pub heap: BinaryMinHeap,
    pub queue_a: Vec<usize>,
    pub queue_b: Vec<usize>,
    pub explored_count: usize,
    pub opened_count: usize,
    pub path_len: usize,
    pub found_path: bool,
}

impl PathEngine {
    pub fn new() -> Self {
        Self {
            walls: vec![0; MAX_CELLS],
            g_score: vec![i32::MAX; MAX_CELLS],
            h_score: vec![0; MAX_CELLS],
            parent: vec![-1; MAX_CELLS],
            parent_b: vec![-1; MAX_CELLS],
            closed: vec![0; MAX_CELLS],
            visited_b: vec![0; MAX_CELLS],
            opened_mark: vec![0; MAX_CELLS],
            explored_order: vec![0; MAX_CELLS],
            path_indices: vec![0; MAX_CELLS],
            heap: BinaryMinHeap::with_capacity(MAX_CELLS),
            queue_a: Vec::with_capacity(MAX_CELLS),
            queue_b: Vec::with_capacity(MAX_CELLS),
            explored_count: 0,
            opened_count: 0,
            path_len: 0,
            found_path: false,
        }
    }

    #[inline]
    fn manhattan(r1: usize, c1: usize, r2: usize, c2: usize) -> i32 {
        (r1.abs_diff(r2) + c1.abs_diff(c2)) as i32
    }

    #[inline]
    fn cross_product_tie(
        r: usize,
        c: usize,
        start_r: usize,
        start_c: usize,
        end_r: usize,
        end_c: usize,
    ) -> f64 {
        let dx1 = r as i32 - end_r as i32;
        let dy1 = c as i32 - end_c as i32;
        let dx2 = start_r as i32 - end_r as i32;
        let dy2 = start_c as i32 - end_c as i32;
        ((dx1 * dy2 - dx2 * dy1).abs() as f64) * 0.0005
    }

    pub fn solve(
        &mut self,
        rows: usize,
        cols: usize,
        start_r: usize,
        start_c: usize,
        end_r: usize,
        end_c: usize,
        algo_code: u32,
    ) -> bool {
        let total = (rows * cols).min(MAX_CELLS);
        let start_idx = start_r * cols + start_c;
        let end_idx = end_r * cols + end_c;

        for i in 0..total {
            self.g_score[i] = i32::MAX;
            self.h_score[i] = 0;
            self.parent[i] = -1;
            self.parent_b[i] = -1;
            self.closed[i] = 0;
            self.visited_b[i] = 0;
            self.opened_mark[i] = 0;
        }
        self.explored_count = 0;
        self.opened_count = 0;
        self.path_len = 0;
        self.found_path = false;

        match algo_code {
            // 0 = A*, 1 = Dijkstra, 3 = Greedy Best-First (Binary Min-Heap!)
            0 | 1 | 3 => self.solve_priority_heap(
                rows, cols, total, start_r, start_c, end_r, end_c, start_idx, end_idx, algo_code,
            ),
            // 2 = BFS (Ring / Index FIFO Queue)
            2 => self.solve_bfs(rows, cols, start_idx, end_idx, end_r, end_c),
            // 4 = Bidirectional BFS
            4 => self.solve_bidirectional_bfs(
                rows, cols, start_r, start_c, end_r, end_c, start_idx, end_idx,
            ),
            // 5 = DFS (LIFO Stack)
            _ => self.solve_dfs(rows, cols, start_idx, end_idx, end_r, end_c),
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn solve_priority_heap(
        &mut self,
        rows: usize,
        cols: usize,
        total: usize,
        start_r: usize,
        start_c: usize,
        end_r: usize,
        end_c: usize,
        start_idx: usize,
        end_idx: usize,
        algo_code: u32,
    ) -> bool {
        self.heap.clear(total);
        let start_h = Self::manhattan(start_r, start_c, end_r, end_c);
        self.g_score[start_idx] = 0;
        self.h_score[start_idx] = start_h;

        let start_f = if algo_code == 1 { 0.0 } else { start_h as f64 };
        let mut order_counter: u32 = 1;
        self.heap.push_or_update(start_idx, start_f, order_counter);

        const DIRS: [(isize, isize); 4] = [(-1, 0), (0, 1), (1, 0), (0, -1)];

        while let Some(curr_idx) = self.heap.pop_min() {
            if self.closed[curr_idx] != 0 {
                continue;
            }
            self.closed[curr_idx] = 1;

            if curr_idx == end_idx {
                self.found_path = true;
                break;
            }

            if curr_idx != start_idx && curr_idx != end_idx {
                self.explored_order[self.explored_count] = curr_idx as i32;
                self.explored_count += 1;
            }

            let cr = curr_idx / cols;
            let cc = curr_idx % cols;
            let tentative_g = self.g_score[curr_idx].saturating_add(1);

            for (dr, dc) in DIRS {
                let nr = cr as isize + dr;
                let nc = cc as isize + dc;
                if nr < 0 || nr >= rows as isize || nc < 0 || nc >= cols as isize {
                    continue;
                }
                let ur = nr as usize;
                let uc = nc as usize;
                let n_idx = ur * cols + uc;

                if self.walls[n_idx] != 0 || self.closed[n_idx] != 0 {
                    continue;
                }

                if tentative_g < self.g_score[n_idx] {
                    self.parent[n_idx] = curr_idx as i32;
                    self.g_score[n_idx] = tentative_g;
                    let h = Self::manhattan(ur, uc, end_r, end_c);
                    self.h_score[n_idx] = h;

                    let tie = Self::cross_product_tie(ur, uc, start_r, start_c, end_r, end_c);
                    let f = match algo_code {
                        0 => (tentative_g + h) as f64 + tie, // A*
                        3 => (h as f64) + tie,               // Greedy
                        _ => (tentative_g as f64) + tie * 0.1, // Dijkstra
                    };

                    order_counter += 1;
                    self.heap.push_or_update(n_idx, f, order_counter);

                    if n_idx != start_idx && n_idx != end_idx && self.opened_mark[n_idx] == 0 {
                        self.opened_mark[n_idx] = 1;
                        self.opened_count += 1;
                    }
                }
            }
        }

        if self.found_path {
            self.reconstruct_single_path(start_idx, end_idx);
        }
        self.found_path
    }

    fn solve_bfs(
        &mut self,
        rows: usize,
        cols: usize,
        start_idx: usize,
        end_idx: usize,
        end_r: usize,
        end_c: usize,
    ) -> bool {
        self.queue_a.clear();
        self.queue_a.push(start_idx);
        self.closed[start_idx] = 1;
        self.g_score[start_idx] = 0;

        let mut head = 0;
        const DIRS: [(isize, isize); 4] = [(-1, 0), (0, 1), (1, 0), (0, -1)];

        while head < self.queue_a.len() {
            let curr_idx = self.queue_a[head];
            head += 1;

            if curr_idx == end_idx {
                self.found_path = true;
                break;
            }

            if curr_idx != start_idx && curr_idx != end_idx {
                self.explored_order[self.explored_count] = curr_idx as i32;
                self.explored_count += 1;
            }

            let cr = curr_idx / cols;
            let cc = curr_idx % cols;
            let next_g = self.g_score[curr_idx] + 1;

            for (dr, dc) in DIRS {
                let nr = cr as isize + dr;
                let nc = cc as isize + dc;
                if nr < 0 || nr >= rows as isize || nc < 0 || nc >= cols as isize {
                    continue;
                }
                let ur = nr as usize;
                let uc = nc as usize;
                let n_idx = ur * cols + uc;

                if self.walls[n_idx] != 0 || self.closed[n_idx] != 0 {
                    continue;
                }

                self.closed[n_idx] = 1;
                self.parent[n_idx] = curr_idx as i32;
                self.g_score[n_idx] = next_g;
                self.h_score[n_idx] = Self::manhattan(ur, uc, end_r, end_c);
                self.queue_a.push(n_idx);

                if n_idx != start_idx && n_idx != end_idx {
                    self.opened_count += 1;
                }
            }
        }

        if self.found_path {
            self.reconstruct_single_path(start_idx, end_idx);
        }
        self.found_path
    }

    #[allow(clippy::too_many_arguments)]
    fn solve_bidirectional_bfs(
        &mut self,
        rows: usize,
        cols: usize,
        start_r: usize,
        start_c: usize,
        end_r: usize,
        end_c: usize,
        start_idx: usize,
        end_idx: usize,
    ) -> bool {
        self.queue_a.clear();
        self.queue_b.clear();
        self.queue_a.push(start_idx);
        self.queue_b.push(end_idx);
        self.closed[start_idx] = 1;
        self.visited_b[end_idx] = 1;
        self.g_score[start_idx] = 0;
        self.g_score[end_idx] = 0;

        let mut head_a = 0;
        let mut head_b = 0;
        let mut meet_idx: Option<usize> = None;
        const DIRS: [(isize, isize); 4] = [(-1, 0), (0, 1), (1, 0), (0, -1)];

        while head_a < self.queue_a.len() && head_b < self.queue_b.len() {
            let curr_a = self.queue_a[head_a];
            head_a += 1;
            if curr_a != start_idx && curr_a != end_idx {
                self.explored_order[self.explored_count] = curr_a as i32;
                self.explored_count += 1;
            }

            let ar = curr_a / cols;
            let ac = curr_a % cols;
            let next_ga = self.g_score[curr_a] + 1;

            for (dr, dc) in DIRS {
                let nr = ar as isize + dr;
                let nc = ac as isize + dc;
                if nr < 0 || nr >= rows as isize || nc < 0 || nc >= cols as isize {
                    continue;
                }
                let ur = nr as usize;
                let uc = nc as usize;
                let n_idx = ur * cols + uc;
                if self.walls[n_idx] != 0 {
                    continue;
                }
                if self.closed[n_idx] == 0 {
                    self.closed[n_idx] = 1;
                    self.parent[n_idx] = curr_a as i32;
                    self.g_score[n_idx] = next_ga;
                    self.h_score[n_idx] = Self::manhattan(ur, uc, end_r, end_c);
                    self.queue_a.push(n_idx);
                    if n_idx != start_idx && n_idx != end_idx && self.opened_mark[n_idx] == 0 {
                        self.opened_mark[n_idx] = 1;
                        self.opened_count += 1;
                    }
                }
                if self.visited_b[n_idx] != 0 && meet_idx.is_none() {
                    meet_idx = Some(n_idx);
                }
            }
            if meet_idx.is_some() {
                break;
            }

            let curr_b = self.queue_b[head_b];
            head_b += 1;
            if curr_b != start_idx && curr_b != end_idx {
                self.explored_order[self.explored_count] = curr_b as i32;
                self.explored_count += 1;
            }

            let br = curr_b / cols;
            let bc = curr_b % cols;
            let next_gb = self.g_score[curr_b] + 1;

            for (dr, dc) in DIRS {
                let nr = br as isize + dr;
                let nc = bc as isize + dc;
                if nr < 0 || nr >= rows as isize || nc < 0 || nc >= cols as isize {
                    continue;
                }
                let ur = nr as usize;
                let uc = nc as usize;
                let n_idx = ur * cols + uc;
                if self.walls[n_idx] != 0 {
                    continue;
                }
                if self.visited_b[n_idx] == 0 {
                    self.visited_b[n_idx] = 1;
                    self.parent_b[n_idx] = curr_b as i32;
                    if self.g_score[n_idx] == i32::MAX {
                        self.g_score[n_idx] = next_gb;
                    }
                    self.h_score[n_idx] = Self::manhattan(ur, uc, start_r, start_c);
                    self.queue_b.push(n_idx);
                    if n_idx != start_idx && n_idx != end_idx && self.opened_mark[n_idx] == 0 {
                        self.opened_mark[n_idx] = 1;
                        self.opened_count += 1;
                    }
                }
                if self.closed[n_idx] != 0 && meet_idx.is_none() {
                    meet_idx = Some(n_idx);
                }
            }
            if meet_idx.is_some() {
                break;
            }
        }

        if let Some(m_idx) = meet_idx {
            self.found_path = true;
            let mut half_a = Vec::new();
            let mut trace_a = m_idx as i32;
            while trace_a != -1 {
                half_a.push(trace_a);
                if trace_a == start_idx as i32 {
                    break;
                }
                trace_a = self.parent[trace_a as usize];
            }
            half_a.reverse();

            let mut trace_b = self.parent_b[m_idx];
            while trace_b != -1 {
                half_a.push(trace_b);
                if trace_b == end_idx as i32 {
                    break;
                }
                trace_b = self.parent_b[trace_b as usize];
            }

            self.path_len = half_a.len();
            for (i, &idx_val) in half_a.iter().enumerate() {
                self.path_indices[i] = idx_val;
            }
        }

        self.found_path
    }

    fn solve_dfs(
        &mut self,
        rows: usize,
        cols: usize,
        start_idx: usize,
        end_idx: usize,
        end_r: usize,
        end_c: usize,
    ) -> bool {
        self.queue_a.clear();
        self.queue_a.push(start_idx);
        self.g_score[start_idx] = 0;

        const DIRS: [(isize, isize); 4] = [(-1, 0), (0, 1), (1, 0), (0, -1)];

        while let Some(curr_idx) = self.queue_a.pop() {
            if self.closed[curr_idx] != 0 {
                continue;
            }
            self.closed[curr_idx] = 1;

            if curr_idx == end_idx {
                self.found_path = true;
                break;
            }

            if curr_idx != start_idx && curr_idx != end_idx {
                self.explored_order[self.explored_count] = curr_idx as i32;
                self.explored_count += 1;
            }

            let cr = curr_idx / cols;
            let cc = curr_idx % cols;
            let next_g = self.g_score[curr_idx].saturating_add(1);

            for &(dr, dc) in DIRS.iter().rev() {
                let nr = cr as isize + dr;
                let nc = cc as isize + dc;
                if nr < 0 || nr >= rows as isize || nc < 0 || nc >= cols as isize {
                    continue;
                }
                let ur = nr as usize;
                let uc = nc as usize;
                let n_idx = ur * cols + uc;
                if self.walls[n_idx] != 0 || self.closed[n_idx] != 0 {
                    continue;
                }

                self.parent[n_idx] = curr_idx as i32;
                self.g_score[n_idx] = next_g;
                self.h_score[n_idx] = Self::manhattan(ur, uc, end_r, end_c);
                self.queue_a.push(n_idx);
                if n_idx != start_idx && n_idx != end_idx && self.opened_mark[n_idx] == 0 {
                    self.opened_mark[n_idx] = 1;
                    self.opened_count += 1;
                }
            }
        }

        if self.found_path {
            self.reconstruct_single_path(start_idx, end_idx);
        }
        self.found_path
    }

    fn reconstruct_single_path(&mut self, start_idx: usize, end_idx: usize) {
        let mut rev_path = Vec::new();
        let mut trace = end_idx as i32;
        let mut safety = 0;
        while trace != -1 && safety < MAX_CELLS {
            rev_path.push(trace);
            if trace == start_idx as i32 {
                break;
            }
            trace = self.parent[trace as usize];
            safety += 1;
        }
        rev_path.reverse();
        self.path_len = rev_path.len();
        for (i, &val) in rev_path.iter().enumerate() {
            self.path_indices[i] = val;
        }
    }
}

thread_local! {
    static ENGINE: RefCell<PathEngine> = RefCell::new(PathEngine::new());
}

#[no_mangle]
pub extern "C" fn wasm_get_walls_ptr() -> *mut u8 {
    ENGINE.with(|e| e.borrow_mut().walls.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_get_explored_ptr() -> *const i32 {
    ENGINE.with(|e| e.borrow().explored_order.as_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_get_path_ptr() -> *const i32 {
    ENGINE.with(|e| e.borrow().path_indices.as_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_get_g_score_ptr() -> *const i32 {
    ENGINE.with(|e| e.borrow().g_score.as_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_get_h_score_ptr() -> *const i32 {
    ENGINE.with(|e| e.borrow().h_score.as_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_get_explored_count() -> usize {
    ENGINE.with(|e| e.borrow().explored_count)
}

#[no_mangle]
pub extern "C" fn wasm_get_opened_count() -> usize {
    ENGINE.with(|e| e.borrow().opened_count)
}

#[no_mangle]
pub extern "C" fn wasm_get_path_len() -> usize {
    ENGINE.with(|e| e.borrow().path_len)
}

#[no_mangle]
pub extern "C" fn wasm_solve(
    rows: usize,
    cols: usize,
    start_r: usize,
    start_c: usize,
    end_r: usize,
    end_c: usize,
    algo_code: u32,
) -> i32 {
    ENGINE.with(|e| {
        let ok = e
            .borrow_mut()
            .solve(rows, cols, start_r, start_c, end_r, end_c, algo_code);
        if ok {
            1
        } else {
            0
        }
    })
}
