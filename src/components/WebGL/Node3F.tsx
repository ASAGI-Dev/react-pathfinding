import React, { useMemo } from 'react';

import { Box } from '@react-three/drei';

import { BoardNodeState, type TBoardNodeState } from '../Board/type';

interface Node3FProps {
  nameId: string;
  args?: Tuple<number, 3>;
  position: Tuple<number, 3>;
  state: TBoardNodeState;
}

/**
 * Standalone single-mesh Node3F component (kept for single-node testing).
 * Note: Grid3F now uses GPU InstancedMesh to render the entire grid in 1 draw call.
 */
const Node3F: React.FC<Node3FProps> = ({
  nameId,
  args = [1, 1, 1],
  position,
  state,
}) => {
  const pos: Tuple<number, 3> = useMemo(() => {
    const [, y] = args;
    const posY = y / 2;
    return [position[0], posY, position[2]];
  }, [args, position]);

  const colorMap: Record<TBoardNodeState, string> = {
    [BoardNodeState.Default]: '#f7f4ec',
    [BoardNodeState.Start]: '#3563e9',
    [BoardNodeState.End]: '#1ea971',
    [BoardNodeState.Checkpoint]: '#06b6d4',
    [BoardNodeState.Wall]: '#df544c',
    [BoardNodeState.Open]: '#f5b83d',
    [BoardNodeState.Explored_1]: '#a6cadb',
    [BoardNodeState.Explored_2]: '#82b3ca',
    [BoardNodeState.Path]: '#ff8533',
  };

  return (
    <Box
      name={nameId}
      args={args}
      position={pos}
      receiveShadow
      castShadow
    >
      <meshStandardMaterial
        color={colorMap[state]}
        roughness={0.55}
        toneMapped={false}
      />
    </Box>
  );
};

export default Node3F;
