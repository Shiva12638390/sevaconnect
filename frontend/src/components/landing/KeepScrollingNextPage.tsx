import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export function KeepScrollingNextPage({
  nextPath = "/nearby",
  labelEn = "Find drives near you"
}: {
  nextPath?: string;
  labelEn?: string;
}) {
  return (
    <section
      aria-label="Find volunteer opportunities near you"
      className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] text-center text-[#F5F7F7] sm:px-8"
    >
      <div className="mx-auto max-w-3xl space-y-5">
        <h2 className="font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#F5F7F7] sm:text-5xl">
          {labelEn === "nearby map" ? "Find drives near you" : labelEn}
        </h2>
        <p className="mx-auto max-w-xl text-base leading-relaxed text-[#D2DCDE] sm:text-lg">
          See verified volunteer opportunities in your city
        </p>
        <div className="pt-2">
          <Link
            to={nextPath}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[#3FBFAD] px-7 text-sm font-bold text-[#0B0F10] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#57d1bf] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD]"
          >
            <span>Open nearby map</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
