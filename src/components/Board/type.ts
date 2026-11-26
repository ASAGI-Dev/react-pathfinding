/** Board's Node State */
export const BoardNodeState = {
  Default: 'default',
  Start: 'start',
  End: 'end',
  Checkpoint: 'checkpoint',
  Wall: 'wall',
  Open: 'open',
  Explored_1: 'explored_1',
  Explored_2: 'explored_2',
  Path: 'path',
} as const;

export type TBoardNodeState =
  (typeof BoardNodeState)[keyof typeof BoardNodeState];

/** Board's Node Action */
export const BoardNodeAction = {
  Create: 'create',
  CreateDelete: 'create-delete',
  Delete: 'delete',
} as const;

export type TBoardNodeAction =
  (typeof BoardNodeAction)[keyof typeof BoardNodeAction];

export type AlgorithmId =
  | 'astar'
  | 'dijkstra'
  | 'bfs'
  | 'greedy'
  | 'bidirectional'
  | 'dfs'
  | 'jps'
  | 'theta-star'
  | 'bi-astar'
  | 'weighted-astar'
  | 'hpa-star'
  | 'duan-mao';

export type ComputeEngineId = 'js-heap' | 'js-array' | 'rust-wasm';

export type RunStatus = 'idle' | 'running' | 'paused' | 'finished';

export type SpeedId = 'slow' | 'normal' | 'fast' | 'instant';

export type ThemeId =
  | 'motorways-day'
  | 'motorways-night'
  | 'classic-indigo'
  | 'night-city'
  | 'nature-forest'
  | 'nature-autumn';

export type CameraMode = 'isometric' | 'top-down';

export type DrawTool = 'wall' | 'erase' | 'checkpoint';

export type NodeLabelMode = 'cost' | 'order' | 'path' | 'off';
