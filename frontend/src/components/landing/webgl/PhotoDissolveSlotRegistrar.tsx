import { useCallback, useEffect, useRef } from "react";
import { ScrollTrigger } from "../../../lib/gsap";
import { createPhotoDissolveSlot, type PhotoDissolveSlot } from "./PhotoDissolveScene";
import { useRegisterWebGLStageSlot } from "./WebGLStageContext";

/**
 * Lazily registers the Phase 4 Photo-to-Tile Dissolve slot onto SharedWebGLStage
 * and scrubs its dissolve progress smoothly via ScrollTrigger across #impact-showcase.
 */
export default function PhotoDissolveSlotRegistrar() {
  const slotRef = useRef<PhotoDissolveSlot | null>(null);
  const progressRef = useRef(0);

  const factory = useCallback((width: number, height: number, dpr: number) => {
    const slot = createPhotoDissolveSlot(width, height, dpr, {
      sectionIds: ["impact-showcase"],
      anchorElementId: "impact-showcase",
      priority: 7,
      initialProgress: progressRef.current
    });
    slotRef.current = slot;
    return slot;
  }, []);

  useRegisterWebGLStageSlot(factory, []);

  useEffect(() => {
    const sectionEl = document.getElementById("impact-showcase");
    if (!sectionEl) return;

    const applyProgress = (value: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
      progressRef.current = clamped;
      slotRef.current?.setProgress(clamped);
      const formatted = clamped.toFixed(3);
      if (sectionEl.getAttribute("data-dissolve-progress") !== formatted) {
        sectionEl.setAttribute("data-dissolve-progress", formatted);
      }
      // Keep sharp full-resolution field photo cleanly opaque up to 3%, then cross-fade into the 120x80 tiles by 11%
      const photoOpacity = clamped <= 0.03 ? 1 : Math.max(0, Math.min(1, 1 - (clamped - 0.03) / 0.08));
      sectionEl.style.setProperty("--dissolve-img-opacity", photoOpacity.toFixed(3));
    };

    applyProgress(0);

    const trigger = ScrollTrigger.create({
      trigger: sectionEl,
      start: "top 64px",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => applyProgress(self.progress),
      onRefresh: (self) => applyProgress(self.progress)
    });

    return () => {
      trigger.kill();
      slotRef.current = null;
    };
  }, []);

  return null;
}
