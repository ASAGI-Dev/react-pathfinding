import React, { useRef } from 'react';

import type { Overwrite } from '@react-spring/three';
import { useHelper } from '@react-three/drei';
import type {
  EventHandlers,
  InstanceProps,
  MathProps,
  ReactProps,
} from '@react-three/fiber';
import { DirectionalLight, DirectionalLightHelper } from 'three';

export interface GizmoDiLightProps extends Overwrite<
  Partial<
    Overwrite<
      DirectionalLight,
      MathProps<DirectionalLight> &
        ReactProps<DirectionalLight> &
        Partial<EventHandlers>
    >
  >,
  Omit<InstanceProps<DirectionalLight, typeof DirectionalLight>, 'object'>
> {
  gizmoColor?: string;
}

const GizmoDiLight: React.FC<GizmoDiLightProps> = ({
  gizmoColor,
  ...props
}) => {
  const ref = useRef<DirectionalLight>(null);

  useHelper(
    ref as React.RefObject<DirectionalLight>,
    DirectionalLightHelper,
    1,
    gizmoColor,
  );

  return <directionalLight ref={ref} {...props} />;
};

export default GizmoDiLight;
