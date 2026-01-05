import React from 'react';

interface Row {
  children: React.ReactNode;
}

const Row: React.FC<Row> = ({ children }) => {
  return <div className='flex gap-1'>{children}</div>;
};

export default Row;
