import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import {
  BoardNodeAction,
  BoardNodeState,
  type TBoardNodeAction,
  type TBoardNodeState,
} from '../components/Board/type';

/**
 * Utility for cleanly merging Tailwind CSS classes with conditional `clsx` expressions.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export const handleNodeOnClick = (
  type: TBoardNodeAction,
  nodeState: TBoardNodeState,
  setNodeState: (value: React.SetStateAction<TBoardNodeState>) => void,
): void => {
  const createWall = () => {
    if (nodeState === BoardNodeState.Default) {
      setNodeState(BoardNodeState.Wall);
      return;
    }
  };
  const removeWall = () => {
    if (nodeState === BoardNodeState.Wall) {
      setNodeState(BoardNodeState.Default);
      return;
    }
  };
  if (type === BoardNodeAction.Create) {
    createWall();
    return;
  }
  if (type === BoardNodeAction.Delete) {
    removeWall();
    return;
  }
  if (type === BoardNodeAction.CreateDelete) {
    createWall();
    removeWall();
    return;
  }
};

interface GetRandomHeightByPtZero {
  argX: number;
  argZ: number;
}
export const getRandomHeightByPtZero = ({
  argX,
  argZ,
}: GetRandomHeightByPtZero): Tuple<number, 3> => {
  const height: number = Math.random() * (0.85 - 0.1) + 0.1;
  return [argX, height, argZ];
};
