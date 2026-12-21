import { useCallback, useEffect, useRef } from "react";
import { ScrollTrigger } from "../../../lib/gsap";
import { createPhotoDissolveSlot, type PhotoDissolveSlot } from "./PhotoDissolveScene";
import { PHOTO_DEFAULT_IMAGE_URL } from "./photoDissolveMath";
import { useRegisterWebGLStageSlot } from "./WebGLStageContext";

export interface PhotoDissolveSlotRegistrarProps {
  id?: string;
  sectionId?: string;
  imageUrl?: string;
  imageUrls?: readonly string[];
  priority?: number;
  onSlideChange?: (index: number) => void;
}

/**
 * Registers ONE GPU-instanced Photo-to-Tile Dissolve slot onto SharedWebGLStage.
 * When `imageUrls` has multiple photos, continuous scroll across `sectionId`
 * plays them back-to-back in one section:
 *   Photo 1 sharp -> dissolves -> Photo 2 sharp -> dissolves -> Photo 3 sharp -> dissolves
 * Scrolling back reverses every transition identically.
 */
export default function PhotoDissolveSlotRegistrar({
  id = "photo-dissolve",
  sectionId = "impact-showcase",
  imageUrl = PHOTO_DEFAULT_IMAGE_URL,
  imageUrls,
  priority = 7,
  onSlideChange
}: PhotoDissolveSlotRegistrarProps = {}) {
  const slotRef = useRef<PhotoDissolveSlot | null>(null);
  const progressRef = useRef(0);
  const activeSlideRef = useRef(0);
  const onSlideChangeRef = useRef(onSlideChange);
  onSlideChangeRef.current = onSlideChange;

  const resolvedUrls = imageUrls && imageUrls.length > 0 ? imageUrls : [imageUrl];

  const factory = useCallback(
    (width: number, height: number, dpr: number) => {
      const slot = createPhotoDissolveSlot(width, height, dpr, {
        id,
        sectionIds: [sectionId],
        anchorElementId: sectionId,
        imageUrls: resolvedUrls,
        priority,
        initialProgress: progressRef.current
      });
      slot.setImageIndex(activeSlideRef.current);
      slotRef.current = slot;
      return slot;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, sectionId, priority, resolvedUrls.join("|")]
  );

  useRegisterWebGLStageSlot(factory, [id, sectionId, priority, resolvedUrls.join("|")]);

  useEffect(() => {
    const sectionEl = document.getElementById(sectionId);
    if (!sectionEl) return;

    const totalSlides = Math.max(1, resolvedUrls.length);

    const applyProgress = (value: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
      const scaled = clamped * totalSlides;
      const slideIdx = Math.min(totalSlides - 1, Math.floor(scaled >= totalSlides ? totalSlides - 0.0001 : scaled));
      const localP = clamped >= 1 ? 1 : scaled - slideIdx;

      // Within each photo slice:
      //  0.00 -> 0.24: hold complete sharp photograph clearly
      //  0.24 -> 0.96: scatter tiles smoothly out and clear before next photo appears
      //  0.96 -> 1.00: brief clear handoff
      const dissolveP =
        localP <= 0.24 ? 0 : Math.min(1, (localP - 0.24) / 0.72);
      const photoOpacity =
        localP <= 0.22 ? 1 : Math.max(0, Math.min(1, 1 - (localP - 0.22) / 0.1));

      if (slideIdx !== activeSlideRef.current) {
        activeSlideRef.current = slideIdx;
        slotRef.current?.setImageIndex(slideIdx);
        onSlideChangeRef.current?.(slideIdx);
        window.dispatchEvent(
          new CustomEvent("sevaconnect:showcase-slide", { detail: { index: slideIdx } })
        );
      }

      progressRef.current = dissolveP;
      slotRef.current?.setImageIndex(slideIdx);
      slotRef.current?.setProgress(dissolveP);

      const formatted = dissolveP.toFixed(3);
      if (sectionEl.getAttribute("data-dissolve-progress") !== formatted) {
        sectionEl.setAttribute("data-dissolve-progress", formatted);
      }
      const slideAttr = String(slideIdx);
      if (sectionEl.getAttribute("data-dissolve-slide") !== slideAttr) {
        sectionEl.setAttribute("data-dissolve-slide", slideAttr);
      }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, resolvedUrls.join("|")]);

  return null;
}
