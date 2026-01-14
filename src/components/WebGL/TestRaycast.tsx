import React, { useRef, useState } from 'react';

import { Box, CycleRaycast, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import type { Intersection, Object3D, Object3DEventMap } from 'three';

import GizmoDiLight from './GizmoDiLight';

/**
 * Raycasting Scene with CycleRaycast
 *
 * Uses drei's CycleRaycast component for cleaner raycast cycling.
 * - Cycles through all objects under cursor with Tab key or scroll
 * - Cursor-based raycasting (not camera-based)
 * - Handles event propagation automatically
 */
const RaycastingScene: React.FC = () => {
  const [cycledObjects, setCycledObjects] = useState<
    Intersection<Object3D<Object3DEventMap>>[]
  >([]);
  const [cycleIndex, setCycleIndex] = useState(0);

  return (
    <>
      {/* CycleRaycast Component - handles object cycling under cursor */}
      <CycleRaycast
        preventDefault={true}
        scroll={true}
        keyCode={9} // Tab key
        onChanged={(objects, cycle) => {
          console.log('raycasting...', objects);
          setCycledObjects(objects);
          setCycleIndex(cycle);
          return null;
        }}
      />

      {/* Interactive Box 1 */}
      <Box
        name='box-1'
        args={[1, 1, 1]}
        position={[-2, 0, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          console.log('Box 1 clicked');
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
        }}
      >
        <meshStandardMaterial
          color={
            cycledObjects.findIndex((box) => box.object.name === 'box-1') ===
            cycleIndex
              ? '#FF6B6B'
              : cycledObjects.some((box) => box.object.name === 'box-1')
                ? 'red'
                : '#fff'
          }
          toneMapped={false}
        />
      </Box>

      {/* Interactive Box 2 */}
      <Box
        name='box-2'
        args={[1, 1, 1]}
        position={[0, 0, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          console.log('Box 2 clicked');
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
        }}
      >
        <meshStandardMaterial
          color={
            cycledObjects.findIndex((box) => box.object.name === 'box-2') ===
            cycleIndex
              ? '#4ECDC4'
              : cycledObjects.some((box) => box.object.name === 'box-2')
                ? 'red'
                : '#fff'
          }
          toneMapped={false}
        />
      </Box>

      {/* Interactive Box 3 */}
      <Box
        name='box-3'
        args={[1, 1, 1]}
        position={[2, 0, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          console.log('Box 3 clicked');
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
        }}
      >
        <meshStandardMaterial
          color={
            cycledObjects.findIndex((box) => box.object.name === 'box-3') ===
            cycleIndex
              ? '#45B7D1'
              : cycledObjects.some((box) => box.object.name === 'box-3')
                ? 'red'
                : '#fff'
          }
          toneMapped={false}
        />
      </Box>

      {/* Ground plane */}
      <Box args={[10, 1, 10]} position={[0, -1, 0]} castShadow receiveShadow>
        <meshStandardMaterial color='#939cef' />
      </Box>
    </>
  );
};

/**
 * Wrapper Canvas
 */
const RaycastSetup: React.FC = () => {
  return (
    <Canvas camera={{ position: [0, 2, 5] }} shadows>
      <OrbitControls />
      <ambientLight intensity={0.5} />
      <GizmoDiLight position={[1, 3, 1]} castShadow />

      <RaycastingScene />
    </Canvas>
  );
};

const TestRaycast: React.FC = () => {
  return (
    <div className='relative flex h-[calc(100vh-20px)] max-h-screen w-[calc(100vw-20%)] min-w-96 flex-col gap-2 rounded-xl bg-black p-2'>
      <div className='relative h-full'>
        <RaycastSetup />
      </div>

      {/* UI Info */}
      <div className='absolute bottom-4 left-4 rounded bg-black/50 p-4 text-sm text-white'>
        <p>TestRaycast - CycleRaycast</p>
        <p className='mt-2 text-xs text-gray-400'>
          Use <strong>Tab</strong> key or <strong>Scroll</strong> to cycle
          through objects under cursor. Press boxes to see console output.
        </p>
      </div>
    </div>
  );
};

export default TestRaycast;
