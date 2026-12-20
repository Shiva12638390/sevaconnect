import { Link } from "react-router-dom";
import { ArrowUpRight, Compass, Layers, MessageSquareQuote, Sparkles } from "lucide-react";
import { useLenis } from "../../lib/lenis";

export function FloatingPillMenu() {
  const lenis = useLenis();

  const jumpTo = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (lenis) {
      lenis.scrollTo(target, { offset: -72, duration: 1.0 });
    } else {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <nav
      aria-label="Floating quick section menu"
      className="no-print fixed bottom-4 left-1/2 z-30 max-w-[calc(100vw-1rem)] -translate-x-1/2"
    >
      <div className="flex items-center gap-1 rounded-full border border-teal-500/30 bg-white/90 p-1.5 shadow-xl backdrop-blur-xl dark:border-teal-400/25 dark:bg-[#0b181c]/90">
        <button
          type="button"
          onClick={() => jumpTo("hero")}
          className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300 sm:inline-flex"
        >
          <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>Top</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("features")}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
        >
          <Layers className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>Pillars</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("vanta-dots")}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
        >
          <span className="h-2 w-2 rounded-full bg-gradient-to-tr from-teal-400 to-ember-500" />
          <span>Showcase</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("nearby-grid")}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
        >
          <Compass className="h-3.5 w-3.5 text-ember-500" />
          <span>Nearby</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("voices")}
          className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300 md:inline-flex"
        >
          <MessageSquareQuote className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>Voices</span>
        </button>

        <Link
          to="/register"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.97]"
        >
          <span>Apply</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </nav>
  );
}
