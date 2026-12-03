/** Reports whether a mounted surface is the active tab in the foreground window. */
export type SurfaceActivity = (notify: (active: boolean) => void) => () => void;
