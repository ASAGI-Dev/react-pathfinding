import React, { useRef } from 'react';

import {
  Box,
  GizmoHelper,
  GizmoViewcube,
  GizmoViewport,
  OrbitControls,
  useHelper,
} from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import {
  Bloom,
  EffectComposer,
  ToneMapping,
} from '@react-three/postprocessing';
import {
  DirectionalLight,
  DirectionalLightHelper,
  HemisphereLight,
  HemisphereLightHelper,
} from 'three';

import Grid3F from './Grid3F';

const GizmoLight = () => {
  const dirLightRef = useRef<DirectionalLight | null>(null);

  useHelper(
    dirLightRef as React.RefObject<DirectionalLight>,
    DirectionalLightHelper,
    1,
    'blue',
  ); // size 1, color red

  return (
    <directionalLight
      castShadow
      position={[4, 4, 0]}
      intensity={1}
      ref={dirLightRef}
    />
  );
};

const GizmoHemisphere = () => {
  const hemLightRef = useRef<HemisphereLight | null>(null);

  useHelper(
    hemLightRef as React.RefObject<HemisphereLight>,
    HemisphereLightHelper,
    1,
    'red',
  );

  return (
    <hemisphereLight
      ref={hemLightRef}
      intensity={1.1}
      groundColor={'green'}
      color={'#939cef'}
      position={[-4.5, 1, -4.5]}
    />
  );
};

const Board3F: React.FC = () => {
  // const items = useMemo(() => {
  //   const boxes: React.ReactElement[] = [];

  //   console.log(boards);

  //   boards.map((row, i) => {
  //     row.map((_, j) => {
  //       const x = (j - 2 / 2 + 0.5) * 1.5;
  //       const z = (i - 2 / 2 + 0.5) * 1.5;

  //       const height = Math.random() * (2.5 - 0.5) + 0.5;
  //       const y = height / 2;

  //       boxes.push(
  //         <Box key={`${i}-${j}`} position={[x, y, z]} args={[1, height, 1]}>
  //           <meshStandardMaterial color={i % 2 === 2 ? 'hotpink' : 'orange'} />
  //         </Box>,
  //       );
  //     });
  //   });

  //   return boxes;
  // }, [boards]);

  return (
    <div className='relative flex h-[calc(100vh-20px)] max-h-screen w-[calc(100vw-20%)] min-w-96 flex-col gap-2 rounded-xl bg-blue-900 p-2'>
      <div className='relative h-full'>
        <Canvas
          camera={{
            position: [0, 10, 0],
            // position: [0, 0, 5],
          }}
          shadows
        >
          <OrbitControls
            enableRotate={false}
            // enableZoom={false}
            enablePan={false}
          />
          <EffectComposer>
            {/* 
              luminanceThreshold: how bright something needs to be to bloom
              0.0 = catches all emissive colors
              1.0 = only very bright pixels
              
              intensity: how strong the bloom effect is
              mipmapBlur: improves bloom quality
            */}
            <Bloom luminanceThreshold={0.45} intensity={1} mipmapBlur />
          </EffectComposer>
          <ambientLight intensity={0.8} />

          {/* <axesHelper args={[5]} position={[0, 10, 0]} /> */}

          {/* <GizmoHelper alignment='top-left' margin={[80, 80]}>
            <GizmoViewport
              axisColors={['red', 'green', 'blue']}
              labelColor='white'
            />
            <GizmoViewcube />
          </GizmoHelper> */}

          <GizmoHemisphere />
          <GizmoLight />

          <Box
            args={[25, 0.2, 25]}
            position={[0, -0.1, 0]}
            receiveShadow
            castShadow
          >
            <meshStandardMaterial color='#939cef' />
          </Box>

          <Grid3F
            size={{
              x: 24,
              y: 24,
            }}
          />

          {/* <Node3F args={[1, 0.2, 1]} position={[0, 0, 6]} /> */}
          {/* <Grid
            renderOrder={-1}
            position={[0, 0, 0]}
            sectionSize={1.5}
            cellSize={0}
            infiniteGrid
          /> */}
        </Canvas>
      </div>
    </div>
  );
};

export default Board3F;
