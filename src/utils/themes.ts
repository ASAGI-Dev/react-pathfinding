import {
  BoardNodeState,
  type TBoardNodeState,
  type ThemeId,
} from '../components/Board/type';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  shortLabel: string;
  isDark: boolean;
  isNightCity?: boolean;
  natureSeason?: 'forest' | 'autumn';
  /** CSS background for outer viewport */
  appBgHex: string;
  /** Three.js scene background color */
  canvasBgHex: string;
  /** Base platform slab underneath the grid */
  boardBaseHex: string;
  /** Subtle outer rim of the platform */
  boardRimHex: string;
  /** Ambient & hemisphere lighting tuning */
  ambientIntensity: number;
  dirLightIntensity: number;
  bloomIntensity: number;
  bloomThreshold: number;
  /** 3D highway line color drawn above the shortest path */
  pathRibbonHex: string;
  /** Node state colors */
  nodes: Record<TBoardNodeState, string>;
  /** Hover tint color */
  hoverHex: string;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  'motorways-day': {
    id: 'motorways-day',
    name: 'Motorways Day',
    shortLabel: '☀️ Day',
    isDark: false,
    appBgHex: '#e9e3d7',
    canvasBgHex: '#e9e3d7',
    boardBaseHex: '#d4cbbb',
    boardRimHex: '#c3b8a5',
    ambientIntensity: 1.15,
    dirLightIntensity: 1.35,
    bloomIntensity: 0.25,
    bloomThreshold: 0.85,
    pathRibbonHex: '#fff9ed',
    hoverHex: '#d8cfb8',
    nodes: {
      [BoardNodeState.Default]: '#f7f4ec',
      [BoardNodeState.Start]: '#3563e9',
      [BoardNodeState.End]: '#1ea971',
      [BoardNodeState.Checkpoint]: '#06b6d4',
      [BoardNodeState.Wall]: '#df544c',
      [BoardNodeState.Open]: '#f5b83d',
      [BoardNodeState.Explored_1]: '#a6cadb',
      [BoardNodeState.Explored_2]: '#82b3ca',
      [BoardNodeState.Path]: '#ff8533',
    },
  },
  'motorways-night': {
    id: 'motorways-night',
    name: 'Motorways Night',
    shortLabel: '🌙 Night',
    isDark: true,
    appBgHex: '#151821',
    canvasBgHex: '#151821',
    boardBaseHex: '#1e222e',
    boardRimHex: '#282d3d',
    ambientIntensity: 0.85,
    dirLightIntensity: 1.25,
    bloomIntensity: 0.65,
    bloomThreshold: 0.55,
    pathRibbonHex: '#fff3d1',
    hoverHex: '#3c445c',
    nodes: {
      [BoardNodeState.Default]: '#262b38',
      [BoardNodeState.Start]: '#4d7cff',
      [BoardNodeState.End]: '#25d08a',
      [BoardNodeState.Checkpoint]: '#22d3ee',
      [BoardNodeState.Wall]: '#e65555',
      [BoardNodeState.Open]: '#f7c348',
      [BoardNodeState.Explored_1]: '#375a75',
      [BoardNodeState.Explored_2]: '#2e7285',
      [BoardNodeState.Path]: '#ff8c3b',
    },
  },
  'classic-indigo': {
    id: 'classic-indigo',
    name: 'Classic Indigo',
    shortLabel: '🟦 Indigo',
    isDark: true,
    appBgHex: '#3342c4',
    canvasBgHex: '#3342c4',
    boardBaseHex: '#7c87e8',
    boardRimHex: '#6370de',
    ambientIntensity: 1.0,
    dirLightIntensity: 1.2,
    bloomIntensity: 0.5,
    bloomThreshold: 0.6,
    pathRibbonHex: '#ffffff',
    hoverHex: '#b8c0ff',
    nodes: {
      [BoardNodeState.Default]: '#eaecfa',
      [BoardNodeState.Start]: '#3b4ce8',
      [BoardNodeState.End]: '#20bd5a',
      [BoardNodeState.Checkpoint]: '#00b4d8',
      [BoardNodeState.Wall]: '#eb4444',
      [BoardNodeState.Open]: '#f7c945',
      [BoardNodeState.Explored_1]: '#a5c4e8',
      [BoardNodeState.Explored_2]: '#86b0e0',
      [BoardNodeState.Path]: '#ff8a3d',
    },
  },
  'night-city': {
    id: 'night-city',
    name: 'Night City',
    shortLabel: '🌃 Night City',
    isDark: true,
    isNightCity: true,
    appBgHex: '#080b13',
    canvasBgHex: '#080b13',
    boardBaseHex: '#101624',
    boardRimHex: '#182136',
    ambientIntensity: 0.65,
    dirLightIntensity: 1.15,
    bloomIntensity: 0.95,
    bloomThreshold: 0.42,
    pathRibbonHex: '#fef08a',
    hoverHex: '#2b3957',
    nodes: {
      [BoardNodeState.Default]: '#161e30',
      [BoardNodeState.Start]: '#38bdf8',
      [BoardNodeState.End]: '#34d399',
      [BoardNodeState.Checkpoint]: '#f472b6',
      [BoardNodeState.Wall]: '#25314d',
      [BoardNodeState.Open]: '#fbbf24',
      [BoardNodeState.Explored_1]: '#1e3a5f',
      [BoardNodeState.Explored_2]: '#27295c',
      [BoardNodeState.Path]: '#ff7315',
    },
  },
  'nature-forest': {
    id: 'nature-forest',
    name: 'Kenney Nature Camp',
    shortLabel: '🌲 Nature',
    isDark: false,
    natureSeason: 'forest',
    appBgHex: '#dcebd8',
    canvasBgHex: '#dcebd8',
    boardBaseHex: '#87a878',
    boardRimHex: '#6b8e5e',
    ambientIntensity: 1.25,
    dirLightIntensity: 1.45,
    bloomIntensity: 0.22,
    bloomThreshold: 0.85,
    pathRibbonHex: '#fffbeb',
    hoverHex: '#b7d7a8',
    nodes: {
      [BoardNodeState.Default]: '#cce3c1',
      [BoardNodeState.Start]: '#2563eb',
      [BoardNodeState.End]: '#16a34a',
      [BoardNodeState.Checkpoint]: '#0891b2',
      [BoardNodeState.Wall]: '#5c7c4e',
      [BoardNodeState.Open]: '#facc15',
      [BoardNodeState.Explored_1]: '#86efac',
      [BoardNodeState.Explored_2]: '#6ee7b7',
      [BoardNodeState.Path]: '#d97706',
    },
  },
  'nature-autumn': {
    id: 'nature-autumn',
    name: 'Kenney Autumn Woods',
    shortLabel: '🍂 Autumn',
    isDark: false,
    natureSeason: 'autumn',
    appBgHex: '#eedec9',
    canvasBgHex: '#eedec9',
    boardBaseHex: '#b88b5a',
    boardRimHex: '#9c6f44',
    ambientIntensity: 1.2,
    dirLightIntensity: 1.45,
    bloomIntensity: 0.26,
    bloomThreshold: 0.82,
    pathRibbonHex: '#fff7ed',
    hoverHex: '#DFC3A0',
    nodes: {
      [BoardNodeState.Default]: '#f2e4cf',
      [BoardNodeState.Start]: '#2563eb',
      [BoardNodeState.End]: '#15803d',
      [BoardNodeState.Checkpoint]: '#0284c7',
      [BoardNodeState.Wall]: '#9a6b3e',
      [BoardNodeState.Open]: '#f59e0b',
      [BoardNodeState.Explored_1]: '#fed7aa',
      [BoardNodeState.Explored_2]: '#fdba74',
      [BoardNodeState.Path]: '#ea580c',
    },
  },
};

/**
 * Target 3D tile thickness (Y height) for each node state
 */
export const NODE_TARGET_HEIGHT: Record<TBoardNodeState, number> = {
  [BoardNodeState.Default]: 0.14,
  [BoardNodeState.Explored_1]: 0.21,
  [BoardNodeState.Explored_2]: 0.23,
  [BoardNodeState.Open]: 0.31,
  [BoardNodeState.Path]: 0.44,
  [BoardNodeState.Checkpoint]: 0.5,
  [BoardNodeState.Wall]: 0.58,
  [BoardNodeState.Start]: 0.52,
  [BoardNodeState.End]: 0.52,
};
