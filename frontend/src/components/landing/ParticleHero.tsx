import { useEffect, useRef } from "react";
import { buildHeroShapeTargets, type HeroShapeKey } from "./heroParticleShapes";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const PALETTE = ["#3FBFAD", "#F28C28", "#F5F7F7"] as const;
const SHAPE_ORDER: HeroShapeKey[] = ["brand", "pin", "volunteers", "impact"];

export interface ParticleHeroProps {
  /** Normalized scroll story index in [0, 3] across Brand -> Nearby -> Volunteers -> Impact */
  storyProgressRef: React.MutableRefObject<number>;
}

/**
 * Interactive 60fps HTML5 <canvas> particle field for the SevaConnect landing experience.
 * - Uses 3,800 particles on desktop and 1,050 on mobile.
 * - Colors strictly restricted to Teal (#3FBFAD), Orange (#F28C28), and Soft White (#F5F7F7).
 * - On load, swarms into "SevaConnect", holds ~1s, then softens into an interactive spring field.
 * - Morphs smoothly between Brand -> Map Pin -> Volunteers -> Heart/Hands as storyProgressRef changes.
 * - Supports mouse and touch pointer repulsion (150px) with spring return and tab-hidden pause.
 */
export default function ParticleHero({ storyProgressRef }: ParticleHeroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isMobile = width < 768;
    const count = isMobile ? 1050 : 3800;

    const shapes = buildHeroShapeTargets(count, isMobile);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Particle simulation state initialized with a spread swarm so startup visibly assembles "SevaConnect"
    const px = new Float32Array(count);
    const py = new Float32Array(count);
    const vx = new Float32Array(count);
    const vy = new Float32Array(count);
    const radii = new Float32Array(count);
    const brandSet = shapes.brand;

    for (let i = 0; i < count; i++) {
      const targetX = (brandSet.coords[i * 2] + 0.5) * width;
      const targetY = (brandSet.coords[i * 2 + 1] + 0.5) * height;
      const scatterAngle = (i * 2.39996) % (Math.PI * 2);
      const scatterDist = 80 + ((i * 31) % 340);
      px[i] = reducedMotion ? targetX : targetX + Math.cos(scatterAngle) * scatterDist;
      py[i] = reducedMotion ? targetY : targetY + Math.sin(scatterAngle) * scatterDist;
      radii[i] = isMobile ? 1.55 + (i % 3) * 0.45 : 1.35 + (i % 4) * 0.42;
    }

    const drawStaticReduced = () => {
      ctx.clearRect(0, 0, width, height);
      for (let colorIdx = 0; colorIdx < PALETTE.length; colorIdx++) {
        ctx.fillStyle = PALETTE[colorIdx];
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (brandSet.colors[i] !== colorIdx) continue;
          const tx = (brandSet.coords[i * 2] + 0.5) * width;
          const ty = (brandSet.coords[i * 2 + 1] + 0.5) * height;
          ctx.moveTo(tx + radii[i], ty);
          ctx.arc(tx, ty, radii[i], 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (reducedMotion) {
      drawStaticReduced();
      window.addEventListener("resize", () => {
        resize();
        drawStaticReduced();
      });
      return () => {
        ctx.clearRect(0, 0, width, height);
      };
    }

    const pointer = { x: -9999, y: -9999, active: false };
    let hidden = document.hidden;

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      pointer.x = touch.clientX;
      pointer.y = touch.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onVisibility = () => {
      hidden = document.hidden;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onPointerLeave, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    const startTime = performance.now();
    const REPULSE_R = 150;
    const REPULSE_R_SQ = REPULSE_R * REPULSE_R;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (hidden) return;

      const elapsed = (now - startTime) * 0.001;
      // Hold assembled crispness 1.1s..2.2s, then soften slightly for living ambient drift + repulsion
      const loosened = elapsed > 2.2 ? Math.min(1, (elapsed - 2.2) / 1.4) : 0;

      const prog = Math.min(SHAPE_ORDER.length - 1, Math.max(0, storyProgressRef.current));
      const idxA = Math.min(SHAPE_ORDER.length - 2, Math.floor(prog));
      const idxB = idxA + 1;
      const frac = prog - idxA;
      const smoothFrac = frac * frac * (3 - 2 * frac);

      const shapeA = shapes[SHAPE_ORDER[idxA]];
      const shapeB = shapes[SHAPE_ORDER[idxB]];

      ctx.clearRect(0, 0, width, height);

      const springK = elapsed < 1.15 ? 0.11 : loosened > 0.5 ? 0.052 : 0.085;
      const damping = 0.82;
      const driftAmp = loosened * (isMobile ? 2.2 : 3.4);

      for (let i = 0; i < count; i++) {
        const i2 = i * 2;
        const ax = shapeA.coords[i2];
        const ay = shapeA.coords[i2 + 1];
        const bx = shapeB.coords[i2];
        const by = shapeB.coords[i2 + 1];

        const noiseX = Math.sin(elapsed * 0.85 + i * 0.17) * driftAmp;
        const noiseY = Math.cos(elapsed * 0.72 + i * 0.23) * driftAmp;

        const tx = ((ax + (bx - ax) * smoothFrac) + 0.5) * width + noiseX;
        const ty = ((ay + (by - ay) * smoothFrac) + 0.5) * height + noiseY;

        let axForce = (tx - px[i]) * springK;
        let ayForce = (ty - py[i]) * springK;

        if (pointer.active) {
          const dx = px[i] - pointer.x;
          const dy = py[i] - pointer.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < REPULSE_R_SQ && dSq > 0.01) {
            const dist = Math.sqrt(dSq);
            const falloff = 1 - dist / REPULSE_R;
            const push = falloff * falloff * 11.5;
            axForce += (dx / dist) * push;
            ayForce += (dy / dist) * push;
          }
        }

        vx[i] = (vx[i] + axForce) * damping;
        vy[i] = (vy[i] + ayForce) * damping;
        px[i] += vx[i];
        py[i] += vy[i];
      }

      // Batched draws per brand color (3 path fills per frame)
      for (let colorIdx = 0; colorIdx < PALETTE.length; colorIdx++) {
        ctx.fillStyle = PALETTE[colorIdx];
        ctx.globalAlpha = colorIdx === 1 ? 0.9 : colorIdx === 0 ? 0.82 : 0.72;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const activeColor = smoothFrac < 0.5 ? shapeA.colors[i] : shapeB.colors[i];
          if (activeColor !== colorIdx) continue;
          ctx.moveTo(px[i] + radii[i], py[i]);
          ctx.arc(px[i], py[i], radii[i], 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onPointerLeave);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reducedMotion, storyProgressRef]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="particle-hero-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] h-full w-full"
    />
  );
}
