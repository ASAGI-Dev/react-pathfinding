import React from 'react';

import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';

interface Explored {
  LoD: 1 | 2;
}

const Explored: React.FC<Explored> = ({ LoD }) => {
  return (
    <div
      className={twMerge(
        'bg-board-node-explored-1 relative flex h-full w-full items-center justify-center rounded-[inherit]',
        clsx({
          'bg-board-node-explored-2': LoD === 2,
        }),
      )}
    >
      <span>*</span>
    </div>
  );
};

export default Explored;
