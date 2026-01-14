import React, { useRef } from 'react';

import { Box, OrbitControls, useHelper } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { DirectionalLight, DirectionalLightHelper } from 'three';

/**
 * TestHemisphere Component
 *
 * Demonstrates hemisphere lighting with gradient effects on walls.
 * Shows how ground/sky colors create natural lighting gradients.
 */

const DiLight = () => {
  const ref = useRef<DirectionalLight | null>(null);

  useHelper(
    ref as React.RefObject<DirectionalLight>,
    DirectionalLightHelper,
    1,
    'red',
  );

  return (
    <directionalLight
      ref={ref}
      position={[1, 5, 5]}
      intensity={0.8}
      castShadow
      shadow-mapSize-width={1024}
      shadow-mapSize-height={1024}
    />
  );
};

const TestHemisphere: React.FC = () => {
  return (
    <div className='relative flex h-[calc(100vh-20px)] max-h-screen w-[calc(100vw-20%)] min-w-96 flex-col gap-2 rounded-xl bg-black p-2'>
      <div className='relative h-full'>
        <Canvas
          camera={{
            position: [0, 3, 5],
          }}
          shadows
        >
          <OrbitControls enablePan={false} />

          {/* Post-processing */}
          <EffectComposer>
            <Bloom luminanceThreshold={0.3} intensity={0.5} mipmapBlur />
          </EffectComposer>

          {/* Hemisphere Light - Creates natural sky/ground gradient */}
          <hemisphereLight
            color='#87CEEB' // Light blue sky
            groundColor='#228B22' // Forest green ground
            intensity={1.2}
            position={[0, 10, 0]} // High above scene
          />

          {/* Optional directional light for shadows */}
          <DiLight />

          {/* Ground plane */}
          <Box args={[10, 0.2, 10]} position={[0, -0.1, 0]} receiveShadow>
            <meshStandardMaterial color='#8B4513' />
          </Box>

          {/* Short cube - should be darker on bottom */}
          <Box
            args={[1, 1, 1]}
            position={[-2, 0.5, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color='#FF6B6B'
              emissive='#FF6B6B'
              // No emissive - allows lighting to affect appearance
            />
          </Box>

          {/* Tall wall - should show clear gradient from green to blue */}
          <Box args={[1, 3, 1]} position={[0, 1.5, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color='#4ECDC4'
              emissive='#4ECDC4'
              // No emissive - lighting creates natural shading
            />
          </Box>

          {/* Very tall tower - dramatic gradient effect */}
          <Box args={[1, 5, 1]} position={[2, 2.5, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color='#45B7D1'
              emissive='#45B7D1'
              // No emissive - shows full lighting response
            />
          </Box>
        </Canvas>
      </div>

      {/* UI Info */}
      <div className='absolute bottom-4 left-4 rounded bg-black/50 p-4 text-sm text-white'>
        <p>TestHemisphere - Lighting gradients</p>
        <p className='mt-2 text-xs text-gray-400'>
          Notice how taller objects show gradient from ground green to sky blue.
          Shorter objects are more uniformly lit.
        </p>
      </div>
    </div>
  );
};

export default TestHemisphere;
