import { useRef, useState } from "react";
import { Sparkles, Users, ShieldCheck, Radio } from "lucide-react";
import { gsap, DrawSVGPlugin, MotionPathPlugin, useGSAP } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const NODES = [
  {
    id: "volunteer",
    title: "Volunteer Flow",
    badge: "Field Discovery",
    icon: Users,
    accent: "text-teal-300",
    border: "border-teal-400/30",
    items: [
      "Blinkit-style map & India autocomplete",
      "Haversine radius filter & ETA badge",
      "Offline signed QR pass + gallery decode",
      "IST shift conflict & capacity lockout"
    ]
  },
  {
    id: "governance",
    title: "NGO Governance",
    badge: "Audit & PDFs",
    icon: ShieldCheck,
    accent: "text-orange-300",
    border: "border-orange-400/30",
    items: [
      "Every-60s IST auto-close cron job",
      "Window-capped hours + incomplete flags",
      "Noto Sans / Kannada / Devanagari PDF",
      "Immutable audit log with CSV export"
    ]
  },
  {
    id: "telemetry",
    title: "Field Telemetry",
    badge: "PWA & Defense",
    icon: Radio,
    accent: "text-rose-300",
    border: "border-rose-400/30",
    items: [
      "100m geofence auto check-in/out",
      "Logged QR / geofence / manual overrides",
      "Client + server Zod limits & XSS trim",
      "Role-guarded routes + rate limits"
    ]
  }
];

/**
 * Echooo-inspired central trigger node + SVG Bezier node-tree diagram animated via GSAP DrawSVG + MotionPath.
 */
export function EcosystemNodeGraph() {
  const containerRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [pulseCount, setPulseCount] = useState(0);

  useGSAP(
    () => {
      if (reducedMotion || !containerRef.current) return;

      const branches = gsap.utils.toArray<SVGPathElement>(".node-tree-branch", containerRef.current);
      if (branches.length > 0) {
        gsap.fromTo(
          branches,
          { drawSVG: "0%" },
          {
            drawSVG: "100%",
            duration: 1.05,
            stagger: 0.14,
            ease: "power3.out",
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top 78%",
              once: true
            }
          }
        );
      }

      const nodes = gsap.utils.toArray<HTMLElement>(".node-tree-card", containerRef.current);
      gsap.fromTo(
        nodes,
        { y: 24, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top 75%",
            once: true
          }
        }
      );

      // Re-run packet bursts along the curved branches when user clicks the trigger pill
      if (pulseCount > 0) {
        branches.forEach((branch, idx) => {
          const dot = containerRef.current?.querySelector<SVGCircleElement>(`.node-tree-dot-${idx}`);
          if (dot) {
            gsap.fromTo(
              dot,
              { opacity: 1, scale: 1 },
              {
                motionPath: {
                  path: branch,
                  align: branch,
                  alignOrigin: [0.5, 0.5]
                },
                duration: 0.9,
                ease: "power2.inOut",
                onComplete: () => {
                  gsap.set(dot, { opacity: 0 });
                }
              }
            );
          }
        });
      }
      MotionPathPlugin.toString();
      DrawSVGPlugin.toString();
    },
    { scope: containerRef, dependencies: [reducedMotion, pulseCount] }
  );

  return (
    <section
      id="ecosystem-graph"
      ref={containerRef}
      className="relative z-10 border-t border-border/60 bg-[#050d10]/88 px-4 py-20 text-white backdrop-blur-[2px] sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            data-cursor="Pulse"
            onClick={() => setPulseCount((c) => c + 1)}
            className="inline-flex items-center gap-2.5 rounded-full border border-teal-400/45 bg-teal-500/15 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-teal-200 shadow-[0_0_28px_rgba(20,184,166,0.28)] transition hover:border-orange-400/60 hover:bg-orange-500/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <Sparkles className="h-4 w-4 text-orange-400" />
            <span>SevaConnect Core Stack</span>
          </button>
          <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Every Module Wired to One Audited Truth
          </h2>
          <p className="mt-3 max-w-2xl text-sm text-slate-300">
            Click the Core Stack hub to dispatch telemetry packets across SevaConnect&apos;s verified field branches.
          </p>
        </div>

        {/* Desktop curved Bezier tree SVG (Echooo-inspired structural branching) */}
        <div className="mx-auto hidden max-w-5xl md:block">
          <svg viewBox="0 0 900 110" className="h-24 w-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="sevaNodeGrad" x1="0" y1="0" x2="900" y2="110" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#14b8a6" />
                <stop offset="50%" stopColor="#fb7185" />
                <stop offset="100%" stopColor="#f97316" />
              </linearGradient>
            </defs>

            <path
              className="node-tree-branch"
              d="M 450 4 C 450 56, 150 38, 150 102"
              fill="none"
              stroke="url(#sevaNodeGrad)"
              strokeWidth="2"
              strokeOpacity="0.7"
            />
            <path
              className="node-tree-branch"
              d="M 450 4 L 450 102"
              fill="none"
              stroke="url(#sevaNodeGrad)"
              strokeWidth="2"
              strokeOpacity="0.7"
            />
            <path
              className="node-tree-branch"
              d="M 450 4 C 450 56, 750 38, 750 102"
              fill="none"
              stroke="url(#sevaNodeGrad)"
              strokeWidth="2"
              strokeOpacity="0.7"
            />

            <circle cx="450" cy="4" r="4.5" fill="#14b8a6" />
            <circle cx="150" cy="102" r="4.5" fill="#14b8a6" />
            <circle cx="450" cy="102" r="4.5" fill="#fb7185" />
            <circle cx="750" cy="102" r="4.5" fill="#f97316" />

            <circle className="node-tree-dot-0" cx="450" cy="4" r="5" fill="#ffffff" style={{ opacity: 0 }} />
            <circle className="node-tree-dot-1" cx="450" cy="4" r="5" fill="#ffffff" style={{ opacity: 0 }} />
            <circle className="node-tree-dot-2" cx="450" cy="4" r="5" fill="#ffffff" style={{ opacity: 0 }} />
          </svg>
        </div>

        <div className="mt-8 grid gap-5 md:mt-0 md:grid-cols-3">
          {NODES.map((node) => {
            const Icon = node.icon;
            return (
              <div
                key={node.id}
                className={`node-tree-card rounded-3xl border ${node.border} bg-white/[0.04] p-6 backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:bg-white/[0.07]`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs uppercase tracking-[0.2em] text-slate-400">
                    {node.badge}
                  </span>
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ${node.accent}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-white">{node.title}</h3>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                  {node.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
