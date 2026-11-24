import { BoardNodeAction, BoardNodeState } from '../components/Board/type';

type TBoardNodeAction = (typeof BoardNodeAction)[keyof typeof BoardNodeAction];
type TBoardNodeState = (typeof BoardNodeState)[keyof typeof BoardNodeState];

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

/**
 * Get random hight given by 2 x and z.
 */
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
