import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useEventListener } from 'usehooks-ts';

import { BoardContext } from './Board';
import End from './Node/End';
import Explored from './Node/Explored';
import Path from './Node/Path';
import Start from './Node/Start';
import Wall from './Node/Wall';
import { BoardNodeState } from './type';

interface Node {
  state: (typeof BoardNodeState)[keyof typeof BoardNodeState];
}

interface NodeBlockComposition {
  Wall: typeof Wall;
}

const Node: React.FC<Node> & NodeBlockComposition = ({ state }) => {
  const { isMouseDown } = useContext(BoardContext);
  const [isTouched, setIsTouched] = useState<boolean>(false);
  const [nodeState, setNodeState] = useState<typeof state>(state);

  const nodeRef = useRef<HTMLDivElement>(null);

  const handleNodeOnClick = useCallback(() => {
    if (nodeState === BoardNodeState.Default) {
      setNodeState(BoardNodeState.Wall);
      return;
    }
    if (nodeState === BoardNodeState.Wall) {
      setNodeState(BoardNodeState.Default);
      return;
    }
  }, [nodeState]);

  const handleOnMouseEnter = useCallback(() => {
    if (!nodeRef.current) return null;
    if (!isTouched && isMouseDown) {
      setIsTouched(true);
      handleNodeOnClick();
      return;
    }
  }, [isTouched, isMouseDown, nodeState]);

  useEventListener(
    'mouseenter',
    handleOnMouseEnter,
    nodeRef as React.RefObject<HTMLDivElement>,
  );

  useEffect(() => {
    if (isTouched && !isMouseDown) {
      setIsTouched(false);
    }
  }, [isTouched, isMouseDown]);

  return (
    <div
      ref={nodeRef}
      className={twMerge(
        'bg-board-node flex aspect-square h-14 items-center justify-center rounded-md font-bold text-gray-800 select-none',
        clsx({
          'bg-board-node-wall text-white': state === BoardNodeState.Wall,
        }),
      )}
      role='button'
      onMouseDown={handleNodeOnClick}
    >
      {nodeState === BoardNodeState.Start && <Start />}
      {nodeState === BoardNodeState.End && <End />}
      {nodeState === BoardNodeState.Wall && <Wall />}
      {nodeState === BoardNodeState.Explored_1 && <Explored LoD={1} />}
      {nodeState === BoardNodeState.Explored_2 && <Explored LoD={2} />}
      {nodeState === BoardNodeState.Path && <Path />}
    </div>
  );
};

Node.Wall = Wall;
export { Node };
