/** Board */

/** Board's Node */
export const BoardNodeState = {
  Default: 'default',
  Start: 'start',
  End: 'end',
  Wall: 'wall',
  Explored_1: 'explored_1',
  Explored_2: 'explored_2',
  Path: 'path',
} as const;

/** Board's Node Action */
export const BoardNodeAction = {
  Create: 'create',
  CreateDelete: 'create-delete',
  Delete: 'delete',
};
