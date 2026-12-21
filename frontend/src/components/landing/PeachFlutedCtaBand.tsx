import { MapPin } from "lucide-react";
import { MagneticButton } from "./MagneticButton";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const FLUTED_RIB_INDEXES = [0, 1, 2, 3, 4, 5] as const;

export interface PeachFlutedCtaBandProps {
  id?: string;
  className?: string;
}

/**
 * PeachWeb-inspired closing call-to-action band:
 * dark #0B0F10 panel framed by 6 vertical frosted ribs layered over softly drifting
 * luminous #3FBFAD teal and #F28C28 orange ambient shapes.
 */
export function PeachFlutedCtaBand({
  id = "join-community",
  className = ""
}: PeachFlutedCtaBandProps) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section
      id={id}
      className={`relative border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] sm:px-8 ${className}`}
    >
      <style>{`
        @keyframes sevaFlutedDriftA {
          0%, 100% { transform: translate3d(-6%, -4%, 0) scale(1); }
          50% { transform: translate3d(8%, 6%, 0) scale(1.08); }
        }
        @keyframes sevaFlutedDriftB {
          0%, 100% { transform: translate3d(6%, 5%, 0) scale(1.04); }
          50% { transform: translate3d(-7%, -6%, 0) scale(0.96); }
        }
        @keyframes sevaFlutedDriftC {
          0%, 100% { transform: translate3d(0%, 4%, 0) scale(0.98); }
          50% { transform: translate3d(5%, -5%, 0) scale(1.06); }
        }
        .seva-fluted-orb-a {
          animation: sevaFlutedDriftA 18s ease-in-out infinite;
          will-change: transform;
        }
        .seva-fluted-orb-b {
          animation: sevaFlutedDriftB 22s ease-in-out infinite;
          will-change: transform;
        }
        .seva-fluted-orb-c {
          animation: sevaFlutedDriftC 26s ease-in-out infinite;
          will-change: transform;
        }
        @media (prefers-reduced-motion: reduce) {
          .seva-fluted-orb-a,
          .seva-fluted-orb-b,
          .seva-fluted-orb-c {
            animation: none;
            will-change: auto;
          }
        }
      `}</style>

      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-white/15 bg-[#0B0F10] shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
        {/* Softly drifting luminous teal & orange ambient shapes behind the vertical ribs */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className={`absolute -left-20 -top-24 h-[26rem] w-[26rem] rounded-full bg-[#3FBFAD]/35 blur-[88px] ${
              reducedMotion ? "" : "seva-fluted-orb-a"
            }`}
          />
          <div
            className={`absolute -bottom-28 right-[-4rem] h-[28rem] w-[28rem] rounded-full bg-[#F28C28]/32 blur-[96px] ${
              reducedMotion ? "" : "seva-fluted-orb-b"
            }`}
          />
          <div
            className={`absolute left-[38%] top-[18%] h-[18rem] w-[22rem] rounded-full bg-[#3FBFAD]/22 blur-[76px] ${
              reducedMotion ? "" : "seva-fluted-orb-c"
            }`}
          />
        </div>

        {/* 6 vertical frosted ribs creating optical refraction over the ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-6"
        >
          {FLUTED_RIB_INDEXES.map((ribIdx) => (
            <div
              key={ribIdx}
              className={`h-full backdrop-blur-md ${
                ribIdx < 5 ? "border-r border-white/10" : ""
              }`}
              style={{
                background:
                  "linear-gradient(90deg, rgba(245,247,247,0.06) 0%, rgba(11,15,16,0.22) 38%, rgba(245,247,247,0.03) 76%, rgba(11,15,16,0.34) 100%)"
              }}
            />
          ))}
        </div>

        {/* Foreground editorial CTA copy & actions */}
        <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-6 py-20 text-center sm:px-12 sm:py-28">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3FBFAD]/35 bg-[#0B0F10]/70 px-4 py-1.5 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-[#F28C28]" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#3FBFAD] sm:text-sm">
              Every Neighborhood Matters
            </span>
          </div>

          <h2 className="mt-6 font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#F5F7F7] sm:text-6xl">
            Ready to serve{" "}
            <span className="font-serif font-medium italic text-[#F28C28]">together</span>?
          </h2>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#D8E2E4] sm:text-lg">
            Join verified volunteers and local nonprofits turning weekends into lasting neighborhood impact across India.
          </p>

          <div className="mt-9 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row sm:gap-4">
            <MagneticButton variant="primary" to="/register" cursorLabel="Apply">
              Apply to Volunteer
            </MagneticButton>
            <MagneticButton
              variant="secondary"
              to="/nearby"
              cursorLabel="Explore"
              icon={<MapPin className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />}
            >
              Explore Nearby Events
            </MagneticButton>
          </div>
        </div>
      </div>
    </section>
  );
}
