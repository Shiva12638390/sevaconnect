import { useCallback, useEffect, useRef } from "react";
import { ScrollTrigger } from "../../../lib/gsap";
import { createPhotoDissolveSlot, type PhotoDissolveSlot } from "./PhotoDissolveScene";
import { PHOTO_DEFAULT_IMAGE_URL } from "./photoDissolveMath";
import { useRegisterWebGLStageSlot } from "./WebGLStageContext";

export interface PhotoDissolveSlotRegistrarProps {
  id?: string;
  sectionId?: string;
  imageUrl?: string;
  priority?: number;
}

/**
 * Lazily registers a Photo-to-Tile Dissolve slot onto SharedWebGLStage
 * and scrubs its dissolve progress smoothly via ScrollTrigger across the section.
 */
export default function PhotoDissolveSlotRegistrar({
  id = "photo-dissolve",
  sectionId = "impact-showcase",
  imageUrl = PHOTO_DEFAULT_IMAGE_URL,
  priority = 7
}: PhotoDissolveSlotRegistrarProps = {}) {
  const slotRef = useRef<PhotoDissolveSlot | null>(null);
  const progressRef = useRef(0);

  const factory = useCallback(
    (width: number, height: number, dpr: number) => {
      const slot = createPhotoDissolveSlot(width, height, dpr, {
        id,
        sectionIds: [sectionId],
        anchorElementId: sectionId,
        imageUrl,
        priority,
        initialProgress: progressRef.current
      });
      slotRef.current = slot;
      return slot;
    },
    [id, sectionId, imageUrl, priority]
  );

  useRegisterWebGLStageSlot(factory, [id, sectionId, imageUrl, priority]);

  useEffect(() => {
    const sectionEl = document.getElementById(sectionId);
    if (!sectionEl) return;

    const applyProgress = (value: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
      // Hold full sharp photo across 0..0.18 scroll so visitors clearly see the complete image before tiles shatter
      const dissolveP = clamped <= 0.18 ? 0 : Math.min(1, (clamped - 0.18) / 0.82);
      progressRef.current = dissolveP;
      slotRef.current?.setProgress(dissolveP);
      const formatted = dissolveP.toFixed(3);
      if (sectionEl.getAttribute("data-dissolve-progress") !== formatted) {
        sectionEl.setAttribute("data-dissolve-progress", formatted);
      }
      const photoOpacity = clamped <= 0.16 ? 1 : Math.max(0, Math.min(1, 1 - (clamped - 0.16) / 0.1));
      sectionEl.style.setProperty("--dissolve-img-opacity", photoOpacity.toFixed(3));
    };

    applyProgress(0);

    const trigger = ScrollTrigger.create({
      trigger: sectionEl,
      start: "top 80px",
      end: "bottom 94%",
      scrub: true,
      onUpdate: (self) => applyProgress(self.progress),
      onRefresh: (self) => applyProgress(self.progress)
    });

    return () => {
      trigger.kill();
      slotRef.current = null;
    };
  }, [sectionId]);

  return null;
}
