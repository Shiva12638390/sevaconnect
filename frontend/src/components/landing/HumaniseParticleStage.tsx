import { useEffect, useRef, useState } from "react";
import type * as THREE_TYPE from "three";
import { buildCivicMorphTargets, PARTICLE_COUNT } from "./civicParticleMorphs";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export default function HumaniseParticleStage() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [webglActive, setWebglActive] = useState(false);

  useEffect(() => {
    const updateRail = () => {
      if (!progressBarRef.current) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      progressBarRef.current.style.transform = `scaleX(${pct.toFixed(4)})`;
    };
    updateRail();
    window.addEventListener("scroll", updateRail, { passive: true });
    window.addEventListener("resize", updateRail, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateRail);
      window.removeEventListener("resize", updateRail);
    };
  }, []);

  useEffect(() => {
    const container = hostRef.current;
    const nav =
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { connection?: { saveData?: boolean } })
        : undefined;
    const saveData = Boolean(nav?.connection?.saveData);

    // Skip WebGL ONLY for real prefers-reduced-motion or browser saveData preference
    if (!container || reducedMotion || saveData) {
      setWebglActive(false);
      return;
    }

    const cores = typeof navigator !== "undefined" ? (navigator.hardwareConcurrency ?? 4) : 4;
    const isNarrowViewport = typeof window !== "undefined" && window.innerWidth < 768;
    const activeCount = isNarrowViewport ? 600 : cores <= 2 ? 800 : PARTICLE_COUNT;

    let cancelled = false;
    let rafId = 0;
    let cleanupFn: (() => void) | null = null;

    const init = async () => {
      try {
        const threeMod = await import("three");
        const THREE: typeof THREE_TYPE =
          (threeMod as { default?: typeof THREE_TYPE }).default ??
          (threeMod as typeof THREE_TYPE);
        if (cancelled || !hostRef.current) return;

        const renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: false,
          powerPreference: "high-performance"
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isNarrowViewport ? 1.25 : 1.75));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
        renderer.domElement.setAttribute("aria-hidden", "true");
        hostRef.current.innerHTML = "";
        hostRef.current.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const fov = 46;
        const camera = new THREE.PerspectiveCamera(
          fov,
          window.innerWidth / Math.max(1, window.innerHeight),
          0.1,
          60
        );
        camera.position.set(0, 0.3, isNarrowViewport ? 10.6 : 8.4);

        const darkStates = buildCivicMorphTargets(activeCount, "dark");
        const lightStates = buildCivicMorphTargets(activeCount, "light");
        let isDarkTheme = document.documentElement.classList.contains("dark");
        const initialStates = isDarkTheme ? darkStates : lightStates;

        const currentPos = new Float32Array(initialStates[0].pos);
        const currentCol = new Float32Array(initialStates[0].col);

        const geometry = new THREE.BufferGeometry();
        const posAttr = new THREE.BufferAttribute(currentPos, 3);
        const colAttr = new THREE.BufferAttribute(currentCol, 3);
        geometry.setAttribute("position", posAttr);
        geometry.setAttribute("color", colAttr);

        // Crisp radial stipple sprite drawn in-memory (works identically across light & dark)
        const dotCanvas = document.createElement("canvas");
        dotCanvas.width = 64;
        dotCanvas.height = 64;
        const dctx = dotCanvas.getContext("2d");
        if (dctx) {
          const grad = dctx.createRadialGradient(32, 32, 2, 32, 32, 30);
          grad.addColorStop(0, "rgba(255,255,255,1)");
          grad.addColorStop(0.28, "rgba(255,255,255,0.95)");
          grad.addColorStop(0.55, "rgba(255,255,255,0.52)");
          grad.addColorStop(1, "rgba(255,255,255,0)");
          dctx.fillStyle = grad;
          dctx.fillRect(0, 0, 64, 64);
        }
        const spriteTex = new THREE.CanvasTexture(dotCanvas);

        const material = new THREE.PointsMaterial({
          size: isDarkTheme ? 0.18 : 0.165,
          map: spriteTex,
          vertexColors: true,
          transparent: true,
          opacity: isDarkTheme ? 0.92 : 0.86,
          depthWrite: false,
          blending: THREE.NormalBlending,
          sizeAttenuation: true
        });

        const points = new THREE.Points(geometry, material);
        scene.add(points);

        const themeObserver = new MutationObserver(() => {
          isDarkTheme = document.documentElement.classList.contains("dark");
          material.size = isDarkTheme ? 0.18 : 0.165;
          material.opacity = isDarkTheme ? 0.92 : 0.86;
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class"]
        });

        const pointer = {
          x: 0,
          y: 0,
          tx: 0,
          ty: 0,
          vx: 0,
          vy: 0,
          active: false,
          down: false
        };
        let isHidden = document.hidden;

        const onPointerMove = (e: PointerEvent) => {
          const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
          const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
          pointer.vx = nx - pointer.tx;
          pointer.vy = ny - pointer.ty;
          pointer.tx = nx;
          pointer.ty = ny;
          pointer.active = true;
        };

        const onPointerDown = () => {
          pointer.down = true;
        };

        const onPointerUp = () => {
          pointer.down = false;
        };

        const onPointerLeave = () => {
          pointer.active = false;
          pointer.down = false;
        };

        const onResize = () => {
          const w = window.innerWidth;
          const h = window.innerHeight;
          const narrow = w < 768;
          camera.aspect = w / Math.max(1, h);
          camera.position.z = narrow ? 10.6 : 8.4;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.25 : 1.75));
          renderer.setSize(w, h);
        };

        const onVisibility = () => {
          isHidden = document.hidden;
        };

        window.addEventListener("pointermove", onPointerMove, { passive: true });
        window.addEventListener("pointerdown", onPointerDown, { passive: true });
        window.addEventListener("pointerup", onPointerUp, { passive: true });
        window.addEventListener("blur", onPointerLeave);
        document.documentElement.addEventListener("mouseleave", onPointerLeave);
        window.addEventListener("resize", onResize, { passive: true });
        document.addEventListener("visibilitychange", onVisibility);

        setWebglActive(true);
        const clockStart = performance.now();
        let lastFrameTime = clockStart;
        let scrollSmoothed = 0;

        const tick = (now: number) => {
          if (cancelled) return;
          rafId = window.requestAnimationFrame(tick);
          if (isHidden) {
            lastFrameTime = now;
            return;
          }

          const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) * 0.001));
          lastFrameTime = now;
          const elapsed = (now - clockStart) * 0.001;

          const ptrAlpha = 1 - Math.exp(-8.5 * dt);
          const morphAlpha = 1 - Math.exp(-10.5 * dt);
          const scrollAlpha = 1 - Math.exp(-13 * dt);

          pointer.x += (pointer.tx - pointer.x) * ptrAlpha;
          pointer.y += (pointer.ty - pointer.y) * ptrAlpha;
          pointer.vx *= 0.88;
          pointer.vy *= 0.88;

          const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const scrollTarget = Math.min(1, Math.max(0, window.scrollY / maxScroll));
          scrollSmoothed += (scrollTarget - scrollSmoothed) * scrollAlpha;

          // Continuous 5-chapter interpolation across full scroll length
          const activeStates = isDarkTheme ? darkStates : lightStates;
          const scaled = scrollSmoothed * (activeStates.length - 1);
          const idxA = Math.min(activeStates.length - 2, Math.floor(scaled));
          const idxB = idxA + 1;
          const rawF = scaled - idxA;
          const f = rawF * rawF * (3 - 2 * rawF);

          const posA = activeStates[idxA].pos;
          const posB = activeStates[idxB].pos;
          const colA = activeStates[idxA].col;
          const colB = activeStates[idxB].col;

          // Project pointer accurately into world space at z = 0
          const halfH = Math.tan(((fov * 0.5) * Math.PI) / 180) * camera.position.z;
          const halfW = halfH * camera.aspect;
          const worldMouseX = pointer.x * halfW;
          const worldMouseY = pointer.y * halfH;

          const speedBoost = Math.min(1, Math.hypot(pointer.vx, pointer.vy) * 14);
          const radius = pointer.down ? 2.75 : 2.15;
          const radiusSq = radius * radius;
          const forceScale = pointer.down ? 1.55 : 1.0;

          for (let i = 0; i < activeCount; i++) {
            const i3 = i * 3;
            const driftX = Math.sin(elapsed * 0.7 + i * 0.07) * 0.045;
            const driftY = Math.cos(elapsed * 0.6 + i * 0.09) * 0.045;

            let tx = posA[i3] + (posB[i3] - posA[i3]) * f + driftX;
            let ty = posA[i3 + 1] + (posB[i3 + 1] - posA[i3 + 1]) * f + driftY;
            let tz = posA[i3 + 2] + (posB[i3 + 2] - posA[i3 + 2]) * f;

            let tr = colA[i3] + (colB[i3] - colA[i3]) * f;
            let tg = colA[i3 + 1] + (colB[i3 + 1] - colA[i3 + 1]) * f;
            let tb = colA[i3 + 2] + (colB[i3 + 2] - colA[i3 + 2]) * f;

            // Echooo radial cavity + tangential vortex swirl around cursor
            if (pointer.active) {
              const dx = tx - worldMouseX;
              const dy = ty - worldMouseY;
              const distSq = dx * dx + dy * dy;
              if (distSq < radiusSq && distSq > 0.0001) {
                const dist = Math.sqrt(distSq);
                const falloff = 0.5 * (1 + Math.cos((Math.PI * dist) / radius));
                const nx = dx / dist;
                const ny = dy / dist;
                const radialPush = falloff * 1.15 * forceScale;
                const swirlPush = falloff * (0.44 + speedBoost * 0.45) * forceScale;

                tx += nx * radialPush - ny * swirlPush;
                ty += ny * radialPush + nx * swirlPush;
                tz += falloff * 0.85 * forceScale;

                // Subtle ember/teal rim shimmer near pointer cavity
                const boost = falloff * 0.3;
                if (isDarkTheme) {
                  tr = Math.min(1, tr + boost * 0.45);
                  tg = Math.min(1, tg + boost * 0.28);
                  tb = Math.min(1, tb + boost * 0.15);
                } else {
                  tr = Math.min(1, tr + boost * 0.38);
                  tg = Math.max(0, tg - boost * 0.08);
                  tb = Math.max(0, tb - boost * 0.12);
                }
              }
            }

            currentPos[i3] += (tx - currentPos[i3]) * morphAlpha;
            currentPos[i3 + 1] += (ty - currentPos[i3 + 1]) * morphAlpha;
            currentPos[i3 + 2] += (tz - currentPos[i3 + 2]) * morphAlpha;

            currentCol[i3] += (tr - currentCol[i3]) * morphAlpha;
            currentCol[i3 + 1] += (tg - currentCol[i3 + 1]) * morphAlpha;
            currentCol[i3 + 2] += (tb - currentCol[i3 + 2]) * morphAlpha;
          }

          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;

          points.rotation.y = pointer.x * 0.15 + Math.sin(elapsed * 0.2) * 0.06;
          points.rotation.x = -pointer.y * 0.09 + (0.04 - scrollSmoothed * 0.11);
          renderer.render(scene, camera);
        };

        rafId = window.requestAnimationFrame(tick);

        cleanupFn = () => {
          themeObserver.disconnect();
          window.cancelAnimationFrame(rafId);
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerdown", onPointerDown);
          window.removeEventListener("pointerup", onPointerUp);
          window.removeEventListener("blur", onPointerLeave);
          document.documentElement.removeEventListener("mouseleave", onPointerLeave);
          window.removeEventListener("resize", onResize);
          document.removeEventListener("visibilitychange", onVisibility);
          geometry.dispose();
          material.dispose();
          spriteTex.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
          }
        };
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn("[HumaniseParticleStage] WebGL unavailable, keeping CSS glow fallback:", err);
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      cleanupFn?.();
    };
  }, [reducedMotion]);

  return (
    <>
      <div
        aria-hidden="true"
        data-webgl-stage={webglActive ? "active" : "fallback"}
        className="pointer-events-none fixed inset-0 z-[5] overflow-hidden opacity-95"
      >
        <div
          ref={hostRef}
          className="h-full w-full"
          style={
            webglActive
              ? undefined
              : {
                  backgroundImage:
                    "radial-gradient(circle at 75% 22%, rgba(20,184,166,0.14), transparent 42%), radial-gradient(circle at 22% 76%, rgba(249,115,22,0.12), transparent 40%)"
                }
          }
        />
      </div>

      {/* Humanise-inspired persistent bottom scroll progress hairline rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-40 h-[3px] bg-transparent"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-[#f97316] via-[#fb7185] to-[#14b8a6]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
    </>
  );
}
