const Wall = () => {
  return (
    <div className='bg-board-node-wall-shadow relative flex h-full w-full items-center justify-center rounded-[inherit] text-white'>
      <div className='bg-board-node-wall absolute -top-1 -right-1 flex h-full w-full items-center justify-center rounded-[inherit]'>
        <span>W</span>
      </div>
    </div>
  );
};

export default Wall;
