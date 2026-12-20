import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GripHorizontal } from "lucide-react";
import { Draggable, gsap } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export interface VoiceStory {
  id: string;
  chapter: string;
  quote: string;
  author: string;
  role: string;
  metric: string;
}

const STORIES: VoiceStory[] = [
  {
    id: "bengaluru",
    chapter: "Bengaluru Lakes Trust",
    quote:
      "Signed single-use QR passes eliminated manual attendance queues so volunteers start lake restoration within two minutes of arriving.",
    author: "Ananya Deshmukh",
    role: "Field Director, Bengaluru",
    metric: "4,820 hrs audited"
  },
  {
    id: "mysuru",
    chapter: "AshaKiran Literacy Net",
    quote:
      "Zero double-booked shifts and bilingual Kannada + Hindi impact certificates turned corporate weekend mentoring into a dependable program.",
    author: "Raghavendra Rao",
    role: "Program Lead, Mysuru",
    metric: "2,190 hrs audited"
  },
  {
    id: "kochi",
    chapter: "Coastal Relief Collective",
    quote:
      "Offline QR scanning with cached verification kept emergency kit staging moving smoothly even when depot networks dropped out.",
    author: "Meera Nair",
    role: "Coordinator, Kochi",
    metric: "6,410 hrs audited"
  },
  {
    id: "chennai",
    chapter: "Swasthya Mitra Clinics",
    quote:
      "Every medical drive check-in records real GPS geofence coordinates and IST windows, giving grant donors transparent proof.",
    author: "Karthik Subramanian",
    role: "Operations Head, Chennai",
    metric: "3,750 hrs audited"
  },
  {
    id: "pune",
    chapter: "SevaConnect Campus Chapter",
    quote:
      "Student volunteers find drives within a 5 km radius, track open slots in real time, and download official verified hours right after sign-out.",
    author: "Zoya Khan",
    role: "Student Lead, Pune",
    metric: "1,940 hrs audited"
  }
];

/**
 * Draggable horizontal testimonial carousel with momentum inertia,
 * keyboard navigation controls, and a live progress bar.
 */
export function VoicesCarousel() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggableRef = useRef<Draggable | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [progress, setProgress] = useState(0);

  const computeBounds = useCallback(() => {
    const vp = viewportRef.current;
    const tr = trackRef.current;
    if (!vp || !tr) return { minX: 0, maxX: 0 };
    const overflow = Math.max(0, tr.scrollWidth - vp.clientWidth);
    return { minX: -overflow, maxX: 0 };
  }, []);

  const syncProgress = useCallback(() => {
    const tr = trackRef.current;
    if (!tr) return;
    const { minX } = computeBounds();
    if (minX >= 0) {
      setProgress(1);
      return;
    }
    const x = Number(gsap.getProperty(tr, "x")) || 0;
    const pct = Math.min(1, Math.max(0, x / minX));
    setProgress(pct);
  }, [computeBounds]);

  useEffect(() => {
    const vp = viewportRef.current;
    const tr = trackRef.current;
    if (!vp || !tr || reducedMotion) return;

    const bounds = computeBounds();
    const instances = Draggable.create(tr, {
      type: "x",
      bounds,
      edgeResistance: 0.72,
      inertia: true,
      dragClickables: false,
      allowNativeTouchScrolling: true,
      onDrag: syncProgress,
      onThrowUpdate: syncProgress,
      onThrowComplete: syncProgress
    });

    draggableRef.current = instances[0] ?? null;

    const onResize = () => {
      const next = computeBounds();
      draggableRef.current?.applyBounds(next);
      syncProgress();
    };
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      window.removeEventListener("resize", onResize);
      draggableRef.current?.kill();
      draggableRef.current = null;
    };
  }, [computeBounds, reducedMotion, syncProgress]);

  const stepSlide = (dir: -1 | 1) => {
    const tr = trackRef.current;
    const vp = viewportRef.current;
    if (!tr || !vp) return;
    const { minX, maxX } = computeBounds();
    const step = Math.min(420, vp.clientWidth * 0.8);
    const current = Number(gsap.getProperty(tr, "x")) || 0;
    const target = Math.max(minX, Math.min(maxX, current - dir * step));
    gsap.to(tr, {
      x: target,
      duration: reducedMotion ? 0 : 0.55,
      ease: "sevaOut",
      onUpdate: syncProgress,
      onComplete: () => {
        draggableRef.current?.update();
        syncProgress();
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-[#9CA8AA]">
          <GripHorizontal className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />
          <span>Drag or step horizontally across verified stories</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous testimonials"
            onClick={() => stepSlide(-1)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#11171A] text-[#F5F7F7] transition hover:border-[#3FBFAD] hover:text-[#3FBFAD] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next testimonials"
            onClick={() => stepSlide(1)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#11171A] text-[#F5F7F7] transition hover:border-[#F28C28] hover:text-[#F28C28] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div ref={viewportRef} data-cursor="Drag" className="overflow-hidden cursor-grab active:cursor-grabbing">
        <div ref={trackRef} className="flex w-max gap-6 pr-6">
          {STORIES.map((story, idx) => (
            <article
              key={story.id}
              className="flex w-[min(84vw,420px)] shrink-0 flex-col justify-between rounded-3xl border border-white/15 bg-[#11171A] p-6 sm:p-8"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold uppercase tracking-[0.08em] text-[#3FBFAD]">
                    0{idx + 1} · {story.chapter}
                  </span>
                </div>
                <blockquote className="text-lg font-medium leading-relaxed text-[#F5F7F7]">
                  &ldquo;{story.quote}&rdquo;
                </blockquote>
              </div>

              <div className="mt-8 flex items-end justify-between border-t border-white/10 pt-4">
                <div>
                  <div className="font-bold text-[#F5F7F7]">{story.author}</div>
                  <div className="text-sm text-[#9CA8AA]">{story.role}</div>
                </div>
                <span className="rounded-full border border-[#F28C28]/40 bg-[#F28C28]/10 px-3 py-1 text-sm font-semibold text-[#F28C28]">
                  {story.metric}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Carousel progress track */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full origin-left bg-gradient-to-r from-[#3FBFAD] to-[#F28C28] transition-transform duration-150"
          style={{ transform: `scaleX(${Math.max(0.14, progress).toFixed(3)})` }}
        />
      </div>
    </div>
  );
}
