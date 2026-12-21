import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface MorphChapterSlide {
  id: string;
  indexLabel: string;
  chapter: string;
  cause: string;
  title: string;
  telemetry: string;
  summary: string;
  ctaLabel: string;
  ctaHref: string;
  palette: {
    bgTop: string;
    bgBottom: string;
    primary: string;
    secondary: string;
    accent: string;
    inkMuted: string;
  };
  pattern: "catchment" | "canopy" | "clinic" | "relief";
}

const CHAPTER_SLIDES: MorphChapterSlide[] = [
  {
    id: "bellandur-catchment",
    indexLabel: "01",
    chapter: "Bengaluru Chapter",
    cause: "Environment",
    title: "Bellandur Catchment & Sapling Grid",
    telemetry: "68 / 80 Volunteers · Check-in radius",
    summary: "Shoreline native buffer planting with GPS-locked ward attendance and sapling geotags.",
    ctaLabel: "Inspect Chapter Map",
    ctaHref: "/nearby",
    palette: {
      bgTop: "#05191d",
      bgBottom: "#092d2c",
      primary: "#2dd4bf",
      secondary: "#14b8a6",
      accent: "#fb923c",
      inkMuted: "rgba(153, 246, 228, 0.2)"
    },
    pattern: "catchment"
  },
  {
    id: "ashakiran-stem",
    indexLabel: "02",
    chapter: "Pune Chapter",
    cause: "Education",
    title: "AshaKiran Evening STEM Hubs",
    telemetry: "34 / 40 Mentors · Open shifts",
    summary: "Small-group STEM mentorship across neighborhood classrooms with Marathi & Hindi packs.",
    ctaLabel: "Explore Pune Drives",
    ctaHref: "/events",
    palette: {
      bgTop: "#121329",
      bgBottom: "#1d1b3f",
      primary: "#fb923c",
      secondary: "#38bdf8",
      accent: "#2dd4bf",
      inkMuted: "rgba(251, 146, 60, 0.2)"
    },
    pattern: "canopy"
  },
  {
    id: "swasthya-vision",
    indexLabel: "03",
    chapter: "Chennai Chapter",
    cause: "Healthcare",
    title: "Swasthya Mobile Vision Triage",
    telemetry: "46 / 50 Volunteers · QR check-in",
    summary: "Community eye screening stations powered by single-use QR badges and instant triage intake.",
    ctaLabel: "Open Screening Drives",
    ctaHref: "/nearby",
    palette: {
      bgTop: "#17111e",
      bgBottom: "#251427",
      primary: "#fb7185",
      secondary: "#22d3ee",
      accent: "#fb923c",
      inkMuted: "rgba(251, 113, 133, 0.2)"
    },
    pattern: "clinic"
  },
  {
    id: "nagarsahayak-depot",
    indexLabel: "04",
    chapter: "Kochi Chapter",
    cause: "Disaster Relief",
    title: "NagarSahayak Relief Kit Depot",
    telemetry: "92 / 100 Crew · Scheduled shifts",
    summary: "Rapid monsoon readiness logistics coordinated through 100-meter depot geofences and roll calls.",
    ctaLabel: "View Relief Roster",
    ctaHref: "/events",
    palette: {
      bgTop: "#061722",
      bgBottom: "#0a2a38",
      primary: "#22d3ee",
      secondary: "#34d399",
      accent: "#f97316",
      inkMuted: "rgba(34, 211, 238, 0.2)"
    },
    pattern: "relief"
  }
];

