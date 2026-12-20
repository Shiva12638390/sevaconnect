import { useCallback } from "react";
import { createCommunityFigureSlot } from "./CommunityFigureScene";
import { useRegisterWebGLStageSlot } from "./WebGLStageContext";

/**
 * Lazily registers the Phase 3 Community Figure scene slot onto the single shared WebGL canvas.
 * Renders null; keeps Three.js scene modules strictly outside the main LandingPage bundle.
 */
export default function CommunityFigureSlotRegistrar() {
  const factory = useCallback(
    (width: number, height: number, dpr: number) =>
      createCommunityFigureSlot(width, height, dpr, {
        sectionIds: ["who-we-are"],
        priority: 6
      }),
    []
  );

  useRegisterWebGLStageSlot(factory, []);
  return null;
}
