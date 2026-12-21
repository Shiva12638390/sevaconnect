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
      "Find verified NGO drives near you using a neighborhood map, India-wide address search, and a distance slider.",
    deliverables: ["GPS distance filter", "City search fallback", "Save drives & spot counts"],
    metric: "1km – 100km search radius",
    href: "/nearby",
    cta: "Open Nearby Map",
    accentHex: "#14b8a6",
    icon: Compass
  },
  {
    num: "02",
    title: "Zero-Conflict Shifts",
    kicker: "Schedule Safeguards",
    summary:
      "Automatic checks enforce volunteer limits (1–10,000), Indian time windows, overlapping bookings, and closed past events.",
    deliverables: ["Overlap protection", "Automatic closing after end time", "Clear status badges"],
    metric: "Accurate daily schedule",
    href: "/events",
    cta: "Browse Initiatives",
    accentHex: "#f97316",
    icon: CalendarCheck
  },
  {
    num: "03",
    title: "Location & QR Check-In",
    kicker: "Simple Field Attendance",
    summary:
      "Check in on site with a camera QR scan, an uploaded PNG/JPG pass screenshot, or automatic nearby arrival detection.",
    deliverables: ["One-time event QR pass", "Upload screenshot fallback", "Coordinator manual override"],
    metric: "100m arrival check",
    href: "/scanner",
    cta: "View Check-In",
    accentHex: "#fb7185",
    icon: QrCode
  },
  {
    num: "04",
    title: "Verified Impact Record",
    kicker: "Multilingual PDF & History",
    summary:
      "Verified hours count strictly between check-in and check-out within each shift, matching NGO reports and multilingual PDF certificates.",
    deliverables: ["English, Hindi & Kannada PDFs", "Complete change history", "Verified report totals"],
    metric: "One trusted record",
    href: "/reports",
    cta: "View Reports",
    accentHex: "#2dd4bf",
    icon: FileCheck2
  }
];

/**
 * 4-column expanding workflow accordion for desktop and vertical stack for mobile.
 */
export function ProcessAccordion() {
  const [activeIdx, setActiveIdx] = useState(0);

  return (
    <section
      id="process-accordion"
      className="relative z-10 border-t border-white/10 bg-[#081316] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] text-white sm:px-8"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-orange-300">
              <span className="h-2 w-2 rounded-full bg-orange-400" />
              <span>STEP-BY-STEP WORKFLOW</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold leading-[1.15] tracking-tight sm:text-5xl">
              How Every Shift Runs Without Friction
            </h2>
          </div>
          <p className="max-w-md text-base leading-relaxed text-slate-200 sm:text-[15px]">
            Select any step below to see what is included and open its page.
          </p>
        </div>

        <div className="flex flex-col gap-3 md:min-h-[430px] md:flex-row">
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
                    : "border-white/10 bg-[#091519] hover:border-white/25 md:flex-[1]"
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
                      className="font-mono text-xs font-bold uppercase tracking-[0.2em]"
                      style={{ color: isOpen ? step.accentHex : "#cbd5e1" }}
                    >
                      STEP {step.num}
                    </span>
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                        isOpen
                          ? "border-white/20 bg-white/10 text-white"
                          : "border-white/10 bg-white/[0.04] text-slate-200"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>

                  {isOpen ? (
                    <div className="mt-6 grid gap-6 md:grid-cols-[1.25fr,0.9fr] md:items-end">
                      <div className="space-y-3">
                        <p className="font-mono text-xs uppercase tracking-[0.16em] text-orange-300">
                          {step.kicker}
                        </p>
                        <h3 className="font-display text-2xl font-bold leading-[1.2] tracking-tight text-white sm:text-3xl">
                          {step.title}
                        </h3>
                        <p className="text-base leading-relaxed text-slate-200 sm:text-[15px]">{step.summary}</p>
                        <div className="pt-2">
                          <Link
                            to={step.href}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-2 rounded-full border border-teal-400/50 bg-teal-500/15 px-4 py-2 text-xs font-semibold text-teal-100 transition hover:bg-teal-500 hover:text-[#0B0F10]"
                          >
                            <span>{step.cta}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-white/10 bg-black/35 p-4">
                        <p className="font-mono text-xs uppercase tracking-[0.16em] text-slate-300">
                          KEY HIGHLIGHTS
                        </p>
                        <ul className="mt-3 space-y-2 text-sm text-slate-100">
                          {step.deliverables.map((d) => (
                            <li key={d} className="flex items-center gap-2">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: step.accentHex }}
                              />
                              <span>{d}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 border-t border-white/10 pt-3 font-mono text-xs text-teal-200">
                          {step.metric}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center justify-between md:mt-auto">
                      <h3 className="font-display text-lg font-bold text-slate-100">{step.title}</h3>
                      <span className="font-mono text-xs text-slate-300 md:hidden">+ Expand</span>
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
