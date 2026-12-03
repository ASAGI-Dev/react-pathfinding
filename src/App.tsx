import { SpeedInsights } from '@vercel/speed-insights/react';

import Board3F from './components/WebGL/Board3F';

function App() {
  return (
    <div className='flex min-h-screen min-w-screen items-center justify-center'>
      <Board3F />
      <SpeedInsights />
    </div>
  );
}

export default App;
