import { useEffect, useRef } from "react";
import { useTheme } from "../../contexts/ThemeContext";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface HeroCursorCanvasProps {
  className?: string;
}

interface StippleParticle {
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  driftAmp: number;
  tone: 0 | 1 | 2 | 3; // 0: teal, 1: cyan, 2: ember orange, 3: magenta-violet
  baseAlpha: number;
  isHub: boolean;
}

interface HubNode {
  x: number;
  y: number;
}

interface TrailSample {
  x: number;
  y: number;
  age: number;
  speed: number;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  tone: "teal" | "ember";
}

function createSeededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Echooo-inspired stippled civic constellation canvas paired with a Sencruzo
 * `mix-blend-mode: screen` cursor-tracking ambient spotlight and chromatic echo trails.
 */
export function HeroCursorCanvas({ className = "" }: HeroCursorCanvasProps = {}): JSX.Element {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const stippleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const haloCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const redrawStaticRef = useRef<(() => void) | null>(null);
  const { theme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const isDarkRef = useRef<boolean>(theme === "dark");

  useEffect(() => {
    const syncTheme = () => {
      const hasDarkClass =
        typeof document !== "undefined" && document.documentElement.classList.contains("dark");
      isDarkRef.current = theme === "dark" || hasDarkClass;
      if (reducedMotion) {
        redrawStaticRef.current?.();
      }
    };
    syncTheme();
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [theme, reducedMotion]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const stippleCanvas = stippleCanvasRef.current;
    const haloCanvas = haloCanvasRef.current;
    if (!wrapper || !stippleCanvas || !haloCanvas || typeof window === "undefined") return;

    const sCtx = stippleCanvas.getContext("2d");
    const hCtx = haloCanvas.getContext("2d");
    if (!sCtx || !hCtx) return;

    let width = Math.max(320, wrapper.clientWidth || window.innerWidth);
    let height = Math.max(360, wrapper.clientHeight || window.innerHeight);
    let dpr = 1;
    let particles: StippleParticle[] = [];
    let hubs: HubNode[] = [];
    let hubLinks: Array<[number, number]> = [];
    let rafId = 0;
    let isHidden = document.hidden;
    let disposed = false;

    const trail: TrailSample[] = [];
    const ripples: RippleWave[] = [];
    let lastRippleAt = 0;
    let lastInteractAt = -10000;

    const pointer = {
      x: width * 0.72,
      y: height * 0.34,
      lastX: width * 0.72,
      lastY: height * 0.34,
      haloX: width * 0.72,
      haloY: height * 0.34,
      active: false,
      down: false,
      speed: 0
    };

    const buildConstellationField = (w: number, h: number) => {
      const mobile = w < 768;
      const lowCores = typeof navigator !== "undefined" && (navigator.hardwareConcurrency ?? 4) <= 2;
      const targetCount = reducedMotion
        ? mobile
          ? 280
          : 600
        : mobile
          ? 420
          : lowCores
            ? 720
            : 1280;

      const rng = createSeededRng(20260419);
      const nextParticles: StippleParticle[] = [];

      // Civic field-network hubs positioned asymmetrically around the hero typography
      const hubAnchors: Array<[number, number]> = [
        [0.12, 0.22],
        [0.24, 0.68],
        [0.36, 0.16],
        [0.54, 0.82],
        [0.68, 0.18],
        [0.82, 0.64],
        [0.9, 0.28]
      ];
      hubs = hubAnchors.map(([nx, ny]) => ({ x: nx * w, y: ny * h }));
      hubLinks = [
        [0, 2],
        [0, 1],
        [1, 3],
        [2, 4],
        [3, 5],
        [4, 6],
        [5, 6],
        [1, 2],
        [3, 4]
      ];

      // 1) Full-height sweeping arcs & bands filling upper, center, AND lower half of the hero
      const streamCount = mobile ? 3 : 4;
      const streamDots = Math.floor(targetCount * 0.68);
      for (let i = 0; i < streamDots; i++) {
        const streamIdx = i % streamCount;
        const u = rng() * 1.08 - 0.04;
        const x = u * w + (rng() - 0.5) * 28;
        const waveFreq = streamIdx === 0 ? 1.5 : streamIdx === 1 ? 1.85 : streamIdx === 2 ? 2.1 : 1.4;
        const waveAmp = h * (streamIdx === 0 ? 0.12 : streamIdx === 1 ? 0.11 : streamIdx === 2 ? 0.1 : 0.08);
        const slopeOffset =
          streamIdx === 0
            ? h * (0.28 + u * 0.14)
            : streamIdx === 1
              ? h * (0.52 - u * 0.16)
              : streamIdx === 2
                ? h * (0.76 - u * 0.18)
                : h * (0.86 - Math.sin(u * Math.PI) * 0.12);
        const baseY =
          slopeOffset +
          Math.sin(u * Math.PI * waveFreq + streamIdx * 1.15) * waveAmp +
          Math.cos(u * Math.PI * 2.6 - streamIdx) * (h * 0.028);
        const scatter = (rng() - 0.5) * (mobile ? 32 : 48) * (0.4 + rng() * 0.65);
        const y = Math.min(h - 16, Math.max(16, baseY + scatter));

        const toneRoll = rng();
        const tone: 0 | 1 | 2 | 3 =
          streamIdx === 1 && u > 0.3 && u < 0.76 && toneRoll < 0.56
            ? 2
            : toneRoll < 0.42
              ? 0
              : toneRoll < 0.7
                ? 1
                : toneRoll < 0.9
                  ? 2
                  : 3;

        nextParticles.push({
          ox: x,
          oy: y,
          x,
          y,
          vx: 0,
          vy: 0,
          size: 1.5 + rng() * 1.65,
          phase: rng() * Math.PI * 2,
          driftAmp: 2.8 + rng() * 4.4,
          tone,
          baseAlpha: 0.48 + rng() * 0.38,
          isHub: false
        });
      }

      // 2) Hub cluster concentric stipple halos
      const hubDots = Math.floor(targetCount * 0.26);
      for (let i = 0; i < hubDots; i++) {
        const hub = hubs[i % hubs.length];
        const ringBand = rng();
        const angle = rng() * Math.PI * 2;
        const radius = (10 + ringBand * (mobile ? 56 : 86)) * (0.55 + rng() * 0.65);
        const x = Math.min(w - 10, Math.max(10, hub.x + Math.cos(angle) * radius));
        const y = Math.min(h - 10, Math.max(10, hub.y + Math.sin(angle) * radius * 0.85));
        const tone: 0 | 1 | 2 | 3 = i % 5 === 0 ? 2 : i % 7 === 0 ? 3 : i % 2 === 0 ? 0 : 1;

        nextParticles.push({
          ox: x,
          oy: y,
          x,
          y,
          vx: 0,
          vy: 0,
          size: 1.6 + rng() * 1.6,
          phase: rng() * Math.PI * 2,
          driftAmp: 1.4 + rng() * 2.6,
          tone,
          baseAlpha: 0.5 + rng() * 0.38,
          isHub: i < hubs.length * 3
        });
      }

      // 3) Constellation bridge stipples + ambient field stardust
      const restDots = targetCount - nextParticles.length;
      for (let i = 0; i < restDots; i++) {
        let x: number;
        let y: number;
        if (i % 2 === 0 && hubLinks.length > 0) {
          const [aIdx, bIdx] = hubLinks[i % hubLinks.length];
          const a = hubs[aIdx];
          const b = hubs[bIdx];
          const t = rng();
          const arch = Math.sin(t * Math.PI) * (mobile ? -18 : -32);
          x = a.x + (b.x - a.x) * t + (rng() - 0.5) * 14;
          y = a.y + (b.y - a.y) * t + arch + (rng() - 0.5) * 14;
        } else {
          x = rng() * w;
          y = rng() * h;
        }
        const toneRoll = rng();
        const tone: 0 | 1 | 2 | 3 =
          toneRoll < 0.4 ? 0 : toneRoll < 0.68 ? 1 : toneRoll < 0.88 ? 2 : 3;

        nextParticles.push({
          ox: x,
          oy: y,
          x,
          y,
          vx: 0,
          vy: 0,
          size: 1.15 + rng() * 1.25,
          phase: rng() * Math.PI * 2,
          driftAmp: 1.2 + rng() * 2.4,
          tone,
          baseAlpha: 0.28 + rng() * 0.36,
          isHub: false
        });
      }

      particles = nextParticles;
    };

    const resize = () => {
      if (disposed) return;
      width = Math.max(320, wrapper.clientWidth || window.innerWidth);
      height = Math.max(360, wrapper.clientHeight || window.innerHeight);
      const mobile = width < 768;
      dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);

      for (const cvs of [stippleCanvas, haloCanvas]) {
        cvs.width = Math.round(width * dpr);
        cvs.height = Math.round(height * dpr);
        cvs.style.width = `${width}px`;
        cvs.style.height = `${height}px`;
      }

      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildConstellationField(width, height);
      if (!pointer.active) {
        pointer.x = width * 0.72;
        pointer.y = height * 0.34;
        pointer.haloX = pointer.x;
        pointer.haloY = pointer.y;
      }
      if (reducedMotion) {
        drawStaticFrame();
      }
    };

    const getPalette = (dark: boolean) =>
      dark
        ? {
            tones: [
              [45, 212, 191], // luminous teal
              [34, 211, 238], // cyan
              [251, 146, 60], // ember orange
              [232, 121, 249] // magenta echo
            ] as const,
            link: "rgba(45, 212, 191, 0.14)",
            echoCyan: "rgba(34, 211, 238, 0.68)",
            echoWarm: "rgba(251, 146, 60, 0.62)",
            echoMagenta: "rgba(232, 121, 249, 0.56)"
          }
        : {
            tones: [
              [13, 148, 136], // deep teal-600
              [8, 145, 178],  // crisp cyan-600
              [234, 88, 12],  // vivid ember-600
              [192, 38, 211]  // crisp fuchsia-600
            ] as const,
            link: "rgba(15, 118, 110, 0.14)",
            echoCyan: "rgba(6, 182, 212, 0.62)",
            echoWarm: "rgba(249, 115, 22, 0.58)",
            echoMagenta: "rgba(217, 70, 239, 0.5)"
          };

    const drawStaticFrame = () => {
      const dark = isDarkRef.current;
      const palette = getPalette(dark);
      sCtx.clearRect(0, 0, width, height);
      hCtx.clearRect(0, 0, width, height);

      sCtx.lineWidth = 1;
      sCtx.strokeStyle = palette.link;
      sCtx.beginPath();
      for (const [aIdx, bIdx] of hubLinks) {
        const a = hubs[aIdx];
        const b = hubs[bIdx];
        if (!a || !b) continue;
        sCtx.moveTo(a.x, a.y);
        sCtx.quadraticCurveTo((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 24, b.x, b.y);
      }
      sCtx.stroke();

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const [r, g, b] = palette.tones[p.tone];
        sCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${p.baseAlpha.toFixed(2)})`;
        sCtx.beginPath();
        sCtx.arc(p.ox, p.oy, p.size, 0, Math.PI * 2);
        sCtx.fill();
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);
      if (isHidden) return;

      const dark = isDarkRef.current;
      const palette = getPalette(dark);
      const elapsed = now * 0.001;
      const mobile = width < 768;

      const baseRadius = mobile ? 84 : 132;
      const mouseRadius = pointer.down ? baseRadius * 1.35 : baseRadius;
      const repelForce = pointer.down ? 48 : 34;
      // Particles drift freely across screen for 2.4s after touch/pointer interaction, then flow back smoothly
      const msSinceInteract = now - lastInteractAt;
      const returnFactor = msSinceInteract < 2400 ? 0 : Math.min(1, (msSinceInteract - 2400) / 1400);
      const returnSpeed = 0.022 * returnFactor;
      const damping = msSinceInteract < 2400 ? 0.985 : 0.93;
      const maxSpeed = 9.2;

      pointer.haloX += (pointer.x - pointer.haloX) * 0.15;
      pointer.haloY += (pointer.y - pointer.haloY) * 0.15;
      pointer.speed *= 0.88;

      // Clear both canvases
      sCtx.clearRect(0, 0, width, height);
      hCtx.clearRect(0, 0, width, height);

      // Draw subtle field-network constellation filaments
      sCtx.lineWidth = 1;
      sCtx.strokeStyle = palette.link;
      sCtx.beginPath();
      for (const [aIdx, bIdx] of hubLinks) {
        const a = hubs[aIdx];
        const b = hubs[bIdx];
        if (!a || !b) continue;
        sCtx.moveTo(a.x, a.y);
        sCtx.quadraticCurveTo((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 24, b.x, b.y);
      }
      sCtx.stroke();

      // Draw expanding chromatic ripple rings generated by cursor movement
      for (let i = ripples.length - 1; i >= 0; i--) {
        const wave = ripples[i];
        wave.radius += 2.6;
        wave.alpha *= 0.93;
        if (wave.alpha < 0.02 || wave.radius >= wave.maxRadius) {
          ripples.splice(i, 1);
          continue;
        }
        sCtx.lineWidth = 1.4;
        sCtx.strokeStyle =
          wave.tone === "teal"
            ? dark
              ? `rgba(34, 211, 238, ${wave.alpha.toFixed(3)})`
              : `rgba(8, 145, 178, ${wave.alpha.toFixed(3)})`
            : dark
              ? `rgba(251, 146, 60, ${wave.alpha.toFixed(3)})`
              : `rgba(234, 88, 12, ${wave.alpha.toFixed(3)})`;
        sCtx.beginPath();
        sCtx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
        sCtx.stroke();
      }

      // Draw chromatic cursor echo trail on main stipple canvas (crisp in light & dark)
      for (let i = trail.length - 1; i >= 0; i--) {
        const sample = trail[i];
        sample.age -= 0.032;
        if (sample.age <= 0) {
          trail.splice(i, 1);
          continue;
        }
        const a = sample.age;
        const rBase = (10 + (1 - a) * 20) * (0.7 + Math.min(0.8, sample.speed * 0.015));
        const offset = (1 - a) * 10 + 3;

        // Teal/Cyan echo offset
        sCtx.fillStyle = dark
          ? `rgba(34, 211, 238, ${(a * 0.16).toFixed(3)})`
          : `rgba(6, 182, 212, ${(a * 0.14).toFixed(3)})`;
        sCtx.beginPath();
        sCtx.arc(sample.x - offset, sample.y - offset * 0.4, rBase, 0, Math.PI * 2);
        sCtx.fill();

        // Orange/Magenta echo offset
        sCtx.fillStyle = dark
          ? `rgba(251, 146, 60, ${(a * 0.14).toFixed(3)})`
          : `rgba(249, 115, 22, ${(a * 0.12).toFixed(3)})`;
        sCtx.beginPath();
        sCtx.arc(sample.x + offset, sample.y + offset * 0.4, rBase * 0.9, 0, Math.PI * 2);
        sCtx.fill();

        sCtx.fillStyle = dark
          ? `rgba(232, 121, 249, ${(a * 0.11).toFixed(3)})`
          : `rgba(217, 70, 239, ${(a * 0.09).toFixed(3)})`;
        sCtx.beginPath();
        sCtx.arc(sample.x + offset * 1.4, sample.y - offset * 0.3, rBase * 0.72, 0, Math.PI * 2);
        sCtx.fill();
      }

      // Update and render Echooo stippled particles + chromatic displacement echoes
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const driftX = Math.sin(elapsed * 1.05 + p.phase) * (p.driftAmp * 1.4);
        const driftY = Math.cos(elapsed * 0.9 + p.phase * 1.3 + p.ox * 0.004) * (p.driftAmp * 1.5);
        const tx = p.ox + driftX;
        const ty = p.oy + driftY;

        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < mouseRadius * mouseRadius && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const cosFactor = 0.5 * (1 + Math.cos((Math.PI * dist) / mouseRadius));
            const force = repelForce * cosFactor * 0.18;
            const angle = Math.atan2(dy, dx);
            const curlAngle = angle + Math.PI * 0.5;
            p.vx += Math.cos(angle) * force + Math.cos(curlAngle) * force * 0.28;
            p.vy += Math.sin(angle) * force + Math.sin(curlAngle) * force * 0.28;
          }
        }

        p.vx += (tx - p.x) * returnSpeed;
        p.vy += (ty - p.y) * returnSpeed;
        p.vx *= damping;
        p.vy *= damping;

        const speedSq = p.vx * p.vx + p.vy * p.vy;
        if (speedSq > maxSpeed * maxSpeed) {
          const scale = maxSpeed / Math.sqrt(speedSq);
          p.vx *= scale;
          p.vy *= scale;
        }

        p.x += p.vx;
        p.y += p.vy;

        // Wrap freely drifting particles softly inside viewport bounds
        if (p.x < -12) p.x = width + 10;
        if (p.x > width + 12) p.x = -10;
        if (p.y < -12) p.y = height + 10;
        if (p.y > height + 12) p.y = -10;

        // Fade particles to ~20% behind the tagline & CTA buttons so text stays razor sharp
        const inCopyBand =
          p.x > width * (mobile ? 0.08 : 0.16) &&
          p.x < width * (mobile ? 0.92 : 0.84) &&
          p.y > height * (mobile ? 0.43 : 0.5) &&
          p.y < height * (mobile ? 0.78 : 0.74);
        const copyFade = inCopyBand ? 0.2 : 1;

        const disp = Math.hypot(p.x - tx, p.y - ty);
        if (disp > 1.6) {
          const echoRadius = Math.min(2.6, p.size * 0.92);
          const shift = Math.min(9, disp * 0.34);

          // Chromatic cyan echo ghost (Echooo-style split)
          sCtx.fillStyle = palette.echoCyan;
          sCtx.beginPath();
          sCtx.arc(p.x - shift, p.y - shift * 0.35, echoRadius, 0, Math.PI * 2);
          sCtx.fill();

          // Chromatic orange + magenta echo ghost
          sCtx.fillStyle = i % 2 === 0 ? palette.echoWarm : palette.echoMagenta;
          sCtx.beginPath();
          sCtx.arc(p.x + shift, p.y + shift * 0.35, echoRadius, 0, Math.PI * 2);
          sCtx.fill();
        }

        const [r, g, b] = palette.tones[p.tone];
        const alphaBoost = Math.min(0.32, disp * 0.025);
        sCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(Math.min(1, p.baseAlpha + alphaBoost) * copyFade).toFixed(2)})`;
        sCtx.beginPath();
        sCtx.arc(p.x, p.y, p.size + (p.isHub ? 0.5 : 0), 0, Math.PI * 2);
        sCtx.fill();
      }

      // Subtle low-opacity halo only when the pointer is actively moving (no giant idle center blob)
      if (pointer.active) {
        const haloRadius = mobile ? 110 : 150;
        const haloGrad = hCtx.createRadialGradient(
          pointer.haloX,
          pointer.haloY,
          4,
          pointer.haloX,
          pointer.haloY,
          haloRadius
        );
        if (dark) {
          haloGrad.addColorStop(0, "rgba(45, 212, 191, 0.16)");
          haloGrad.addColorStop(0.55, "rgba(242, 140, 40, 0.06)");
          haloGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else {
          haloGrad.addColorStop(0, "rgba(13, 148, 136, 0.09)");
          haloGrad.addColorStop(0.55, "rgba(242, 140, 40, 0.04)");
          haloGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        }
        hCtx.fillStyle = haloGrad;
        hCtx.beginPath();
        hCtx.arc(pointer.haloX, pointer.haloY, haloRadius, 0, Math.PI * 2);
        hCtx.fill();
      }

      // Secondary luminous screen trail inside halo canvas
      for (let i = 0; i < trail.length; i += 2) {
        const sample = trail[i];
        const rad = 32 * sample.age + 12;
        const g = hCtx.createRadialGradient(sample.x, sample.y, 0, sample.x, sample.y, rad);
        g.addColorStop(0, `rgba(217, 70, 239, ${(sample.age * (dark ? 0.18 : 0.12)).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(34, 211, 238, ${(sample.age * (dark ? 0.12 : 0.08)).toFixed(3)})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        hCtx.fillStyle = g;
        hCtx.beginPath();
        hCtx.arc(sample.x, sample.y, rad, 0, Math.PI * 2);
        hCtx.fill();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      const rect = wrapper.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left - 80 &&
        e.clientX <= rect.right + 80 &&
        e.clientY >= rect.top - 80 &&
        e.clientY <= rect.bottom + 80;

      if (!inside) {
        pointer.active = false;
        return;
      }

      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const dx = localX - pointer.lastX;
      const dy = localY - pointer.lastY;
      const stepDist = Math.hypot(dx, dy);

      pointer.x = localX;
      pointer.y = localY;
      pointer.lastX = localX;
      pointer.lastY = localY;
      pointer.speed = Math.min(80, stepDist);

      if (!pointer.active) {
        pointer.haloX = localX;
        pointer.haloY = localY;
        pointer.active = true;
      }
      if (stepDist > 1.5) {
        lastInteractAt = performance.now();
      }

      if (stepDist > 3) {
        trail.push({ x: localX, y: localY, age: 1, speed: pointer.speed });
        if (trail.length > 36) {
          trail.shift();
        }
      }

      const now = performance.now();
      if (stepDist > 10 && now - lastRippleAt > 65) {
        lastRippleAt = now;
        ripples.push({
          x: localX,
          y: localY,
          radius: 14,
          maxRadius: width < 768 ? 72 : 108,
          alpha: 0.42,
          tone: ripples.length % 2 === 0 ? "teal" : "ember"
        });
        if (ripples.length > 14) {
          ripples.shift();
        }
      }
    };

    const onPointerDown = () => {
      pointer.down = true;
      lastInteractAt = performance.now();
      if (pointer.active && !reducedMotion) {
        ripples.push({
          x: pointer.x,
          y: pointer.y,
          radius: 18,
          maxRadius: 150,
          alpha: 0.55,
          tone: "ember"
        });
      }
    };

    const onPointerUp = () => {
      pointer.down = false;
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.down = false;
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
    };

    redrawStaticRef.current = drawStaticFrame;
    resize();

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
    resizeObserver?.observe(wrapper);

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onMouseMove = (e: MouseEvent) => {
      onPointerMove(e as unknown as PointerEvent);
    };

    if (!reducedMotion) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("mousemove", onMouseMove, { passive: true });
      window.addEventListener("pointerdown", onPointerDown, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      document.addEventListener("mouseleave", onPointerLeave);
      rafId = window.requestAnimationFrame(tick);
    } else {
      drawStaticFrame();
    }

    return () => {
      disposed = true;
      redrawStaticRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mouseleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      particles = [];
      trail.length = 0;
      ripples.length = 0;
    };
  }, [reducedMotion]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      data-hero-cursor-canvas="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <canvas
        ref={stippleCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <canvas
        ref={haloCanvasRef}
        className="seva-cursor-halo pointer-events-none absolute inset-0 h-full w-full"
        style={{ mixBlendMode: theme === "dark" ? "screen" : "normal" }}
      />
    </div>
  );
}