function paintSlideToBuffer(
  canvas: HTMLCanvasElement,
  slide: MorphChapterSlide,
  width: number,
  height: number,
  timePhase: number,
  pointerX: number,
  pointerY: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx || width <= 0 || height <= 0) return;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const { palette } = slide;
  const pxOffset = (pointerX - 0.5) * 26;
  const pyOffset = (pointerY - 0.5) * 18;

  // 1. Deep atmospheric base gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Ambient off-center radial glow following pointer subtly
  const glowX = width * (0.64 + (pointerX - 0.5) * 0.16);
  const glowY = height * (0.36 + (pointerY - 0.5) * 0.14);
  const glow = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, Math.max(width, height) * 0.58);
  glow.addColorStop(0, `${palette.primary}38`);
  glow.addColorStop(0.45, `${palette.accent}1a`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 3. Architectural 6-column hairline coordinate grid
  ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
  ctx.lineWidth = 1;
  const cols = 6;
  for (let c = 1; c < cols; c++) {
    const x = Math.round((width / cols) * c) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  const rows = 4;
  for (let r = 1; r < rows; r++) {
    const y = Math.round((height / rows) * r) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 4. Layered topographic contour strata (unique per chapter, zero spheres)
  const ribbonCount = 9;
  for (let layer = 0; layer < ribbonCount; layer++) {
    const ratio = layer / (ribbonCount - 1);
    const baseY = height * (0.24 + ratio * 0.62) + pyOffset * (0.25 + ratio * 0.45);
    const amp = (18 + layer * 4.5) * (height / 500);
    const freq =
      slide.pattern === "catchment"
        ? 0.0085 + layer * 0.0008
        : slide.pattern === "canopy"
          ? 0.011 + layer * 0.0007
          : slide.pattern === "clinic"
            ? 0.0135 + layer * 0.0009
            : 0.0095 + layer * 0.001;

    ctx.beginPath();
    for (let x = -20; x <= width + 20; x += 14) {
      const waveA = Math.sin(x * freq + timePhase * 0.9 + layer * 0.72) * amp;
      const waveB =
        slide.pattern === "clinic"
          ? Math.exp(-Math.pow(((x / width - 0.56) * 5.2), 2)) * Math.sin(x * 0.055) * 32
          : Math.cos(x * freq * 0.55 - timePhase * 0.6 + layer) * (amp * 0.55);
      const y = baseY + waveA + waveB;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.strokeStyle =
      layer % 3 === 0
        ? `${palette.accent}70`
        : layer % 2 === 0
          ? `${palette.primary}90`
          : `${palette.secondary}66`;
    ctx.lineWidth = layer === 3 || layer === 6 ? 2.2 : 1.15;
    ctx.stroke();
  }

  // 5. Chapter geometric field markers & radar beacons on right focal quadrant
  const anchorX = width * 0.74 + pxOffset * 0.85;
  const anchorY = height * 0.42 + pyOffset * 0.85;
  const beaconRadii = [34, 68, 108, 154];
  for (let i = 0; i < beaconRadii.length; i++) {
    const r = beaconRadii[i] * (width < 640 ? 0.7 : 1);
    ctx.beginPath();
    ctx.setLineDash(i % 2 === 1 ? [6, 6] : []);
    ctx.arc(anchorX, anchorY, r, 0, Math.PI * 2);
    ctx.strokeStyle = i === 1 ? `${palette.accent}66` : palette.inkMuted;
    ctx.lineWidth = i === 0 ? 1.8 : 1;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Connected field hub nodes across the landscape
  const nodeOffsets: Array<[number, number, boolean]> = [
    [0.24, 0.34, false],
    [0.42, 0.48, true],
    [0.58, 0.3, false],
    [0.74, 0.42, true],
    [0.84, 0.62, false]
  ];
  ctx.beginPath();
  for (let i = 0; i < nodeOffsets.length - 1; i++) {
    const [ax, ay] = nodeOffsets[i];
    const [bx, by] = nodeOffsets[i + 1];
    ctx.moveTo(ax * width + pxOffset * 0.5, ay * height + pyOffset * 0.5);
    ctx.lineTo(bx * width + pxOffset * 0.5, by * height + pyOffset * 0.5);
  }
  ctx.strokeStyle = `${palette.primary}55`;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  for (let i = 0; i < nodeOffsets.length; i++) {
    const [nx, ny, isAccent] = nodeOffsets[i];
    const x = nx * width + pxOffset * 0.5;
    const y = ny * height + pyOffset * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, isAccent ? 5.5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = isAccent ? palette.accent : palette.primary;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, isAccent ? 12 : 8, 0, Math.PI * 2);
    ctx.strokeStyle = isAccent ? `${palette.accent}66` : `${palette.primary}44`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 6. Subtle large typographic index watermark top-right-center
  ctx.save();
  ctx.font = `800 ${Math.round(Math.min(width * 0.2, 168))}px "Bricolage Grotesque", system-ui, sans-serif`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(slide.indexLabel, width - 28, 22);
  ctx.restore();

  // 7. Soft vignette for crisp foreground pill legibility
  const vignette = ctx.createLinearGradient(0, height * 0.45, 0, height);
  vignette.addColorStop(0, "rgba(4, 13, 16, 0)");
  vignette.addColorStop(1, "rgba(4, 13, 16, 0.78)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, height * 0.45, width, height * 0.55);
}

/**
 * Sencruzo-inspired interactive HTML5 `<canvas>` Morph Carousel showcasing SevaConnect
 * regional chapters with smooth wave/pixel cross-dissolve transitions, prev/next controls,
 * animated pill dots, and a bottom-left floating title pill.
 */
export function MorphDriveSlider() {
  const reducedMotion = usePrefersReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeIdx, setActiveIdx] = useState(0);
  const activeIdxRef = useRef(0);
  const touchStartXRef = useRef<number | null>(null);

  const transitionRef = useRef({
    fromIdx: 0,
    toIdx: 0,
    progress: 1,
    active: false,
    startTime: 0,
    direction: 1 as 1 | -1
  });

  const pointerRef = useRef({
    tx: 0.5,
    ty: 0.5,
    x: 0.5,
    y: 0.5
  });

  const bufferARef = useRef<HTMLCanvasElement | null>(null);
  const bufferBRef = useRef<HTMLCanvasElement | null>(null);
  const redrawRef = useRef<(() => void) | null>(null);

  const goToSlide = useCallback(
    (nextRaw: number, dirHint?: 1 | -1) => {
      const total = CHAPTER_SLIDES.length;
      const target = ((nextRaw % total) + total) % total;
      const current = activeIdxRef.current;
      if (target === current) return;

      const direction: 1 | -1 =
        dirHint ?? (target > current || (current === total - 1 && target === 0) ? 1 : -1);

      activeIdxRef.current = target;
      setActiveIdx(target);

      if (reducedMotion) {
        transitionRef.current = {
          fromIdx: target,
          toIdx: target,
          progress: 1,
          active: false,
          startTime: performance.now(),
          direction
        };
        redrawRef.current?.();
        return;
      }

      transitionRef.current = {
        fromIdx: current,
        toIdx: target,
        progress: 0,
        active: true,
        startTime: performance.now(),
        direction
      };
    },
    [reducedMotion]
  );

  const handlePrev = useCallback(() => {
    goToSlide(activeIdxRef.current - 1, -1);
  }, [goToSlide]);

  const handleNext = useCallback(() => {
    goToSlide(activeIdxRef.current + 1, 1);
  }, [goToSlide]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || typeof window === "undefined") return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!bufferARef.current) bufferARef.current = document.createElement("canvas");
    if (!bufferBRef.current) bufferBRef.current = document.createElement("canvas");
    const bufA = bufferARef.current;
    const bufB = bufferBRef.current;

    let cssW = Math.max(300, stage.clientWidth || 960);
    let cssH = Math.max(320, stage.clientHeight || 480);
    let dpr = 1;
    let disposed = false;
    let rafId = 0;

    const renderFrame = (now: number) => {
      if (disposed) return;

      pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.08;
      pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.08;

      const tr = transitionRef.current;
      const tSec = reducedMotion ? 0.8 : now * 0.001;

      if (tr.active && !reducedMotion) {
        const elapsed = now - tr.startTime;
        const duration = 840;
        const linear = Math.min(1, elapsed / duration);
        // Smooth cubic-bezier feel
        const eased = 1 - Math.pow(1 - linear, 3);
        tr.progress = eased;
        if (linear >= 1) {
          tr.active = false;
          tr.fromIdx = tr.toIdx;
          tr.progress = 1;
        }
      }

      const pxW = Math.max(1, canvas.width);
      const pxH = Math.max(1, canvas.height);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pxW, pxH);

      if (!tr.active || reducedMotion) {
        const slide = CHAPTER_SLIDES[activeIdxRef.current];
        paintSlideToBuffer(
          bufB,
          slide,
          pxW,
          pxH,
          tSec,
          pointerRef.current.x,
          pointerRef.current.y
        );
        ctx.drawImage(bufB, 0, 0, pxW, pxH);
        return;
      }

      const fromSlide = CHAPTER_SLIDES[tr.fromIdx];
      const toSlide = CHAPTER_SLIDES[tr.toIdx];
      paintSlideToBuffer(
        bufA,
        fromSlide,
        pxW,
        pxH,
        tSec,
        pointerRef.current.x,
        pointerRef.current.y
      );
      paintSlideToBuffer(
        bufB,
        toSlide,
        pxW,
        pxH,
        tSec + 0.65,
        pointerRef.current.x,
        pointerRef.current.y
      );

      // Wave + pixel horizontal strip cross-morph
      const stripH = Math.max(5, Math.round(6 * dpr));
      const p = tr.progress;
      const bell = Math.sin(p * Math.PI);

      for (let y = 0; y < pxH; y += stripH) {
        const h = Math.min(stripH, pxH - y);
        const yNorm = y / pxH;
        const waveShift = Math.sin(yNorm * Math.PI * 3.2 + tr.direction * 1.9) * 0.16;
        const localMix = Math.min(1, Math.max(0, p * 1.32 - 0.16 + waveShift));
        const rippleX =
          Math.sin(yNorm * 16 + p * 8.5) * bell * 26 * dpr * tr.direction;

        if (localMix < 0.5) {
          ctx.globalAlpha = 1;
          ctx.drawImage(bufA, 0, y, pxW, h, rippleX * (1 - localMix), y, pxW, h);
          if (localMix > 0.15) {
            ctx.globalAlpha = (localMix - 0.15) * 1.1;
            ctx.drawImage(bufB, 0, y, pxW, h, -rippleX * 0.45, y, pxW, h);
          }
        } else {
          ctx.globalAlpha = 1;
          ctx.drawImage(bufB, 0, y, pxW, h, rippleX * (1 - localMix) * 0.85, y, pxW, h);
          if (localMix < 0.86) {
            ctx.globalAlpha = (0.86 - localMix) * 0.9;
            ctx.drawImage(bufA, 0, y, pxW, h, rippleX * 0.55, y, pxW, h);
          }
        }

        // Chromatic pixel-dissolve shimmer right along the active wavefront
        const edgeBand = 1 - Math.min(1, Math.abs(localMix - 0.5) * 4.5);
        if (edgeBand > 0.04) {
          ctx.globalAlpha = edgeBand * 0.36;
          ctx.fillStyle = Math.floor(y / stripH) % 2 === 0 ? "#2dd4bf" : "#fb923c";
          const blockW = Math.max(12, Math.round(pxW * (0.04 + edgeBand * 0.12)));
          const blockX = ((y * 13 + Math.round(p * pxW * 1.4)) % Math.max(1, pxW - blockW));
          ctx.fillRect(blockX, y, blockW, Math.max(2, h - 1));
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      if (disposed) return;
      cssW = Math.max(300, stage.clientWidth || 960);
      cssH = Math.max(320, stage.clientHeight || 480);
      dpr = Math.min(window.devicePixelRatio || 1, cssW < 768 ? 1.35 : 1.75);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      renderFrame(performance.now());
    };

    redrawRef.current = () => renderFrame(performance.now());
    resize();

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
    resizeObserver?.observe(stage);
    window.addEventListener("resize", resize, { passive: true });

    const loop = (now: number) => {
      if (disposed) return;
      if (!document.hidden) {
        renderFrame(now);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      disposed = true;
      redrawRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [reducedMotion]);

  const currentSlide = CHAPTER_SLIDES[activeIdx] || CHAPTER_SLIDES[0];

  return (
    <section
      id="regional-chapters"
      className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] text-[#F5F7F7] sm:px-8"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#3FBFAD]">
              <span className="h-2 w-2 rounded-full bg-[#F28C28]" />
              <span>REGIONAL CHAPTERS</span>
            </div>
            <h2 className="mt-2 font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#F5F7F7] sm:text-5xl">
              Regional Chapters in Motion
            </h2>
          </div>
          <p className="max-w-md text-base leading-relaxed text-[#D2DCDE] sm:text-[15px]">
            Browse active volunteer drives across Bengaluru, Pune, Chennai, and Kochi.
          </p>
        </div>

        <div
          ref={stageRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="Regional community chapters"
          tabIndex={0}
          data-cursor="Slide"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              handlePrev();
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              handleNext();
            }
          }}
          onPointerMove={(e) => {
            if (reducedMotion || !stageRef.current) return;
            const rect = stageRef.current.getBoundingClientRect();
            pointerRef.current.tx = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
            pointerRef.current.ty = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
          }}
          onPointerLeave={() => {
            pointerRef.current.tx = 0.5;
            pointerRef.current.ty = 0.5;
          }}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(delta) > 40) {
              if (delta < 0) handleNext();
              else handlePrev();
            }
          }}
          className="relative h-[430px] w-full overflow-hidden rounded-[2rem] border border-teal-900/20 bg-[#051216] shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-ember-500 dark:border-teal-400/20 sm:h-[490px] lg:h-[540px]"
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="morph-slider-canvas block h-full w-full"
          />

          {/* Top Bar: Chapter Index Pill + Circular Prev/Next Controls */}
          <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-3 sm:inset-x-6 sm:top-6">
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#051216]/90 px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-[0.16em] text-teal-200 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-ember-400" />
              <span>
                {currentSlide.indexLabel} / 0{CHAPTER_SLIDES.length}
              </span>
              <span className="hidden text-white/50 sm:inline">·</span>
              <span className="hidden text-white/85 sm:inline">{currentSlide.chapter}</span>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                data-magnetic="0.32"
                onClick={handlePrev}
                aria-label="Previous chapter slide"
                className="seva-magnetic inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-[#051216]/85 text-white shadow-lg backdrop-blur-md transition hover:border-teal-400 hover:bg-teal-900/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-magnetic="0.32"
                onClick={handleNext}
                aria-label="Next chapter slide"
                className="seva-magnetic inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-[#051216]/85 text-white shadow-lg backdrop-blur-md transition hover:border-ember-400 hover:bg-ember-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bottom Bar: Bottom-Left Floating Title Pill + Bottom-Right Pill Dots */}
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex flex-col gap-3 sm:inset-x-6 sm:bottom-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="pointer-events-auto max-w-lg rounded-2xl border border-white/15 bg-[#051216]/90 p-4 text-white shadow-2xl backdrop-blur-md sm:p-5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.14em]">
                <span className="rounded-full bg-teal-500/20 px-2.5 py-0.5 text-teal-200">
                  {currentSlide.cause}
                </span>
                <span className="inline-flex items-center gap-1 text-orange-200">
                  <MapPin className="h-3.5 w-3.5 text-ember-400" aria-hidden="true" />
                  {currentSlide.telemetry}
                </span>
              </div>
              <h3 className="mt-2 font-display text-xl font-extrabold leading-[1.2] tracking-tight text-white sm:text-2xl">
                {currentSlide.title}
              </h3>
              <p className="mt-1.5 text-base leading-relaxed text-slate-200 sm:text-[15px]">
                {currentSlide.summary}
              </p>
              <div className="mt-3">
                <Link
                  to={currentSlide.ctaHref}
                  data-magnetic="0.28"
                  className="seva-magnetic inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-500"
                >
                  <span>{currentSlide.ctaLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Select chapter slide"
              className="pointer-events-auto inline-flex items-center gap-2 self-start rounded-full border border-white/15 bg-[#051216]/85 px-3.5 py-2.5 backdrop-blur-md sm:self-end"
            >
              {CHAPTER_SLIDES.map((slide, idx) => {
                const isSelected = idx === activeIdx;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Show ${slide.chapter}: ${slide.title}`}
                    onClick={() => goToSlide(idx)}
                    className={`h-2.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400 ${
                      isSelected
                        ? "w-8 bg-ember-500 shadow-[0_0_12px_rgba(249,115,22,0.75)]"
                        : "w-2.5 bg-white/40 hover:bg-white/75"
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
