import { useRef, useState } from "react";
import { MapPin, Users, Calendar, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { gsap, useGSAP } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

type DriveCategory = "All" | "Environment" | "Education" | "Health" | "Disaster";

interface ShowcaseDrive {
  id: string;
  category: Exclude<DriveCategory, "All">;
  title: string;
  ngo: string;
  city: string;
  dateLabel: string;
  confirmed: number;
  required: number;
  accentBg: string;
  summary: string;
}

const CATEGORIES: DriveCategory[] = ["All", "Environment", "Education", "Health", "Disaster"];

const SHOWCASE_DRIVES: ShowcaseDrive[] = [
  {
    id: "lake-restoration",
    category: "Environment",
    title: "Bellandur Catchment & Sapling Grid",
    ngo: "GreenPulse Civic Trust",
    city: "Bengaluru, KA",
    dateLabel: "Sun · 07:00 IST",
    confirmed: 68,
    required: 80,
    accentBg: "from-teal-500/20 via-emerald-500/10 to-transparent",
    summary: "Native wetland buffer restoration with signed QR attendance and geotagged tree logs."
  },
  {
    id: "stem-mentors",
    category: "Education",
    title: "Evening STEM & Reading Circle",
    ngo: "AshaKiran Learning Collective",
    city: "Pune, MH",
    dateLabel: "Sat · 16:30 IST",
    confirmed: 34,
    required: 40,
    accentBg: "from-orange-500/20 via-amber-500/10 to-transparent",
    summary: "Small-group mentorship for Classes 6-9 with instant Kannada and Marathi worksheet packs."
  },
  {
    id: "health-screening",
    category: "Health",
    title: "Mobile Vision & Anemia Screening Camp",
    ngo: "Swasthya Mitra Foundation",
    city: "Chennai, TN",
    dateLabel: "Wed · 09:00 IST",
    confirmed: 46,
    required: 50,
    accentBg: "from-rose-500/20 via-pink-500/10 to-transparent",
    summary: "Doorstep registration intake paired with geofenced coordinator triage stations."
  },
  {
    id: "monsoon-preparedness",
    category: "Disaster",
    title: "Ward Relief Kit Staging & Triage",
    ngo: "NagarSahayak Response Net",
    city: "Kochi, KL",
    dateLabel: "Fri · 08:30 IST",
    confirmed: 92,
    required: 100,
    accentBg: "from-cyan-500/20 via-teal-500/10 to-transparent",
    summary: "Rapid-dispatch flood relief inventory audit locked inside 100m depot geofences."
  }
];

/**
 * MochaAndMiso-inspired GSAP tab-filterable mission grid paired with Sencruzo gradient fill bars.
 */
export function FilterableDrivesDeck() {
  const [selectedCategory, setSelectedCategory] = useState<DriveCategory>("All");
  const gridRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  const visibleDrives =
    selectedCategory === "All"
      ? SHOWCASE_DRIVES
      : SHOWCASE_DRIVES.filter((d) => d.category === selectedCategory);

  useGSAP(
    () => {
      if (reducedMotion || !gridRef.current) return;
      const cards = gsap.utils.toArray<HTMLElement>(".filter-drive-card", gridRef.current);
      if (cards.length === 0) return;

      gsap.fromTo(
        cards,
        { opacity: 0, y: 20, scale: 0.97 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.48,
          stagger: 0.06,
          ease: "power3.out",
          clearProps: "transform"
        }
      );
    },
    { scope: gridRef, dependencies: [selectedCategory, reducedMotion] }
  );

  return (
    <section
      id="curated-missions"
      className="relative z-10 border-t border-border/70 bg-[#FAF6F0] px-4 py-20 text-[#181f20] dark:bg-[#081519] dark:text-slate-100 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-teal-800 dark:text-teal-300">
              <span className="h-2 w-2 rounded-full bg-orange-500" />
              <span>Filterable Field Directory</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Explore Active Mission Verticals
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Mission categories"
            className="flex max-w-full items-center gap-2 overflow-x-auto pb-1 snap-x snap-mandatory"
          >
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`snap-start shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                    active
                      ? "border-teal-800 bg-teal-800 text-white shadow-md dark:border-teal-400 dark:bg-teal-500 dark:text-[#041013]"
                      : "border-border bg-white/80 text-foreground/80 hover:border-teal-600 hover:text-teal-900 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        <div ref={gridRef} className="grid gap-6 md:grid-cols-2">
          {visibleDrives.map((drive) => {
            const pct = Math.min(100, Math.round((drive.confirmed / drive.required) * 100));
            return (
              <article
                key={drive.id}
                data-cursor="Inspect"
                className="filter-drive-card group relative overflow-hidden rounded-3xl border border-border/80 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:bg-[#0d1c21]"
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${drive.accentBg} opacity-75`}
                />
                <div className="relative z-10 flex h-full flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full border border-teal-700/25 bg-teal-500/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-800 dark:border-teal-400/30 dark:text-teal-300">
                        {drive.category}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5 text-orange-500" />
                        <span>{drive.dateLabel}</span>
                      </span>
                    </div>

                    <h3 className="font-display text-2xl font-bold tracking-tight">
                      {drive.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{drive.summary}</p>
                  </div>

                  <div className="space-y-4">
                    {/* Sencruzo gradient shift fill meter */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Users className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          <span>
                            {drive.confirmed} / {drive.required} Volunteers Confirmed
                          </span>
                        </span>
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0f766e] via-[#14b8a6] to-[#f97316] transition-all duration-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border/70 pt-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 text-orange-500" />
                        <span>
                          {drive.ngo} · {drive.city}
                        </span>
                      </span>
                      <Link
                        to="/nearby"
                        className="inline-flex items-center gap-1 font-semibold text-teal-700 transition group-hover:translate-x-0.5 dark:text-teal-300"
                      >
                        <span>View Nearby</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
