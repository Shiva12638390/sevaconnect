import { useEffect, useRef } from "react";
import { useTheme } from "../../contexts/ThemeContext";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface SnowFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  depth: 0 | 1 | 2 | 3; // 0: far blur 4.5px, 1: mid-far blur 2px, 2: mid blur 0.9px, 3: crisp sharp foreground crystal
  driftSpeedX: number;
  phase: number;
  swayFreq: number;
  swayAmp: number;
  rot: number;
  rotSpeed: number;
  twinklePhase: number;
  baseAlpha: number;
}

interface BurstParticle {
  x: number;
  y: number;
  tx?: number;
  ty?: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  color: string;
  mode: "burst" | "converge";
}

export interface HeadingParticleDetail {
  text: string;
  rect: { left: number; top: number; width: number; height: number };
  dark: boolean;
}

export interface CardParticleDetail {
  rect: { left: number; top: number; width: number; height: number };
}

export interface SweepParticleDetail {
  y: number;
  fromLight: boolean;
}

export function emitHeadingParticleForm(detail: HeadingParticleDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("sevaconnect:particle-heading", { detail }));
}

export function emitCardParticleForm(detail: CardParticleDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("sevaconnect:particle-card", { detail }));
}

export function emitBandParticleSweep(detail: SweepParticleDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("sevaconnect:particle-sweep", { detail }));
}

function parseRgbLuminance(color: string): number | null {
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) return null;
  const alpha = m[4] !== undefined ? Number(m[4]) : 1;
  if (alpha < 0.35) return null;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function detectViewportIsLight(fallbackDark: boolean): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return !fallbackDark;
  const probeY = Math.round(window.innerHeight * 0.45);
  const probeX = Math.round(window.innerWidth * 0.5);
  const els = document.elementsFromPoint(probeX, probeY);
  for (const el of els) {
    if (el instanceof HTMLElement && el.getAttribute("data-particle-overlay") === "true") continue;
    const bg = window.getComputedStyle(el).backgroundColor;
    const lum = parseRgbLuminance(bg);
    if (lum !== null) return lum > 0.55;
  }
  return !fallbackDark;
}

/**
 * Single shared fixed overlay handling:
 * 1) Site-wide adaptive depth snow (reacts to pointer/touch, scroll gusts, clicks)
 * 2) Click/tap teal & orange particle bursts on buttons and links
 * 3) One-shot heading text formation, card dust assembly, and light/dark band sweeps
 * Auto-degrades cleanly if rolling FPS drops below 40 for 2 seconds.
 */
