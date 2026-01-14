const Start = () => {
  return (
    <div className='bg-board-node-start relative flex h-full w-full items-center justify-center rounded-[inherit] text-white after:absolute after:inset-2 after:rounded-md after:bg-white/15'>
      <img
        src='/start-node.svg'
        alt=''
        className='pointer-events-none relative z-1 h-auto w-full p-3'
      />
    </div>
  );
};

export default Start;
