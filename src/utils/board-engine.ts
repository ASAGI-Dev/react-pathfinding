import { BoardNodeState } from '../components/Board/type';

export const BoardEngine = {
  generate: (
    sizeX: number,
    sizeY: number,
  ): (typeof BoardNodeState)[keyof typeof BoardNodeState][][] => {
    // const randomWalls: Record<number, typeof BoardNodeState.Wall> = {};

    const arrXY: (typeof BoardNodeState)[keyof typeof BoardNodeState][][] = [];

    for (let y = 1; y <= sizeY; y++) {
      const arrX: (typeof BoardNodeState.Default)[] = [];
      for (let x = 1; x <= sizeX && sizeY > 0; x++) {
        arrX.push(BoardNodeState.Default);
      }
      arrXY.push(arrX);
    }

    // initiate node A position
    const nodeStartPos: [number, number] = [1, 1];

    // initiate node B position
    const nodeFinalPos: [number, number] = [arrXY.length - 2, arrXY.length];

    arrXY[nodeStartPos[0]][nodeStartPos[1]] = BoardNodeState.Start;
    arrXY[nodeFinalPos[0]][nodeFinalPos[1]] = BoardNodeState.End;

    return arrXY;
  },
};
