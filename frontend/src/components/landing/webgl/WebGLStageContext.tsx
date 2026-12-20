import React, { createContext, useContext, useEffect, useMemo, useRef } from "react";
import type { WebGLStageRegistry, WebGLStageSlotFactory } from "./heroStageMath";

export interface InternalSlotController {
  registerFactory: (factory: WebGLStageSlotFactory) => () => void;
  attachLiveStage: (
    registerFn: (factory: WebGLStageSlotFactory) => () => void,
    registry: WebGLStageRegistry
  ) => () => void;
  getRegistry: () => WebGLStageRegistry;
}

export const WebGLStageContext = createContext<InternalSlotController | null>(null);

/**
 * Lightweight Three-free provider allowing landing sections (e.g., Phase 3 Community Figure,
 * Phase 4 Photo Dissolve) to register scenes onto the lazily loaded SharedWebGLStage canvas.
 */
export function WebGLStageProvider({ children }: { children: React.ReactNode }) {
  const factoriesRef = useRef<Set<WebGLStageSlotFactory>>(new Set());
  const mountedCleanupsRef = useRef<Map<WebGLStageSlotFactory, () => void>>(new Map());
  const liveRegisterFnRef = useRef<((factory: WebGLStageSlotFactory) => () => void) | null>(null);
  const activeRegistryRef = useRef<WebGLStageRegistry | null>(null);

  const controller = useMemo<InternalSlotController>(
    () => ({
      registerFactory: (factory: WebGLStageSlotFactory) => {
        factoriesRef.current.add(factory);
        if (liveRegisterFnRef.current && !mountedCleanupsRef.current.has(factory)) {
          mountedCleanupsRef.current.set(factory, liveRegisterFnRef.current(factory));
        }
        return () => {
          factoriesRef.current.delete(factory);
          const cleanup = mountedCleanupsRef.current.get(factory);
          if (cleanup) {
            cleanup();
            mountedCleanupsRef.current.delete(factory);
          }
        };
      },
      attachLiveStage: (registerFn, registry) => {
        liveRegisterFnRef.current = registerFn;
        activeRegistryRef.current = registry;
        factoriesRef.current.forEach((factory) => {
          if (!mountedCleanupsRef.current.has(factory)) {
            mountedCleanupsRef.current.set(factory, registerFn(factory));
          }
        });
        return () => {
          if (liveRegisterFnRef.current === registerFn) {
            liveRegisterFnRef.current = null;
          }
          if (activeRegistryRef.current === registry) {
            activeRegistryRef.current = null;
          }
          mountedCleanupsRef.current.forEach((cleanup) => cleanup());
          mountedCleanupsRef.current.clear();
        };
      },
      getRegistry: () =>
        activeRegistryRef.current ?? {
          registerSlot: () => () => undefined,
          getVisibleSectionIds: () => [],
          isSlotVisible: () => false
        }
    }),
    []
  );

  return <WebGLStageContext.Provider value={controller}>{children}</WebGLStageContext.Provider>;
}

/**
 * Hook for Phase 3 & Phase 4 landing sections to access the shared WebGL slot registry.
 */
export function useWebGLStageRegistry(): WebGLStageRegistry | null {
  const ctx = useContext(WebGLStageContext);
  return ctx ? ctx.getRegistry() : null;
}

/**
 * Declarative hook to register an extra scene slot on the shared WebGL stage when mounted.
 */
export function useRegisterWebGLStageSlot(
  factory: WebGLStageSlotFactory | null | undefined,
  deps: React.DependencyList = []
) {
  const ctx = useContext(WebGLStageContext);
  useEffect(() => {
    if (!ctx || !factory) return;
    return ctx.registerFactory(factory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, ...deps]);
}
