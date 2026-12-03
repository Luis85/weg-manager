import { inject, type InjectionKey } from "vue";

export const areaHintSurfaceKey: InjectionKey<{
  readonly id: symbol;
  readonly markUsed: () => void;
}> = Symbol("weg-manager/area-hint-surface");

const areaHintSurface = () => {
  const surface = inject(areaHintSurfaceKey);
  if (surface === undefined) throw new Error("Missing area hint surface");
  return surface;
};

export const useAreaHintSurface = (): symbol => areaHintSurface().id;
export const useMarkAreaHintSurfaceUsed = (): (() => void) => areaHintSurface().markUsed;
