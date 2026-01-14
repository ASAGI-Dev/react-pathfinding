import { useEventListener } from 'usehooks-ts';

import { BoardEngine } from '../utils/board-engine';

import { Board } from '../components/Board/Board';

const Homepage = () => {
  const boards = BoardEngine.generate(16, 14);

  useEventListener('contextmenu', (event) => event.preventDefault());

  return (
    <Board>
      {boards.map((boardDimensions, dx) => (
        <Board.Row key={dx}>
          {boardDimensions.map((board, nx) => (
            <Board.Node key={nx} state={board} />
          ))}
        </Board.Row>
      ))}
    </Board>
  );
};

export default Homepage;
