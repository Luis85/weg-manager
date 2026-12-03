/** Reports tab activation and native pointer interaction in the owning window. */
export type SurfaceActivity = (
  notify: (active: boolean) => void,
  markUsed: () => void,
) => () => void;
