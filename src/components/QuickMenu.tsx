import React, { useState } from 'react';

import Board3F from './WebGL/Board3F';
import TestBloom from './WebGL/TestBloom';
import TestHemisphere from './WebGL/TestHemisphere';
import TestRaycast from './WebGL/TestRaycast';

const QuickMenu: React.FC = () => {
  const [currentScene, setCurrentScene] = useState<
    'test-bloom' | 'test-hemisphere' | 'test-raycast' | 'board'
  >('test-raycast');

  const renderScene = () => {
    switch (currentScene) {
      case 'test-bloom':
        return <TestBloom />;
      case 'test-hemisphere':
        return <TestHemisphere />;
      case 'test-raycast':
        return <TestRaycast />;
      case 'board':
        return <Board3F />;
      default:
        return <TestBloom />;
    }
  };

  return (
    <div className='absolute top-4 right-4 flex gap-2'>
      {renderScene()}

      <button
        onClick={() => setCurrentScene('test-bloom')}
        className={`rounded px-3 py-2 text-sm ${
          currentScene === 'test-bloom'
            ? 'bg-blue-600 text-white'
            : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
        }`}
      >
        Test Bloom
      </button>
      <button
        onClick={() => setCurrentScene('test-hemisphere')}
        className={`rounded px-3 py-2 text-sm ${
          currentScene === 'test-hemisphere'
            ? 'bg-green-600 text-white'
            : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
        }`}
      >
        Test Hemisphere
      </button>
      <button
        onClick={() => setCurrentScene('test-raycast')}
        className={`rounded px-3 py-2 text-sm ${
          currentScene === 'test-raycast'
            ? 'bg-amber-600 text-white'
            : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
        }`}
      >
        Test Raycast
      </button>
      <button
        onClick={() => setCurrentScene('board')}
        className={`rounded px-3 py-2 text-sm ${
          currentScene === 'board'
            ? 'bg-purple-600 text-white'
            : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
        }`}
      >
        Board3F
      </button>
    </div>
  );
};

export default QuickMenu;
