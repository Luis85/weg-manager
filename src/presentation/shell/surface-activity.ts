import { inject, type InjectionKey, type ShallowRef } from "vue";

/** Reports tab activation, native pointer interaction and migration between windows. */
export type SurfaceActivity = (
  notify: (active: boolean) => void,
  markUsed: () => void,
  ownerChanged: (owner: Window | null) => void,
) => () => void;

export const surfaceWindowKey: InjectionKey<Readonly<ShallowRef<Window | null>>> = Symbol(
  "weg-manager/surface-window",
);

export const useSurfaceWindow = () => {
  const owner = inject(surfaceWindowKey);
  if (owner === undefined) throw new Error("Missing surface window");
  return owner;
};
