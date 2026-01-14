import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { animated, useSpring } from '@react-spring/three';
import { Box } from '@react-three/drei';
import { AnimatePresence, motion } from 'motion/react';
import type { Mesh } from 'three';

import { BoardNodeAction, BoardNodeState } from '../Board/type';

import { Grid3FContext } from './Grid3F';

interface GridProps {
  args?: Tuple<number, 3>;
  position: Tuple<number, 3>;
  state: (typeof BoardNodeState)[keyof typeof BoardNodeState];
}

const Node3F: React.FC<GridProps> = ({ args = [1, 1, 1], position, state }) => {
  const { isMouseDown } = useContext(Grid3FContext);

  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isTouched, setIsTouched] = useState<boolean>(false);
  const [nodeState, setNodeState] = useState<typeof state>(state);

  const nodeRef = useRef<Mesh>(null);
  const nodeWallRef = useRef<Mesh>(null);

  const pos: Tuple<number, 3> = useMemo(() => {
    const [, y] = args;
    const posY = y / 2;
    return [position[0], posY, position[2]];
  }, [args, position]);

  const getArgsWall: Tuple<number, 3> = useMemo(() => {
    const height: number = Math.random() * (0.85 - 0.1) + 0.1;
    return [args[0], height, args[2]];
  }, [args, nodeState]);

  const handleOnClick = useCallback(
    (type: (typeof BoardNodeAction)[keyof typeof BoardNodeAction]): void => {
      const createWall = () => {
        if (nodeState === BoardNodeState.Default) {
          setNodeState(BoardNodeState.Wall);
          return;
        }
      };
      const removeWall = () => {
        if (nodeState === BoardNodeState.Wall) {
          setNodeState(BoardNodeState.Default);
          return;
        }
      };
      if (type === BoardNodeAction.Create) {
        createWall();
        return;
      }
      if (type === BoardNodeAction.Delete) {
        removeWall();
        return;
      }
      if (type === BoardNodeAction.CreateDelete) {
        createWall();
        removeWall();
        return;
      }
    },
    [nodeState],
  );

  const handleOnMouseEnter = useCallback(
    (type: (typeof BoardNodeAction)[keyof typeof BoardNodeAction]): void => {
      // if (!nodeRef.current) return;
      if (
        !isTouched &&
        isMouseDown === 0 &&
        (type === BoardNodeAction.CreateDelete ||
          type === BoardNodeAction.Create)
      ) {
        setIsTouched(true);
        handleOnClick(BoardNodeAction.Create);
        return;
      }
      if (
        !isTouched &&
        isMouseDown === 2 &&
        (type === BoardNodeAction.CreateDelete ||
          type === BoardNodeAction.Delete)
      ) {
        setIsTouched(true);
        handleOnClick(BoardNodeAction.Delete);
        return;
      }
      setIsHovered(true);
    },
    [isTouched, isMouseDown, nodeState],
  );

  const handleOnMouseLeave = useCallback(() => {
    setIsHovered(false);
  }, []);

  useEffect(() => {
    if (isTouched && !isMouseDown) {
      setIsTouched(false);
    }
  }, [isTouched, isMouseDown]);

  const AnimatedWall = animated(Box);

  const wallSpring = useSpring({
    from: {
      position: [
        position[0],
        getArgsWall[1] / 2 + args[1] + 1.2,
        position[2],
      ] as Tuple<number, 3>,
      scale: [0, 0, 0] as Tuple<number, 3>,
    },
    to: {
      position: [
        position[0],
        getArgsWall[1] / 2 + args[1] - args[1],
        position[2],
      ],
      scale: getArgsWall,
    },
    config: { mass: 4, tension: 1200, friction: 80 },
  });

  return (
    <>
      {nodeState !== BoardNodeState.Wall && (
        <Box
          ref={nodeRef}
          args={args}
          position={pos}
          onPointerEnter={() =>
            handleOnMouseEnter(BoardNodeAction.CreateDelete)
          }
          onPointerLeave={handleOnMouseLeave}
          onPointerDown={(event) => {
            setIsHovered(false);
            if (event.button === 0) {
              handleOnClick(BoardNodeAction.Create);
            }
            if (event.button === 2) {
              handleOnClick(BoardNodeAction.Delete);
            }
          }}
          receiveShadow
          castShadow
        >
          {nodeState === BoardNodeState.Default && isHovered && (
            <meshStandardMaterial
              color={'indigo'}
              emissive={'indigo'}
              emissiveIntensity={5}
              toneMapped={false}
            />
          )}
          {nodeState === BoardNodeState.Start && (
            <meshStandardMaterial
              color={'#4455eb'}
              emissive={'#4455eb'}
              emissiveIntensity={2}
              toneMapped={false}
            />
          )}
          {nodeState === BoardNodeState.Default && (
            <meshStandardMaterial
              color={'#e6e6e6'}
              emissive={'#e6e6e6'}
              emissiveIntensity={0.15}
              toneMapped={false}
            />
          )}
          {/* {nodeState === BoardNodeState.Wall && (
            <meshStandardMaterial
              color={'#eb4444'}
              emissive={'#eb4444'}
              emissiveIntensity={2}
              toneMapped={false}
            />
          )} */}
          {nodeState === BoardNodeState.End && (
            <meshStandardMaterial
              color={'#24c829'}
              emissive={'#24c829'}
              emissiveIntensity={2}
              toneMapped={false}
            />
          )}
        </Box>
      )}
      {nodeState === BoardNodeState.Wall && (
        <AnimatedWall
          // ref={nodeWallRef}
          args={wallSpring.scale}
          // args={getArgsWall}
          position={wallSpring.position}
          // position={[
          //   position[0],
          //   getArgsWall[1] / 2 + args[1] + 0.1,
          //   position[2],
          // ]}
          onPointerEnter={() => handleOnMouseEnter(BoardNodeAction.Delete)}
          onPointerDown={(event) => {
            if (event.button === 2) {
              handleOnClick(BoardNodeAction.Delete);
            }
          }}
          receiveShadow
          castShadow
        >
          <meshStandardMaterial
            color={'red'}
            emissive={'red'}
            // emissiveIntensity={2.1}
            // toneMapped={false}
            roughness={0.7}
            metalness={0.1}
          />
        </AnimatedWall>
      )}
    </>
  );
};

export default Node3F;
