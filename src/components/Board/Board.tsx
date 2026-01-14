import React, { createContext, useCallback, useRef, useState } from 'react';

import { useEventListener } from 'usehooks-ts';

import { Node } from './Node';
import Row from './Row';

interface Board {
  children: React.ReactNode;
}

interface BoardComposition {
  Row: typeof Row;
  Node: typeof Node;
}

type BoardContext = {
  isMouseDown: TMouseDownButton | false;
};
export const BoardContext = createContext<BoardContext>({
  isMouseDown: false,
});

const Board: React.FC<Board> & BoardComposition = ({ children }) => {
  const [mouseDown, setMouseDown] = useState<TMouseDownButton | false>(false);
  const delayMouseDown = useRef<number>(null);

  const handleOnMouseDown = useCallback((action: typeof mouseDown) => {
    if (delayMouseDown.current) {
      clearTimeout(delayMouseDown.current);
    }
    delayMouseDown.current = setTimeout(() => {
      setMouseDown(action);
    }, 10);
  }, []);

  const handleOnMouseUp = useCallback(() => {
    if (delayMouseDown.current) {
      clearTimeout(delayMouseDown.current);
    }
    setMouseDown(false);
  }, []);

  // const handleOnMouseMove = useCallback(
  //   (event: MouseEvent) => {
  //     if (mouseDown) {
  //       console.log('move:', mouseDown, event);
  //     }
  //   },
  //   [mouseDown],
  // );

  useEventListener('mousedown', (event) => {
    if (event.button < 0 || event.button > 2) return;
    handleOnMouseDown(event.button as TMouseDownButton);
  });
  useEventListener('mouseup', handleOnMouseUp);
  // useEventListener('mousemove', handleOnMouseMove);

  return (
    <div className='bg-board m-4 flex h-fit w-fit flex-col gap-1 rounded-xl p-2'>
      <BoardContext.Provider value={{ isMouseDown: mouseDown }}>
        {children}
      </BoardContext.Provider>
    </div>
  );
};

Board.Node = Node;
Board.Row = Row;
export { Board };