export function GlobalParticleOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs || reducedMotion || typeof window === "undefined") return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isMobile = width < 768;
    let disposed = false;
    let rafId = 0;

    // Performance fallback ladder: 0 full -> 1 half count -> 2 no blur -> 3 disabled
    let fallbackLevel = 0;
    let lowFpsAccumMs = 0;
    let lastFrameMs = performance.now();
    let avgFps = 60;

    let snowTargetCount = isMobile ? 28 : 54;
    const maxTransientParticles = isMobile ? 420 : 1200;

    const flakes: SnowFlake[] = [];
    const bursts: BurstParticle[] = [];

    let windAngle = 0.2;
    let windTarget = 0.2;
    let nextWindShiftMs = performance.now() + 9000;
    let gustX = 0;
    let gustY = 0;
    let lastScrollY = window.scrollY;
    let pointer = { x: -999, y: -999, lastX: -999, lastY: -999, active: false };
    let isLightMix = detectViewportIsLight(themeRef.current === "dark") ? 1 : 0;
    let targetLightMix = isLightMix;
    let lastLumCheckMs = 0;

    const createSprite = (size: number, draw: (sCtx: CanvasRenderingContext2D, r: number) => void) => {
      const off = document.createElement("canvas");
      off.width = size;
      off.height = size;
      const oCtx = off.getContext("2d");
      if (oCtx) draw(oCtx, size * 0.5);
      return off;
    };
    void createSprite;

    // Pre-render 4 optical depth-of-field ornate hexagonal snowflake sprites once offscreen (zero per-frame blur cost)
    const bakeCrystalSprite = (size: number, color: string, blurPx: number) => {
      const off = document.createElement("canvas");
      off.width = size;
      off.height = size;
      const oCtx = off.getContext("2d");
      if (!oCtx) return off;
      const r = size * 0.5;
      oCtx.save();
      if ("filter" in oCtx && blurPx > 0) {
        oCtx.filter = `blur(${blurPx}px)`;
      }
      oCtx.translate(r, r);
      oCtx.textAlign = "center";
      oCtx.textBaseline = "middle";
      oCtx.fillStyle = color;
      // Crisp geometric 6-point dendritic crystal matching the CSS Snowfall reference look reliably across all OS fonts
      const arm = r * 0.66;
      oCtx.strokeStyle = color;
      oCtx.lineCap = "round";
      for (let k = 0; k < 6; k++) {
        oCtx.save();
        oCtx.rotate((Math.PI * 2 * k) / 6);
        oCtx.lineWidth = Math.max(1.8, size * 0.036);
        oCtx.beginPath();
        oCtx.moveTo(0, 0);
        oCtx.lineTo(0, -arm);
        oCtx.stroke();

        // Twin double-chevron side branches for authentic crystalline geometry
        const branches: Array<[number, number]> = [
          [arm * 0.42, arm * 0.27],
          [arm * 0.68, arm * 0.2],
          [arm * 0.87, arm * 0.11]
        ];
        oCtx.lineWidth = Math.max(1.3, size * 0.026);
        for (const [dist, bLen] of branches) {
          oCtx.beginPath();
          oCtx.moveTo(0, -dist);
          oCtx.lineTo(-bLen, -dist - bLen * 0.58);
          oCtx.moveTo(0, -dist);
          oCtx.lineTo(bLen, -dist - bLen * 0.58);
          oCtx.stroke();
        }
        oCtx.restore();
      }
      oCtx.beginPath();
      oCtx.arc(0, 0, Math.max(1.8, size * 0.035), 0, Math.PI * 2);
      oCtx.fill();
      oCtx.restore();
      return off;
    };

    // 4 DOF tiers: [0] blur 4.5px far, [1] blur 2px mid-far, [2] blur 0.9px mid, [3] crisp 0px foreground
    const darkTierSprites = [
      bakeCrystalSprite(96, "rgba(255, 255, 255, 0.9)", 4.8),
      bakeCrystalSprite(96, "rgba(255, 255, 255, 0.94)", 2.1),
      bakeCrystalSprite(96, "rgba(255, 255, 255, 0.96)", 0.9),
      bakeCrystalSprite(96, "rgba(255, 255, 255, 1)", 0)
    ];

    const lightTierSprites = [
      bakeCrystalSprite(96, "rgba(116, 174, 180, 0.72)", 4.6),
      bakeCrystalSprite(96, "rgba(96, 160, 166, 0.78)", 2.0),
      bakeCrystalSprite(96, "rgba(74, 146, 150, 0.85)", 0.85),
      bakeCrystalSprite(96, "rgba(44, 128, 128, 0.9)", 0)
    ];

    const makeFlake = (scatterY = false): SnowFlake => {
      const r = Math.random();
      const depth: 0 | 1 | 2 | 3 = r < 0.2 ? 0 : r < 0.44 ? 1 : r < 0.7 ? 2 : 3;
      const radius =
        depth === 0
          ? 12 + Math.random() * 4   // far heavily blurred (~24–32px sprite footprint)
          : depth === 1
            ? 11 + Math.random() * 4 // mid-far blurred (~22–30px)
            : depth === 2
              ? 14 + Math.random() * 5 // mid softly blurred (~28–38px)
              : 17 + Math.random() * 7; // crisp sharp foreground (~34–48px)
      const fallDurationSec =
        depth === 0
          ? 13 + Math.random() * 4
          : depth === 1
            ? 10 + Math.random() * 3.5
            : depth === 2
              ? 8 + Math.random() * 2.5
              : 6.2 + Math.random() * 2.2;
      const baseSpeed = Math.max(38, (height * 1.15) / fallDurationSec);
      const driftSpeedX = (Math.random() - 0.5) * (isMobile ? 22 : 38);
      return {
        x: Math.random() * width,
        y: scatterY ? Math.random() * height : -radius * 2 - Math.random() * 60,
        vx: 0,
        vy: baseSpeed,
        radius,
        depth,
        driftSpeedX,
        phase: Math.random() * Math.PI * 2,
        swayFreq: 0.32 + Math.random() * 0.42,
        swayAmp: depth === 0 ? 8 : depth === 1 ? 14 : depth === 2 ? 18 : 22,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.55),
        twinklePhase: Math.random() * Math.PI * 2,
        // Keep foreground large crystals gentle over content (<= 0.25) while crisp on dark sky edges
        baseAlpha: depth === 0 ? 0.38 + Math.random() * 0.18 : depth === 1 ? 0.45 + Math.random() * 0.2 : depth === 2 ? 0.55 + Math.random() * 0.2 : 0.22 + Math.random() * 0.03
      };
    };

    const syncFlakeCount = (scatterY = false) => {
      const factor = fallbackLevel >= 3 ? 0 : fallbackLevel >= 1 ? 0.5 : 1;
      const desired = Math.round(snowTargetCount * factor);
      while (flakes.length < desired) flakes.push(makeFlake(scatterY));
      if (flakes.length > desired) flakes.length = desired;
    };

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      isMobile = width < 768;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      snowTargetCount = isMobile ? 28 : 54;
      cvs.width = Math.round(width * dpr);
      cvs.height = Math.round(height * dpr);
      cvs.style.width = `${width}px`;
      cvs.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncFlakeCount(true);
    };

    const pushTransient = (p: BurstParticle) => {
      if (bursts.length >= maxTransientParticles) bursts.shift();
      bursts.push(p);
    };

    const emitBurst = (x: number, y: number, count: number, palette: readonly string[]) => {
      if (fallbackLevel >= 3) return;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 55 + Math.random() * 145;
        pushTransient({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 20,
          size: 1.8 + Math.random() * 2.4,
          age: 0,
          life: 0.45 + Math.random() * 0.35,
          color: palette[i % palette.length],
          mode: "burst"
        });
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prevX = pointer.lastX;
      const prevY = pointer.lastY;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
      pointer.active = true;
      if (prevX > -500) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        const spd = Math.hypot(dx, dy);
        if (spd > 14) {
          gustX = Math.max(-140, Math.min(140, gustX + dx * 1.4));
          gustY = Math.max(-60, Math.min(60, gustY + dy * 0.5));
        }
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.x = -999;
      pointer.y = -999;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      const isControl = Boolean(target?.closest("a, button, [role='button']"));
      if (isControl) {
        emitBurst(e.clientX, e.clientY, isMobile ? 12 : 18, ["#3FBFAD", "#F28C28", "#7CE8DA"]);
      } else {
        // Scatter nearby snowflakes outward on tap/click
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          const dx = f.x - e.clientX;
          const dy = f.y - e.clientY;
          const d = Math.hypot(dx, dy);
          if (d < 150 && d > 0.1) {
            const push = ((150 - d) / 150) * 140;
            f.vx += (dx / d) * push;
            f.vy += (dy / d) * push;
          }
        }
      }
    };

    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollY;
      lastScrollY = y;
      if (Math.abs(dy) > 4) {
        gustX = Math.max(-120, Math.min(120, gustX + Math.sin(y * 0.01) * Math.min(30, Math.abs(dy) * 0.5)));
        gustY = Math.max(-90, Math.min(90, gustY - dy * 0.8));
      }
    };

    const onHeadingEvent = (ev: Event) => {
      if (fallbackLevel >= 3) return;
      const detail = (ev as CustomEvent<HeadingParticleDetail>).detail;
      if (!detail || !detail.text || detail.rect.width < 20) return;

      const sampleW = Math.min(360, Math.max(120, Math.round(detail.rect.width * 0.5)));
      const sampleH = Math.min(90, Math.max(28, Math.round(detail.rect.height * 0.5)));
      const off = document.createElement("canvas");
      off.width = sampleW;
      off.height = sampleH;
      const oCtx = off.getContext("2d", { willReadFrequently: true });
      if (!oCtx) return;

      oCtx.fillStyle = "#ffffff";
      oCtx.font = `800 ${Math.max(14, Math.round(sampleH * 0.42))}px sans-serif`;
      oCtx.textBaseline = "middle";
      oCtx.fillText(detail.text.slice(0, 40), 4, sampleH * 0.5, sampleW - 8);
      const data = oCtx.getImageData(0, 0, sampleW, sampleH).data;
      const step = isMobile ? 5 : 4;
      const cap = isMobile ? 75 : 160;
      let added = 0;

      for (let y = 0; y < sampleH && added < cap; y += step) {
        for (let x = 0; x < sampleW && added < cap; x += step) {
          if (data[(y * sampleW + x) * 4 + 3] > 140) {
            const tx = detail.rect.left + (x / sampleW) * detail.rect.width;
            const ty = detail.rect.top + (y / sampleH) * detail.rect.height;
            pushTransient({
              x: tx + (Math.random() - 0.5) * 140,
              y: ty + (Math.random() - 0.5) * 80,
              tx,
              ty,
              vx: 0,
              vy: 0,
              size: isMobile ? 1.8 : 2.1,
              age: 0,
              life: 0.72,
              color: added % 3 === 0 ? "#F28C28" : added % 2 === 0 ? "#3FBFAD" : detail.dark ? "#F5F7F7" : "#0B2225",
              mode: "converge"
            });
            added++;
          }
        }
      }
    };

    const onCardEvent = (ev: Event) => {
      if (fallbackLevel >= 3) return;
      const detail = (ev as CustomEvent<CardParticleDetail>).detail;
      if (!detail || detail.rect.width < 40) return;
      const count = isMobile ? 16 : 30;
      for (let i = 0; i < count; i++) {
        const edge = i % 4;
        const t = Math.random();
        const tx =
          edge === 0 || edge === 2
            ? detail.rect.left + t * detail.rect.width
            : edge === 1
              ? detail.rect.left + detail.rect.width
              : detail.rect.left;
        const ty =
          edge === 1 || edge === 3
            ? detail.rect.top + t * detail.rect.height
            : edge === 0
              ? detail.rect.top
              : detail.rect.top + detail.rect.height;
        pushTransient({
          x: tx + (Math.random() - 0.5) * 70,
          y: ty + (Math.random() - 0.5) * 55,
          tx,
          ty,
          vx: 0,
          vy: 0,
          size: 2.2,
          age: 0,
          life: 0.7,
          color: i % 2 === 0 ? "#3FBFAD" : "#F28C28",
          mode: "converge"
        });
      }
    };

    const onSweepEvent = (ev: Event) => {
      if (fallbackLevel >= 3) return;
      const detail = (ev as CustomEvent<SweepParticleDetail>).detail;
      if (!detail) return;
      const count = isMobile ? 36 : 84;
      for (let i = 0; i < count; i++) {
        const x = (i / count) * width + (Math.random() - 0.5) * 16;
        pushTransient({
          x,
          y: detail.y + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 90 + 45,
          vy: -40 - Math.random() * 80,
          size: 2.4 + Math.random() * 2.8,
          age: 0,
          life: 0.65 + Math.random() * 0.35,
          color: i % 4 === 0 ? "#F28C28" : i % 2 === 0 ? "#3FBFAD" : detail.fromLight ? "#CFE3E6" : "#E5F2F2",
          mode: "burst"
        });
      }
    };

    const tick = (nowMs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        lastFrameMs = nowMs;
        return;
      }

      const rawDt = (nowMs - lastFrameMs) * 0.001;
      lastFrameMs = nowMs;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      // Rolling FPS fallback check (2 seconds below 40fps triggers step-down)
      if (rawDt > 0.001 && rawDt < 0.1) {
        avgFps = avgFps * 0.92 + (1 / rawDt) * 0.08;
        if (avgFps < 40) {
          lowFpsAccumMs += rawDt * 1000;
          if (lowFpsAccumMs > 2000 && fallbackLevel < 3) {
            fallbackLevel += 1;
            lowFpsAccumMs = 0;
            syncFlakeCount(false);
          }
        } else {
          lowFpsAccumMs = Math.max(0, lowFpsAccumMs - rawDt * 500);
        }
      }

      if (fallbackLevel >= 3) {
        ctx.clearRect(0, 0, width, height);
        return;
      }

      if (nowMs - lastLumCheckMs > 160) {
        lastLumCheckMs = nowMs;
        targetLightMix = detectViewportIsLight(themeRef.current === "dark") ? 1 : 0;
      }
      // Smooth ~300ms transition between light & dark snow palette
      const colorLerp = Math.min(1, dt / 0.3);
      isLightMix += (targetLightMix - isLightMix) * colorLerp;

      if (nowMs >= nextWindShiftMs) {
        windTarget = (Math.random() - 0.5) * 42;
        nextWindShiftMs = nowMs + 8000 + Math.random() * 7000;
      }
      windAngle += (windTarget - windAngle) * dt * 0.4;
      gustX *= Math.exp(-1.6 * dt);
      gustY *= Math.exp(-1.6 * dt);

      ctx.clearRect(0, 0, width, height);

      const elapsed = nowMs * 0.001;
      const enableBlur = fallbackLevel < 2;

      // 1) Draw adaptive site-wide snowflakes
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const sway = Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;

        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 120 && dist > 0.1) {
            const push = ((120 - dist) / 120) * 180 * dt;
            f.vx += (dx / dist) * push;
            f.vy += (dy / dist) * push * 0.6;
          }
        }

        f.vx *= Math.exp(-2.8 * dt);
        f.x += (f.vx + f.driftSpeedX + sway * 0.35 + windAngle + gustX * (0.45 + f.depth * 0.15)) * dt;
        f.y += (f.vy + gustY * (0.25 + f.depth * 0.1)) * dt;
        f.rot += f.rotSpeed * dt;

        if (f.y > height + f.radius * 2) {
          f.y = -f.radius * 2;
          f.x = Math.random() * width;
          f.vx = 0;
        }
        if (f.x > width + f.radius * 2) f.x = -f.radius * 1.5;
        if (f.x < -f.radius * 2) f.x = width + f.radius * 1.5;

        const twinkle = 0.8 + 0.2 * Math.sin(elapsed * 2.0 + f.twinklePhase);
        const alpha = Math.min(f.depth === 3 ? 0.25 : 0.85, f.baseAlpha * twinkle);
        const tier = enableBlur ? f.depth : 3;
        const drawRadius = f.radius;
        const drawSize = drawRadius * 2;
        const darkImg = darkTierSprites[tier];
        const lightImg = lightTierSprites[tier];

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        if (isLightMix < 0.98) {
          ctx.globalAlpha = alpha * (1 - isLightMix);
          ctx.drawImage(darkImg, -drawRadius, -drawRadius, drawSize, drawSize);
        }
        if (isLightMix > 0.02) {
          ctx.globalAlpha = alpha * isLightMix;
          ctx.drawImage(lightImg, -drawRadius, -drawRadius, drawSize, drawSize);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // 2) Draw button bursts, heading particle formations, card clouds & band sweeps
      for (let i = bursts.length - 1; i >= 0; i--) {
        const p = bursts[i];
        p.age += dt;
        const t = Math.min(1, p.age / p.life);
        if (t >= 1) {
          bursts.splice(i, 1);
          continue;
        }
        if (p.mode === "converge" && p.tx !== undefined && p.ty !== undefined) {
          p.x += (p.tx - p.x) * Math.min(1, dt * 8.5);
          p.y += (p.ty - p.y) * Math.min(1, dt * 8.5);
          ctx.globalAlpha = t < 0.72 ? 0.92 : (1 - t) / 0.28;
        } else {
          p.vx *= Math.exp(-3.4 * dt);
          p.vy += 90 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.globalAlpha = 1 - t;
        }
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.mode === "converge" ? 1 : 1 - t * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("sevaconnect:particle-heading", onHeadingEvent);
    window.addEventListener("sevaconnect:particle-card", onCardEvent);
    window.addEventListener("sevaconnect:particle-sweep", onSweepEvent);

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("sevaconnect:particle-heading", onHeadingEvent);
      window.removeEventListener("sevaconnect:particle-card", onCardEvent);
      window.removeEventListener("sevaconnect:particle-sweep", onSweepEvent);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-particle-overlay="true"
      className="no-print pointer-events-none fixed inset-0 z-[15] h-full w-full"
    />
  );
}
