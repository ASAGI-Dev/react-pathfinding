/**
 * Flat TypedArray Binary Min-Heap (Sebastian Lague Episode 04 Heap Optimization)
 *
 * Why a Flat 1D TypedArray instead of Node objects with left/right pointers?
 * 1. Zero Garbage Collection pressure: pre-allocates contiguous typed buffers.
 * 2. O(1) index lookup (`heapPos[cellIdx]`) allows updating/decreasing a neighbor's
 *    fCost in-place in `O(log N)` time without scanning the array.
 * 3. Replaces the naive `O(N)` linear scan + `Array.splice()` in A*, Dijkstra,
 *    and Greedy Best-First Search with `O(log N)` `bubbleUp` and `siftDown`.
 *
 * Binary Tree Index Math in a 0-indexed 1D Array:
 * - Parent of `pos`:      `(pos - 1) >> 1`
 * - Left child of `pos`:  `(pos << 1) + 1`
 * - Right child of `pos`: `(pos << 1) + 2`
 */
export class FlatBinaryMinHeap {
  private readonly tree: Int32Array;
  private readonly priorities: Float64Array;
  private readonly tieOrders: Int32Array;
  private readonly heapPos: Int32Array;
  private length = 0;

  constructor(maxCells: number) {
    this.tree = new Int32Array(maxCells);
    this.priorities = new Float64Array(maxCells).fill(Number.POSITIVE_INFINITY);
    this.tieOrders = new Int32Array(maxCells);
    this.heapPos = new Int32Array(maxCells).fill(-1);
  }

  public get size(): number {
    return this.length;
  }

  public clear(activeCells: number): void {
    this.length = 0;
    const limit = Math.min(activeCells, this.heapPos.length);
    for (let i = 0; i < limit; i++) {
      this.priorities[i] = Number.POSITIVE_INFINITY;
      this.tieOrders[i] = 0;
      this.heapPos[i] = -1;
    }
  }

  public has(cellIdx: number): boolean {
    return this.heapPos[cellIdx] !== -1;
  }

  /**
   * Inserts a cell into the min-heap or bubbles it up if its fCost improved (`O(log N)`)
   */
  public pushOrUpdate(cellIdx: number, fCost: number, tieOrder: number): void {
    this.priorities[cellIdx] = fCost;
    const existingPos = this.heapPos[cellIdx];

    if (existingPos !== -1) {
      this.bubbleUp(existingPos);
    } else {
      this.tieOrders[cellIdx] = tieOrder;
      const pos = this.length;
      this.tree[pos] = cellIdx;
      this.heapPos[cellIdx] = pos;
      this.length += 1;
      this.bubbleUp(pos);
    }
  }

  /**
   * Removes and returns the cell index with the lowest fCost (`O(log N)`)
   */
  public popMin(): number {
    if (this.length === 0) return -1;

    const minCell = this.tree[0];
    this.heapPos[minCell] = -1;
    this.length -= 1;

    if (this.length > 0) {
      const lastCell = this.tree[this.length];
      this.tree[0] = lastCell;
      this.heapPos[lastCell] = 0;
      this.siftDown(0);
    }

    return minCell;
  }

  private isHigherPriority(cellA: number, cellB: number): boolean {
    const fa = this.priorities[cellA];
    const fb = this.priorities[cellB];
    if (Math.abs(fa - fb) > 1e-9) {
      return fa < fb;
    }
    return this.tieOrders[cellA] < this.tieOrders[cellB];
  }

  private swapNodes(posA: number, posB: number): void {
    const cellA = this.tree[posA];
    const cellB = this.tree[posB];
    this.tree[posA] = cellB;
    this.tree[posB] = cellA;
    this.heapPos[cellA] = posB;
    this.heapPos[cellB] = posA;
  }

  private bubbleUp(startPos: number): void {
    let pos = startPos;
    while (pos > 0) {
      const parentPos = (pos - 1) >> 1;
      if (this.isHigherPriority(this.tree[pos], this.tree[parentPos])) {
        this.swapNodes(pos, parentPos);
        pos = parentPos;
      } else {
        break;
      }
    }
  }

  private siftDown(startPos: number): void {
    let pos = startPos;
    while (true) {
      const left = (pos << 1) + 1;
      const right = left + 1;
      let smallest = pos;

      if (
        left < this.length &&
        this.isHigherPriority(this.tree[left], this.tree[smallest])
      ) {
        smallest = left;
      }
      if (
        right < this.length &&
        this.isHigherPriority(this.tree[right], this.tree[smallest])
      ) {
        smallest = right;
      }

      if (smallest !== pos) {
        this.swapNodes(pos, smallest);
        pos = smallest;
      } else {
        break;
      }
    }
  }
}
