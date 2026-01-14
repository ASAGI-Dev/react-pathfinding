import React, {
  createContext,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Center } from '@react-three/drei';
import { useEventListener } from 'usehooks-ts';

import { BoardEngine } from '../../utils/board-engine';

import { BoardNodeState } from '../Board/type';

import Node3F from './Node3F';

interface Grid3FProps {
  size: {
    x: number;
    y: number;
  };
}

type GridContext = {
  isMouseDown: TMouseDownButton | false;
};

export const Grid3FContext = createContext<GridContext>({
  isMouseDown: false,
});

const Grid3F: React.FC<Grid3FProps> = ({ size }) => {
  const [mouseDown, setMouseDown] = useState<TMouseDownButton | false>(false);
  const delayMouseDown = useRef<number>(null);

  const boards = BoardEngine.generate(size.x, size.y);

  const nodes = useMemo(() => {
    const boxes: React.ReactElement[] = [];

    boards.map((row, i) => {
      row.map((state, j) => {
        const gap = 1.05;

        const x = (j - 2 / 2 + 0.5) * gap;
        const z = (i - 2 / 2 + 0.5) * gap;

        let height = 0.1;

        if (state === BoardNodeState.Wall) {
          height = Math.random() * (0.5 - 0.1) + 0.1;
        }
        const y = height / 2;

        boxes.push(
          <Node3F
            state={state}
            key={`${i}-${j}`}
            position={[x, y, z]}
            args={[1, height, 1]}
          />,
        );
      });
    });

    return boxes;
  }, [boards]);

  const handleOnMouseDown = useCallback((action: typeof mouseDown) => {
    if (delayMouseDown.current) {
      clearTimeout(delayMouseDown.current);
    }
    delayMouseDown.current = setTimeout(() => {
      setMouseDown(action);
    }, 10);
  }, []);

  const handleMouseUp = useCallback(() => {
    if (delayMouseDown.current) {
      clearTimeout(delayMouseDown.current);
    }
    setMouseDown(false);
  }, []);

  useEventListener('mousedown', (event) => {
    if (event.button < 0 || event.button > 2) return;
    handleOnMouseDown(event.button as TMouseDownButton);
  });
  useEventListener('mouseup', handleMouseUp);

  return (
    <React.Fragment>
      <Grid3FContext.Provider value={{ isMouseDown: mouseDown }}>
        <Center top>{nodes}</Center>
      </Grid3FContext.Provider>
    </React.Fragment>
  );
};

export default Grid3F;
