import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Minus } from "lucide-react";

const TESTIMONIAL_STORIES = [
  {
    index: "01",
    chapter: "Bengaluru Lakes Trust",
    quote:
      "Replacing paper muster rolls with SevaConnect signed QR tokens cut morning registration queues from forty minutes down to under ninety seconds.",
    author: "Ananya Deshmukh",
    role: "Field Director, Bengaluru",
    verifiedHours: "4,820 audited hrs"
  },
  {
    index: "02",
    chapter: "AshaKiran Literacy Net",
    quote:
      "Volunteers receive zero shift overlap conflicts, and our board downloads Kannada + Hindi compliance PDFs directly from audited IST check-out logs.",
    author: "Raghavendra Rao",
    role: "Program Lead, Mysuru",
    verifiedHours: "2,190 audited hrs"
  },
  {
    index: "03",
    chapter: "Coastal Relief Collective",
    quote:
      "Even when field connectivity drops near relief depots, cached offline passes verify safely on reconnect without losing a single attendance timestamp.",
    author: "Meera Nair",
    role: "Coordinator, Kochi",
    verifiedHours: "6,410 audited hrs"
  },
  {
    index: "04",
    chapter: "Swasthya Mitra Clinics",
    quote:
      "The 100-meter geofence confirmation with transparent manual override audit notes gave corporate CSR donors complete confidence in every report.",
    author: "Karthik Subramanian",
    role: "Operations Head, Chennai",
    verifiedHours: "3,750 audited hrs"
  },
  {
    index: "05",
    chapter: "SevaConnect Campus Chapter",
    quote:
      "India-restricted map pinning and radius filters help student volunteers discover weekend neighborhood drives just five minutes from hostel gates.",
    author: "Zoya Khan",
    role: "Student Lead, Pune",
    verifiedHours: "1,940 audited hrs"
  }
];

const FAQ_ITEMS = [
  {
    q: "How are volunteer hours prevented from double-counting or leaking across days?",
    a: "Every check-in and check-out record is scoped strictly to one event ID and its scheduled IST time window. A server cron runs every 60 seconds to close ended events, auto-flag incomplete check-outs, and cap verified durations at the official shift end."
  },
  {
    q: "Does QR check-in work without high-speed internet or camera access?",
    a: "Yes. Field coordinators can scan live via the rear camera or upload a PNG/JPG screenshot of a volunteer QR pass. Every signed single-use token is validated server-side against the active event and logged with the capture method (QR, geofence, or manual override)."
  },
  {
    q: "Can NGOs export PDF certificates with Kannada and Hindi names cleanly?",
    a: "SevaConnect embeds Noto Sans, Noto Sans Kannada, and Noto Sans Devanagari into generated PDFs so multi-language volunteer names, venue landmarks, and audited impact summaries render without missing-glyph boxes."
  },
  {
    q: "How does location pinning work if a volunteer declines browser GPS?",
    a: "Users can drag the Blinkit-style center pin anywhere on the map, search India locations via Photon/Nominatim autocomplete with manual landmark overrides, or enter a city manually in the Nearby Opportunities fallback."
  }
];

/**
 * Combines Humanise Digital's numbered 01/05 - 05/05 testimonial stage with
 * Echo Design Studio's hairline interactive FAQ accordion.
 */
export function ImpactVoicesAndFaq() {
  const [storyIdx, setStoryIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number>(0);

  const story = TESTIMONIAL_STORIES[storyIdx];

  const handlePrev = () =>
    setStoryIdx((i) => (i - 1 + TESTIMONIAL_STORIES.length) % TESTIMONIAL_STORIES.length);
  const handleNext = () =>
    setStoryIdx((i) => (i + 1) % TESTIMONIAL_STORIES.length);

  return (
    <section
      id="interactive-voices-faq"
      className="relative z-10 border-t border-border/70 bg-[#071216] px-4 py-20 text-white sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl space-y-20">
        {/* Humanise Digital 01/05 Interactive Partner Voices Stage */}
        <div className="rounded-[2rem] border border-white/10 bg-[#0b1b20]/90 p-6 shadow-2xl sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div className="flex items-center gap-3">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f97316]" />
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-slate-300">
                Partner Voices · {story.chapter}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-teal-300">
                {story.index} / 0{TESTIMONIAL_STORIES.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous partner story"
                  onClick={handlePrev}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:border-teal-400 hover:bg-teal-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next partner story"
                  onClick={handleNext}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:border-teal-400 hover:bg-teal-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr,0.75fr] lg:items-end">
            <blockquote className="font-display text-2xl font-bold leading-[1.25] tracking-tight text-white sm:text-3xl lg:text-4xl">
              &ldquo;{story.quote}&rdquo;
            </blockquote>

            <div className="space-y-4 rounded-2xl border border-white/10 bg-black/30 p-5">
              <div>
                <p className="font-display text-lg font-bold text-white">{story.author}</p>
                <p className="text-xs text-slate-300">{story.role}</p>
              </div>
              <div className="border-t border-white/10 pt-3">
                <span className="font-mono text-xs text-orange-300">{story.verifiedHours}</span>
              </div>
              <div className="flex gap-1.5 pt-1" role="tablist" aria-label="Story pagination">
                {TESTIMONIAL_STORIES.map((item, idx) => (
                  <button
                    key={item.index}
                    type="button"
                    role="tab"
                    aria-selected={idx === storyIdx}
                    aria-label={`Story ${item.index}`}
                    onClick={() => setStoryIdx(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === storyIdx ? "w-8 bg-teal-400" : "w-3 bg-white/20 hover:bg-white/40"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Echo Design Studio Hairline FAQ Accordion */}
        <div className="grid gap-10 lg:grid-cols-[0.85fr,1.35fr]">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-teal-300">
              <span className="h-2 w-2 rounded-full bg-orange-400" />
              <span>Operational Clarity</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Questions Teams Ask Before Launching
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Built cleanly around IST shift consistency, zero double-counting, offline field checks, and regional Unicode reports.
            </p>
          </div>

          <div className="divide-y divide-white/15 border-y border-white/15">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-start justify-between gap-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                  >
                    <span
                      className={`font-display text-lg font-semibold transition-colors sm:text-xl ${
                        isOpen ? "text-[#f97316]" : "text-white hover:text-teal-200"
                      }`}
                    >
                      {item.q}
                    </span>
                    <span className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/20 text-[#f97316]">
                      {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                  {isOpen ? (
                    <p className="mt-3 pr-8 text-sm leading-relaxed text-slate-300">{item.a}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
