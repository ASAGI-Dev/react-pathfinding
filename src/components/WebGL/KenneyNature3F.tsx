import React, { Suspense, useMemo } from 'react';

import { Clone, useGLTF } from '@react-three/drei';

import { fromLinearIndex } from '../../utils/pathfinding';
import { NODE_TARGET_HEIGHT } from '../../utils/themes';

import { BoardNodeState } from '../Board/type';

import { TILE_STEP } from './Grid3F';

// Resolve static GLB asset URLs via Vite's native new URL(..., import.meta.url)
const URL_TENT_START = new URL(
  '../../assets/kenny-nature-models/GLTF/tent_detailedOpen.glb',
  import.meta.url,
).href;
const URL_TENT_END = new URL(
  '../../assets/kenny-nature-models/GLTF/tent_smallOpen.glb',
  import.meta.url,
).href;
const URL_CAMPFIRE_LOGS = new URL(
  '../../assets/kenny-nature-models/GLTF/campfire_logs.glb',
  import.meta.url,
).href;

const FOREST_WALL_URLS = [
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_pineTallA_detailed.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_pineDefaultA.glb',
    import.meta.url,
  ).href,
  new URL('../../assets/kenny-nature-models/GLTF/tree_oak.glb', import.meta.url)
    .href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_detailed.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_cone.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/rock_tallA.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/rock_largeA.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/log_stackLarge.glb',
    import.meta.url,
  ).href,
] as const;

const AUTUMN_WALL_URLS = [
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_oak_fall.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_detailed_fall.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_cone_fall.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_tall_fall.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/tree_blocks_fall.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/rock_tallB.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/stone_largeA.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/stump_roundDetailed.glb',
    import.meta.url,
  ).href,
] as const;

const TRAIL_PROP_URLS = [
  new URL(
    '../../assets/kenny-nature-models/GLTF/mushroom_redGroup.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/flower_yellowA.glb',
    import.meta.url,
  ).href,
  new URL(
    '../../assets/kenny-nature-models/GLTF/flower_purpleA.glb',
    import.meta.url,
  ).href,
  new URL('../../assets/kenny-nature-models/GLTF/sign.glb', import.meta.url)
    .href,
] as const;

function cellToWorldXZ(
  row: number,
  col: number,
  rows: number,
  cols: number,
): [number, number] {
  const x = (col - (cols - 1) / 2) * TILE_STEP;
  const z = (row - (rows - 1) / 2) * TILE_STEP;
  return [x, z];
}

interface GltfPropInstanceProps {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
}

const GltfPropInstance: React.FC<GltfPropInstanceProps> = ({
  url,
  position,
  rotationY = 0,
  scale = 0.85,
}) => {
  const gltf = useGLTF(url);
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <Clone object={gltf.scene} castShadow receiveShadow />
    </group>
  );
};

export interface KenneyNature3FProps {
  season: 'forest' | 'autumn';
  rows: number;
  cols: number;
  startPos: [number, number];
  endPos: [number, number];
  checkpoints: readonly [number, number][];
  walls: ReadonlySet<number>;
  trackedPath: readonly number[];
}

const KenneyNatureSceneInner: React.FC<KenneyNature3FProps> = ({
  season,
  rows,
  cols,
  startPos,
  endPos,
  checkpoints,
  walls,
  trackedPath,
}) => {
  const wallPalette =
    season === 'autumn' ? AUTUMN_WALL_URLS : FOREST_WALL_URLS;

  const [startX, startZ] = cellToWorldXZ(startPos[0], startPos[1], rows, cols);
  const [endX, endZ] = cellToWorldXZ(endPos[0], endPos[1], rows, cols);

  const wallElements = useMemo(() => {
    const list: React.ReactElement[] = [];
    const baseTopY = NODE_TARGET_HEIGHT[BoardNodeState.Wall];

    walls.forEach((cellIdx) => {
      const [r, c] = fromLinearIndex(cellIdx, cols);
      const [wx, wz] = cellToWorldXZ(r, c, rows, cols);

      const hash = ((cellIdx * 2654435761) >>> 0) % 1000;
      const modelUrl = wallPalette[hash % wallPalette.length];
      const rotY = ((hash % 4) * Math.PI) / 2 + (hash % 17) * 0.04;
      const scale = 0.76 + (hash % 32) * 0.011;
      const boostY = ((cellIdx * 17) % 7) * 0.025;

      list.push(
        <GltfPropInstance
          key={`nature-wall-${season}-${cellIdx}`}
          url={modelUrl}
          position={[wx, baseTopY + boostY, wz]}
          rotationY={rotY}
          scale={scale}
        />,
      );
    });
    return list;
  }, [walls, wallPalette, season, rows, cols]);

  const trailProps = useMemo(() => {
    if (trackedPath.length < 3) return null;
    const baseY = NODE_TARGET_HEIGHT[BoardNodeState.Path];
    const items: React.ReactElement[] = [];

    trackedPath.forEach((cellIdx, stepIdx) => {
      if (
        stepIdx === 0 ||
        stepIdx === trackedPath.length - 1 ||
        stepIdx % 3 !== 0
      ) {
        return;
      }
      const [r, c] = fromLinearIndex(cellIdx, cols);
      const [wx, wz] = cellToWorldXZ(r, c, rows, cols);
      const sideSign = stepIdx % 6 === 0 ? 1 : -1;
      const propUrl = TRAIL_PROP_URLS[stepIdx % TRAIL_PROP_URLS.length];

      items.push(
        <GltfPropInstance
          key={`trail-prop-${cellIdx}`}
          url={propUrl}
          position={[
            wx + sideSign * 0.34,
            baseY,
            wz + sideSign * 0.34,
          ]}
          rotationY={stepIdx * 1.1}
          scale={0.75}
        />,
      );
    });

    return items;
  }, [trackedPath, rows, cols]);

  return (
    <group>
      {/* Start Base Camp Tent */}
      <GltfPropInstance
        url={URL_TENT_START}
        position={[startX, NODE_TARGET_HEIGHT[BoardNodeState.Start], startZ]}
        rotationY={Math.PI / 4}
        scale={0.72}
      />

      {/* Destination Camp Tent */}
      <GltfPropInstance
        url={URL_TENT_END}
        position={[endX, NODE_TARGET_HEIGHT[BoardNodeState.End], endZ]}
        rotationY={-Math.PI / 4}
        scale={0.78}
      />

      {/* Checkpoint Campfires */}
      {checkpoints.map(([r, c], idx) => {
        const [cx, cz] = cellToWorldXZ(r, c, rows, cols);
        return (
          <GltfPropInstance
            key={`cp-campfire-${r}-${c}-${idx}`}
            url={URL_CAMPFIRE_LOGS}
            position={[
              cx,
              NODE_TARGET_HEIGHT[BoardNodeState.Checkpoint],
              cz,
            ]}
            rotationY={idx * 0.8}
            scale={0.85}
          />
        );
      })}

      {/* 3D Kenney Trees, Boulders & Logs on Wall Tiles */}
      {wallElements}

      {/* Roadside Mushrooms, Flowers & Trail Signs along Tracked Path */}
      {trailProps}
    </group>
  );
};

export const KenneyNature3F: React.FC<KenneyNature3FProps> = (props) => {
  return (
    <Suspense fallback={null}>
      <KenneyNatureSceneInner {...props} />
    </Suspense>
  );
};

export default KenneyNature3F;
