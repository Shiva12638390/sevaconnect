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
      // Hold full sharp photo across 0..0.16 scroll so visitors clearly see the complete image before tiles shatter
      const dissolveP = clamped <= 0.16 ? 0 : Math.min(1, (clamped - 0.16) / 0.84);
      progressRef.current = dissolveP;
      slotRef.current?.setProgress(dissolveP);
      const formatted = dissolveP.toFixed(3);
      if (sectionEl.getAttribute("data-dissolve-progress") !== formatted) {
        sectionEl.setAttribute("data-dissolve-progress", formatted);
      }
      const photoOpacity = clamped <= 0.14 ? 1 : Math.max(0, Math.min(1, 1 - (clamped - 0.14) / 0.1));
      sectionEl.style.setProperty("--dissolve-img-opacity", photoOpacity.toFixed(3));
    };

    applyProgress(0);

    const trigger = ScrollTrigger.create({
      trigger: sectionEl,
      start: "top 80px",
      end: "bottom 96%",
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
