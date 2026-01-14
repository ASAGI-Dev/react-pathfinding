import React from 'react';

import { Box, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';

/**
 * TestBloom Component
 *
 * This is a minimal scene to test bloom with 3 colored cubes.
 * Use this to understand how bloom works before applying it to Node3F.
 *
 * Key Learning Points:
 * 1. meshBasicMaterial with emissive - simplest way to get bloom
 * 2. luminanceThreshold=0.0 - catches all emissive colors
 * 3. Minimal lighting - no competing lights
 * 4. toneMapped={false} - prevents tone mapping from darkening emissive
 */

const TestBloom: React.FC = () => {
  return (
    <div className='relative flex h-[calc(100vh-20px)] max-h-screen w-[calc(100vw-20%)] min-w-96 flex-col gap-2 rounded-xl bg-black p-2'>
      <div className='relative h-full'>
        <Canvas
          camera={{
            position: [0, 0, 5],
          }}
        >
          <OrbitControls enablePan={false} />

          {/* Post-processing with Bloom */}
          <EffectComposer>
            {/* 
              luminanceThreshold: how bright something needs to be to bloom
              0.0 = catches all emissive colors
              1.0 = only very bright pixels
              
              intensity: how strong the bloom effect is
              mipmapBlur: improves bloom quality
            */}
            <Bloom luminanceThreshold={0.0} intensity={2} mipmapBlur />
          </EffectComposer>

          {/* Minimal lighting - just one light */}
          <ambientLight intensity={0.5} />

          {/* RED CUBE - Left */}
          <Box position={[-2, 0, 0]} args={[1, 1, 1]}>
            {/* 
              meshBasicMaterial:
              - Does NOT respond to lights (always same brightness)
              - Perfect for bloom because emissive color is consistent
              - color: the base color
              - emissive: the glowing color (use bright colors!)
              - toneMapped={false}: prevents post-processing from darkening it
            */}
            <meshStandardMaterial
              color='#ff0000'
              emissive='#ff0000'
              toneMapped={false}
            />
          </Box>

          {/* GREEN CUBE - Center */}
          <Box position={[0, 0, 0]} args={[1, 1, 1]}>
            <meshStandardMaterial
              color='#00ff00'
              emissive='#00ff00'
              toneMapped={false}
            />
          </Box>

          {/* BLUE CUBE - Right */}
          <Box position={[2, 0, 0]} args={[1, 1, 1]}>
            <meshStandardMaterial
              color='#0000ff'
              emissive='#0000ff'
              toneMapped={false}
            />
          </Box>
        </Canvas>
      </div>

      {/* UI Info */}
      <div className='absolute bottom-4 left-4 rounded bg-black/50 p-4 text-sm text-white'>
        <p>TestBloom - Simple working example</p>
        <p className='mt-2 text-xs text-gray-400'>
          See colored bloom halos around the cubes. This is the baseline.
        </p>
      </div>
    </div>
  );
};

export default TestBloom;
