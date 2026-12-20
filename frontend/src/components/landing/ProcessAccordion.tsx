import { useState } from "react";
import { Compass, CalendarCheck, QrCode, FileCheck2, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

interface ProcessStep {
  num: string;
  title: string;
  kicker: string;
  summary: string;
  deliverables: string[];
  metric: string;
  href: string;
  cta: string;
  accentHex: string;
  icon: typeof Compass;
}

const PROCESS_STEPS: ProcessStep[] = [
  {
    num: "01",
    title: "Discover Nearby",
    kicker: "Neighborhood Distance Matching",
    summary:
      "Volunteers locate nearby verified NGO drives using a live neighborhood map, India-restricted address search, and a distance slider.",
    deliverables: ["Live GPS radius filter", "GPS-denied city fallback", "Bookmark & capacity meter"],
    metric: "1km - 100km live radius",
    href: "/nearby",
    cta: "Open Nearby Map",
    accentHex: "#14b8a6",
    icon: Compass
  },
  {
    num: "02",
    title: "Zero-Conflict Shifts",
    kicker: "Validated Schedule Guardrails",
    summary:
      "Form validation and server checks enforce capacities (1-10,000), IST windows, overlapping registrations, and past-event lockouts.",
    deliverables: ["Time-window overlap detection", "Auto-close cron every 60s", "Instant status updates"],
    metric: "Zero stale shift leaks",
    href: "/events",
    cta: "Browse Initiatives",
    accentHex: "#f97316",
    icon: CalendarCheck
  },
  {
    num: "03",
    title: "Geofence & Signed QR",
    kicker: "Dual Field Attendance",
    summary:
      "On-site check-in works offline-first via cryptographic QR scan or uploaded PNG/JPG screenshot, plus automatic 100m geofence detection.",
    deliverables: ["Single-use event-bound QR", "Screenshot QR file decoder", "Logged manual override method"],
    metric: "100m precision zone",
    href: "/scanner",
    cta: "Inspect QR Flow",
    accentHex: "#fb7185",
    icon: QrCode
  },
  {
    num: "04",
    title: "Audited Impact Ledger",
    kicker: "Unicode PDF & Immutable Trail",
    summary:
      "Verified hours calculate strictly between check-in and check-out capped by shift end, reconciled cleanly with analytics and multilingual Noto PDFs.",
    deliverables: ["Noto Sans / Kannada / Devanagari PDF", "Before/after immutable audit log", "Raw-query reconciled analytics"],
    metric: "Single source of truth",
    href: "/reports",
    cta: "View Reports",
    accentHex: "#2dd4bf",
    icon: FileCheck2
  }
];

/**
 * Echo Design Studio-inspired 4-column interactive horizontal accordion (`flex-[3.4]` active vs `flex-1`),
 * gracefully adapting to vertical expanding cards on mobile viewports.
 */
export function ProcessAccordion() {
  const [activeIdx, setActiveIdx] = useState(0);

  return (
    <section
      id="process-accordion"
      className="relative z-10 border-t border-border/70 bg-[#081316]/90 px-4 py-20 text-white backdrop-blur-[2px] sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-orange-300">
              <span className="h-2 w-2 rounded-full bg-orange-400" />
              <span>Lifecycle Workflow</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">
              How Every Shift Runs Without Friction
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-300">
            Select any pillar below to expand its deliverables, safeguards, and live workspace path.
          </p>
        </div>

        <div className="flex flex-col gap-3 md:h-[430px] md:flex-row">
          {PROCESS_STEPS.map((step, idx) => {
            const isOpen = idx === activeIdx;
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                data-cursor={isOpen ? "Explore" : "Expand"}
                style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border transition-all duration-500 ${
                  isOpen
                    ? "border-teal-400/50 bg-[#0d1f24] shadow-2xl md:flex-[3.4]"
                    : "border-white/10 bg-[#091519]/90 hover:border-white/25 md:flex-[1]"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setActiveIdx(idx)}
                  className="flex h-full w-full flex-col justify-between p-6 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  <div className="flex w-full items-center justify-between gap-3">
                    <span
                      className="font-mono text-xs font-bold uppercase tracking-[0.22em]"
                      style={{ color: isOpen ? step.accentHex : "#94a3b8" }}
                    >
                      STEP {step.num}
                    </span>
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                        isOpen
                          ? "border-white/20 bg-white/10 text-white"
                          : "border-white/10 bg-white/[0.04] text-slate-300"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>

                  {isOpen ? (
                    <div className="mt-6 grid gap-6 md:grid-cols-[1.25fr,0.9fr] md:items-end">
                      <div className="space-y-3">
                        <p className="font-mono text-xs uppercase tracking-[0.18em] text-orange-300">
                          {step.kicker}
                        </p>
                        <h3 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                          {step.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-slate-300">{step.summary}</p>
                        <div className="pt-2">
                          <Link
                            to={step.href}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-2 rounded-full border border-teal-400/50 bg-teal-500/15 px-4 py-2 text-xs font-semibold text-teal-100 transition hover:bg-teal-500 hover:text-white"
                          >
                            <span>{step.cta}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">
                          KEY DELIVERABLES
                        </p>
                        <ul className="mt-2.5 space-y-2 text-xs text-slate-200">
                          {step.deliverables.map((d) => (
                            <li key={d} className="flex items-center gap-2">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: step.accentHex }}
                              />
                              <span>{d}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 border-t border-white/10 pt-3 font-mono text-[11px] text-teal-300">
                          {step.metric}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center justify-between md:mt-auto">
                      <h3 className="font-display text-lg font-bold text-slate-200">{step.title}</h3>
                      <span className="font-mono text-xs text-slate-400 md:hidden">+ Expand</span>
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
