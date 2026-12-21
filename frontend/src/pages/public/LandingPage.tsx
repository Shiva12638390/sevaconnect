import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ArrowUpRight, CalendarCheck, CheckCircle2, Mail, MapPin, Phone, QrCode, ShieldCheck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { gsap, refreshScrollLayout, ScrollTrigger, useGSAP } from "../../lib/gsap";
import { useLenis } from "../../lib/lenis";
import { SmoothScrollProvider } from "../../components/landing/SmoothScrollProvider";
import { CustomCursor } from "../../components/landing/CustomCursor";
import { MagneticButton } from "../../components/landing/MagneticButton";
import { FloatingDock } from "../../components/landing/FloatingDock";
import { RevealText } from "../../components/landing/RevealText";
import { TextPressureHeading } from "../../components/landing/TextPressureHeading";
import { TiltCard } from "../../components/landing/TiltCard";
import { Counter } from "../../components/landing/Counter";
import { VoicesCarousel } from "../../components/landing/VoicesCarousel";
import { PeachFlutedCtaBand } from "../../components/landing/PeachFlutedCtaBand";
import { HeroCursorCanvas } from "../../components/landing/HeroCursorCanvas";
import { LandingPreloader } from "../../components/landing/LandingPreloader";
import { ScrollExpandPortal } from "../../components/landing/ScrollExpandPortal";
import { MorphDriveSlider } from "../../components/landing/MorphDriveSlider";
import { ProcessAccordion } from "../../components/landing/ProcessAccordion";
import { KeepScrollingNextPage } from "../../components/landing/KeepScrollingNextPage";
import { useTheme } from "../../contexts/ThemeContext";
import { usePrefersReducedMotion } from "../../components/landing/usePrefersReducedMotion";
import { useRouteTransition } from "../../components/motion/RouteTransitionOverlay";
import { ShutterTransition } from "../../components/motion/ShutterTransition";

import { WebGLStageProvider } from "../../components/landing/webgl/WebGLStageContext";

const SharedWebGLStage = lazy(() => import("../../components/landing/webgl/SharedWebGLStage"));
const CommunityFigureSlotRegistrar = lazy(
  () => import("../../components/landing/webgl/CommunityFigureSlotRegistrar")
);
const PhotoDissolveSlotRegistrar = lazy(
  () => import("../../components/landing/webgl/PhotoDissolveSlotRegistrar")
);

interface FeaturedDrive {
  id: string;
  cause: string;
  title: string;
  organization: string;
  city: string;
  schedule: string;
  spotsLeft: number;
  totalSpots: number;
  summary: string;
}

const FEATURED_DRIVES: FeaturedDrive[] = [
  {
    id: "urban-lakes",
    cause: "Environment",
    title: "Bellandur Catchment & Sapling Drive",
    organization: "GreenPulse Civic Trust",
    city: "Bengaluru",
    schedule: "Sun · 07:00 AM – 10:30 AM",
    spotsLeft: 12,
    totalSpots: 80,
    summary: "Restore wetland buffers with guided native planting and digital attendance check-in."
  },
  {
    id: "evening-stem",
    cause: "Education",
    title: "Community Reading & STEM Circle",
    organization: "AshaKiran Learning Collective",
    city: "Pune",
    schedule: "Sat · 04:30 PM – 07:00 PM",
    spotsLeft: 6,
    totalSpots: 40,
    summary: "Lead small-group learning circles for middle-school students with ready lesson kits."
  },
  {
    id: "relief-screening",
    cause: "Health",
    title: "Neighborhood Vision & Care Camp",
    organization: "Swasthya Mitra Foundation",
    city: "Chennai",
    schedule: "Wed · 09:00 AM – 01:00 PM",
    spotsLeft: 4,
    totalSpots: 50,
    summary: "Support patient registration desks and guide families smoothly through checkups."
  }
];

const WORKFLOW_PILLARS = [
  {
    id: "location",
    badge: "Location Discovery",
    title: "Clear Neighborhood Map & Radius",
    summary:
      "Pin exact gathering points across Indian cities and filter open shifts by travel distance, skills, and date.",
    icon: MapPin,
    accent: "text-[#F28C28]"
  },
  {
    id: "checkin",
    badge: "Arrival Verification",
    title: "Fast QR Badge & PIN Check-In",
    summary:
      "Confirm attendance cleanly at camp gates by scanning your badge with the camera or uploading a saved pass.",
    icon: QrCode,
    accent: "text-[#3FBFAD]"
  },
  {
    id: "records",
    badge: "Verified Hours",
    title: "Accurate Service Logs & Certificates",
    summary:
      "Every check-in and check-out builds trusted volunteer history ready for multilingual PDF certificates.",
    icon: CalendarCheck,
    accent: "text-[#3FBFAD]"
  }
];

const IMPACT_SLIDES = [
  {
    id: "environment",
    eyebrow: "Field Impact in Focus · 01 / 03",
    lead: "From local drives to",
    accent: "lasting proof",
    src: "/images/ngo-field-impact.jpg",
    alt: "Volunteers planting saplings together beside a lake during a community field drive",
    stats: "18,450+ verified hours · 120+ NGO chapters · 340+ neighborhood drives",
    cta: "Explore Nearby Drives",
    to: "/nearby"
  },
  {
    id: "education",
    eyebrow: "Education & Mentoring · 02 / 03",
    lead: "From weekend lessons to",
    accent: "lasting futures",
    src: "/images/ngo-field-education.jpg",
    alt: "Young adult volunteers leading an outdoor courtyard reading and science mentoring circle with smiling students",
    stats: "4,200+ mentoring hours · 48+ learning hubs · 1,650+ students supported",
    cta: "View Education Drives",
    to: "/events"
  },
  {
    id: "health",
    eyebrow: "Community Health · 03 / 03",
    lead: "From neighborhood care to",
    accent: "trusted records",
    src: "/images/ngo-field-health.jpg",
    alt: "Community health volunteers assisting elderly residents and a family at a bright open-air vision checkup camp",
    stats: "3,750+ clinic hours · 62+ health camps · 9,400+ families guided",
    cta: "Find Health Camps",
    to: "/nearby"
  }
] as const;

const IMPACT_SLIDE_URLS = IMPACT_SLIDES.map((slide) => slide.src);

function StaticHeroBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] bg-[#0B0F10]"
      style={{
        backgroundImage:
          "radial-gradient(640px circle at 50% 24%, rgba(63, 191, 173, 0.08), transparent 65%), radial-gradient(480px circle at 76% 45%, rgba(242, 140, 40, 0.06), transparent 65%)"
      }}
    />
  );
}

function BlurGlassMagneticLink({
  to,
  children,
  cursorLabel = "Explore",
  ariaLabel
}: {
  to: string;
  children: ReactNode;
  cursorLabel?: string;
  ariaLabel?: string;
}) {
  const linkRef = useRef<HTMLAnchorElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = linkRef.current;
    if (!el || reducedMotion || typeof window === "undefined") return;
    if (!window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches) return;

    const xTo = gsap.quickTo(el, "x", { duration: 0.3, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.3, ease: "power3.out" });
    let pulling = false;

    const onPointerMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nearX = Math.max(rect.left, Math.min(e.clientX, rect.right));
      const nearY = Math.max(rect.top, Math.min(e.clientY, rect.bottom));
      const dist = Math.hypot(e.clientX - nearX, e.clientY - nearY);

      if (dist <= 84) {
        pulling = true;
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        xTo((e.clientX - cx) * 0.3);
        yTo((e.clientY - cy) * 0.3);
      } else if (pulling) {
        pulling = false;
        gsap.to(el, {
          x: 0,
          y: 0,
          duration: 0.5,
          ease: "elastic.out(1, 0.45)",
          overwrite: false
        });
      }
    };

    const resetPosition = () => {
      pulling = false;
      gsap.to(el, { x: 0, y: 0, duration: 0.5, ease: "elastic.out(1, 0.45)", overwrite: false });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", resetPosition);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", resetPosition);
      gsap.killTweensOf(el);
    };
  }, [reducedMotion]);

  return (
    <Link
      ref={linkRef}
      to={to}
      data-magnetic="true"
      data-cursor={cursorLabel}
      aria-label={ariaLabel}
      className="group relative inline-flex h-12 shrink-0 items-center justify-center gap-2.5 overflow-hidden rounded-full border border-white/25 bg-[#101719]/55 px-6 text-sm font-bold tracking-wide text-[#F5F7F7] shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 hover:border-[#3FBFAD]/80 hover:shadow-[0_14px_34px_rgba(63,191,173,0.28)] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-left scale-x-0 bg-gradient-to-r from-[#3FBFAD]/30 via-[#3FBFAD]/20 to-[#F28C28]/30 transition-transform duration-300 ease-out group-hover:scale-x-100"
      />
      <span className="relative z-10 whitespace-nowrap">{children}</span>
      <ArrowUpRight
        aria-hidden="true"
        className="relative z-10 h-4 w-4 shrink-0 text-[#3FBFAD] transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#F28C28]"
      />
    </Link>
  );
}

class StageErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function LandingPageContent() {
  const { theme } = useTheme();
  const lenis = useLenis();
  const reducedMotion = usePrefersReducedMotion();
  const routeTransition = useRouteTransition();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const storyProgressRef = useRef<number>(0);
  const [stageReady, setStageReady] = useState(false);
  const [entryShutterActive, setEntryShutterActive] = useState(false);
  const [activeShowcaseSlide, setActiveShowcaseSlide] = useState(0);

  // Sync top teal scroll progress rail smoothly with Lenis and fallback native scroll
  useLenis(({ progress }) => {
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0, progress)).toFixed(4)})`;
    }
  });

  useEffect(() => {
    setStageReady(true);

    const onNativeScroll = () => {
      if (!progressBarRef.current) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      progressBarRef.current.style.transform = `scaleX(${pct.toFixed(4)})`;
    };
    window.addEventListener("scroll", onNativeScroll, { passive: true });
    const refreshAfterLoad = () => refreshScrollLayout();
    window.addEventListener("load", refreshAfterLoad, { once: true });
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => refreshScrollLayout());
    }
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("#main-content img"));
    imgs.forEach((img) => {
      if (!img.complete) {
        img.addEventListener("load", refreshAfterLoad, { once: true });
        img.addEventListener("error", refreshAfterLoad, { once: true });
      }
    });
    return () => {
      window.removeEventListener("scroll", onNativeScroll);
      window.removeEventListener("load", refreshAfterLoad);
      imgs.forEach((img) => {
        img.removeEventListener("load", refreshAfterLoad);
        img.removeEventListener("error", refreshAfterLoad);
      });
    };
  }, []);

  useEffect(() => {
    const syncHeaderTone = () => {
      const heroEl = document.getElementById("hero");
      const showcaseEl = document.getElementById("impact-showcase");
      const probeY = 80;
      const inHero = heroEl
        ? (() => {
            const r = heroEl.getBoundingClientRect();
            return r.top <= probeY && r.bottom > probeY;
          })()
        : false;
      const inShowcase = showcaseEl
        ? (() => {
            const r = showcaseEl.getBoundingClientRect();
            return r.top <= probeY && r.bottom > probeY;
          })()
        : false;
      const isDarkBand = inHero ? theme === "dark" : !inShowcase;
      window.dispatchEvent(
        new CustomEvent("sevaconnect:landing-header", { detail: { open: true, dark: isDarkBand } })
      );
    };
    syncHeaderTone();
    window.addEventListener("scroll", syncHeaderTone, { passive: true });
    window.addEventListener("resize", syncHeaderTone, { passive: true });
    return () => {
      window.removeEventListener("scroll", syncHeaderTone);
      window.removeEventListener("resize", syncHeaderTone);
    };
  }, [theme]);

  // Scroll choreography coupling: pin hero cleanly and track progress across sections
  useGSAP(
    () => {
      if (reducedMotion || !pageRef.current) {
        storyProgressRef.current = 0;
        return;
      }

      // Clean scroll-progress tracking without artificial pin spacer gap on hero
      const heroEl = document.getElementById("hero");
      if (heroEl) {
        ScrollTrigger.create({
          trigger: heroEl,
          start: "top top",
          end: "bottom top",
          scrub: true,
          onUpdate: (self) => {
            storyProgressRef.current = self.progress * 0.85;
          }
        });
      }

      const nearbyEl = document.getElementById("nearby-section");
      const volunteersEl = document.getElementById("volunteers-section");
      const impactEl = document.getElementById("impact-section");

      if (nearbyEl) {
        ScrollTrigger.create({
          trigger: nearbyEl,
          start: "top bottom",
          end: "center center",
          scrub: true,
          onUpdate: (self) => {
            storyProgressRef.current = 0.85 + self.progress * 0.15;
          }
        });
      }

      if (volunteersEl) {
        ScrollTrigger.create({
          trigger: volunteersEl,
          start: "top bottom",
          end: "center center",
          scrub: true,
          onUpdate: (self) => {
            storyProgressRef.current = 1 + self.progress;
          }
        });
      }

      if (impactEl) {
        ScrollTrigger.create({
          trigger: impactEl,
          start: "top bottom",
          end: "center center",
          scrub: true,
          onUpdate: (self) => {
            storyProgressRef.current = 2 + self.progress;
          }
        });
      }

      const heroWordmark = document.getElementById("hero-wordmark-text");
      if (heroWordmark) {
        gsap.fromTo(
          heroWordmark,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.65, ease: "sevaOut" }
        );
      }

      // Clip-path wipe + gentle parallax on workflow and preview cards with 1.5s visibility fallback
      const wipeCards = gsap.utils.toArray<HTMLElement>(".seva-wipe-card");
      wipeCards.forEach((card, idx) => {
        gsap.fromTo(
          card,
          { clipPath: "inset(12% 0% 0% 0%)", y: 24, opacity: 0 },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            y: 0,
            opacity: 1,
            duration: 0.65,
            delay: idx * 0.06,
            ease: "sevaOut",
            scrollTrigger: {
              trigger: card,
              start: "top 90%",
              once: true
            }
          }
        );
      });
      const wipeFallback = window.setTimeout(() => {
        wipeCards.forEach((card) => {
          gsap.set(card, { clipPath: "inset(0% 0% 0% 0%)", y: 0, opacity: 1 });
        });
      }, 1500);
      return () => window.clearTimeout(wipeFallback);

    },
    { scope: pageRef, dependencies: [reducedMotion] }
  );

  const smoothScrollTo = (target: string | number) => {
    if (typeof target === "number") {
      if (lenis && !reducedMotion) lenis.scrollTo(target, { duration: 1 });
      else window.scrollTo({ top: target, behavior: reducedMotion ? "auto" : "smooth" });
      return;
    }
    const el = document.querySelector<HTMLElement>(target);
    if (!el) return;
    if (lenis && !reducedMotion) {
      lenis.scrollTo(el, { offset: -72, duration: 0.95 });
    } else {
      el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
  };

  return (
    <div ref={pageRef} className="relative min-h-screen bg-[#0B0F10] text-[#F5F7F7] selection:bg-[#3FBFAD] selection:text-[#0B0F10]">
      {!routeTransition?.hasNavigated && !routeTransition?.isTransitioning ? (
        <LandingPreloader
          onDone={() => {
            if (!reducedMotion) setEntryShutterActive(true);
          }}
        />
      ) : null}
      {entryShutterActive ? (
        <ShutterTransition
          variant="overlay"
          mode="reveal"
          active={entryShutterActive}
          onComplete={() => setEntryShutterActive(false)}
        />
      ) : null}

      {/* Thin top scroll progress bar in brand teal (#3FBFAD) */}
      <div aria-hidden="true" className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[3px] bg-white/10">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-[#3FBFAD]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* Custom cursor (desktop fine pointer only) */}
      <CustomCursor />

      {/* Background visual stage: lightweight static layer first, lazy 3D backdrop loads smoothly */}
      <StaticHeroBackdrop />
      {stageReady ? (
        <StageErrorBoundary>
          <Suspense fallback={null}>
            <SharedWebGLStage storyProgressRef={storyProgressRef} />
          </Suspense>
          {!reducedMotion ? (
            <Suspense fallback={null}>
              <CommunityFigureSlotRegistrar />
            </Suspense>
          ) : null}
          {!reducedMotion ? (
            <Suspense fallback={null}>
              <PhotoDissolveSlotRegistrar
                imageUrls={IMPACT_SLIDE_URLS}
                onSlideChange={setActiveShowcaseSlide}
              />
            </Suspense>
          ) : null}
        </StageErrorBoundary>
      ) : null}

      <main id="main-content" tabIndex={-1} className="relative z-10 outline-none">
        {/* 1. FIRST VIEW: THREE VOLUNTEERS HOLDING A HEART (interactive pointer/touch hole right on load) */}
        <section
          id="who-we-are"
          className="relative flex min-h-[100svh] items-end overflow-hidden px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-72 sm:px-8 sm:pb-36 lg:items-center lg:py-[clamp(80px,10vw,120px)]"
        >
          {/* Scrims keep #F5F7F7 legible on mobile (bottom-up) and desktop (left-to-right) without muting the silhouette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 lg:hidden"
            style={{
              background: reducedMotion
                ? "radial-gradient(400px circle at 50% 34%, rgba(63, 191, 173, 0.14), transparent 62%), radial-gradient(260px circle at 50% 24%, rgba(242, 140, 40, 0.11), transparent 60%), linear-gradient(180deg, rgba(11, 20, 22, 0.10) 0%, rgba(11, 20, 22, 0.68) 54%, rgba(11, 20, 22, 0.96) 80%)"
                : "linear-gradient(180deg, rgba(11, 20, 22, 0.0) 0%, rgba(11, 20, 22, 0.12) 46%, rgba(11, 20, 22, 0.84) 68%, rgba(11, 20, 22, 0.95) 100%)"
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden lg:block"
            style={{
              background: reducedMotion
                ? "radial-gradient(560px circle at 72% 52%, rgba(63, 191, 173, 0.14), transparent 62%), radial-gradient(360px circle at 68% 36%, rgba(242, 140, 40, 0.11), transparent 60%), linear-gradient(90deg, rgba(11, 20, 22, 0.86) 0%, rgba(11, 20, 22, 0.34) 58%, rgba(11, 20, 22, 0.10) 100%)"
                : "linear-gradient(90deg, rgba(11, 20, 22, 0.80) 0%, rgba(11, 20, 22, 0.30) 48%, rgba(11, 20, 22, 0.0) 80%)"
            }}
          />

          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10">
            {/* Open upper showcase space on desktop; mobile uses pt-72 above the pill */}
            <div className="hidden lg:order-2 lg:col-span-5 lg:block lg:min-h-[420px]" aria-hidden="true" />

            <div className="flex flex-col items-start space-y-4 sm:space-y-5 lg:order-1 lg:col-span-7 lg:space-y-6">
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-[#0B1416]/75 px-3 py-1 backdrop-blur-md sm:gap-2.5 sm:px-4 sm:py-1.5">
                <span className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                  <span className="h-2 w-2 rounded-full bg-[#3FBFAD]" />
                  <span className="h-2 w-2 rounded-full bg-[#F28C28]" />
                </span>
                <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.08em] text-[#E5ECEC] sm:text-sm sm:tracking-[0.1em]">
                  SevaConnect · Community Network
                </span>
              </div>

              <div className="space-y-2.5 sm:space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#3FBFAD] sm:text-sm">
                  Who we are
                </p>
                <RevealText
                  as="h1"
                  tokens={[
                    { text: "People first." },
                    { text: "Verified impact.", highlight: true }
                  ]}
                  className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#F5F7F7] drop-shadow-[0_6px_28px_rgba(11,15,16,0.92)] sm:text-6xl lg:text-7xl"
                />
              </div>

              <p className="max-w-xl text-base leading-relaxed text-[#E3ECEE] drop-shadow-[0_2px_16px_rgba(11,15,16,0.9)] sm:text-lg">
                Neighbors, student chapters, and vetted NGOs united on one trusted ground record—so every hour served counts where it matters most.
              </p>

            </div>
          </div>
        </section>

        {/* 2. BRAND WORDMARK STAGE — Loads directly underneath & overlaps seamlessly */}
        <section
          id="hero"
          className="relative z-10 -mt-6 flex min-h-[92svh] w-full flex-col justify-between overflow-hidden rounded-t-[2rem] border-t border-[#0B1416]/10 bg-[#FAFDFC] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-20 text-[#0B1719] shadow-[0_-18px_48px_rgba(0,0,0,0.35)] transition-colors duration-300 dark:border-white/10 dark:bg-[#0B0F10] dark:text-[#F5F7F7] sm:px-8 sm:pb-36 sm:pt-24"
        >
          {/* Single soft low-opacity glow directly behind the wordmark (no giant center blob) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
            style={{
              backgroundImage:
                theme === "dark"
                  ? "radial-gradient(520px 180px at 50% 44%, rgba(63, 191, 173, 0.16), transparent 72%)"
                  : "radial-gradient(520px 180px at 50% 44%, rgba(63, 191, 173, 0.18), transparent 72%)"
            }}
          />

          <HeroCursorCanvas className="z-[1]" />

          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between">
            {/* Clean single-line top status bar (>=12px labels) */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#284245] dark:text-[#B8C6C8] sm:tracking-[0.18em]">
              <div className="inline-flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#F28C28] bg-[#F28C28]/20" aria-hidden="true" />
                <span className="truncate">SevaConnect · Verified NGO Portal</span>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                <span className="whitespace-nowrap rounded-full bg-[#3FBFAD]/20 px-2.5 py-1 text-[#094741] dark:bg-[#3FBFAD]/15 dark:text-[#7CE8DA] sm:px-3">
                  Pan-India Network
                </span>
                <span className="hidden whitespace-nowrap text-[#B45309] dark:text-[#F5A855] md:inline">
                  8 Cities · Field Tested
                </span>
              </div>
            </div>

            {/* Centerpiece: flanking labels + variable-size/weight cursor-pressure wordmark + tagline + 3 CTAs */}
            <div className="my-auto flex w-full flex-col items-center py-4 text-center sm:py-8">
              <div
                id="hero-wordmark-window"
                className="flex min-h-[84px] w-full items-center justify-center gap-4 sm:min-h-[140px] lg:justify-between lg:gap-10"
              >
                <span
                  aria-hidden="true"
                  className="hidden shrink-0 select-none whitespace-nowrap text-xs font-semibold uppercase tracking-[0.26em] text-[#355054] dark:text-[#9CA8AA] lg:inline-block"
                >
                  We Are
                </span>

                <div
                  id="hero-wordmark-text"
                  className="flex w-full items-baseline justify-center text-center will-change-transform lg:w-auto"
                  style={{ transformOrigin: "center center" }}
                >
                  <TextPressureHeading
                    as="h2"
                    text="SevaConnect"
                    minWeight={180}
                    maxWeight={900}
                    minWidth={65}
                    maxWidth={138}
                    restWeight={460}
                    restWidth={98}
                    radius={320}
                    className="text-[clamp(3.35rem,13.6vw,6.4rem)] tracking-[-0.04em]"
                    getCharClassName={(_ch, idx) =>
                      idx < 4
                        ? "text-[#0B1F22] dark:text-[#F5F7F7]"
                        : idx < 8
                          ? "text-[#0A3033] dark:text-[#E6F7F4]"
                          : "text-[#09292B] dark:text-[#A9ECE2]"
                    }
                  />
                </div>

                <span
                  aria-hidden="true"
                  className="hidden shrink-0 select-none whitespace-nowrap text-xs font-semibold uppercase tracking-[0.26em] text-[#355054] dark:text-[#9CA8AA] lg:inline-block"
                >
                  Est. 2026
                </span>
              </div>

              <p className="mt-2 max-w-3xl px-2 text-base font-medium leading-[1.35] text-[#1A3135] dark:text-[#DCE6E8] sm:mt-3 sm:text-xl lg:text-[1.35rem]">
                Connecting NGOs to communities through{" "}
                <span className="font-serif font-semibold italic text-[#C25A08] dark:text-[#F29C38]">
                  verified field experiences.
                </span>
              </p>

              {/* Compact equal-height CTA row visible above the dock on 360px/390px and desktop */}
              <div className="mt-5 flex w-full max-w-xs flex-col items-stretch justify-center gap-2.5 sm:mt-7 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-4">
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

                <MagneticButton variant="tertiary" to="/login" cursorLabel="Sign In">
                  Member Sign In
                </MagneticButton>
              </div>
            </div>

            {/* Single subtle scroll cue comfortably above the floating dock */}
            <div className="flex w-full items-center justify-center pt-2 sm:justify-start">
              <button
                type="button"
                onClick={() => smoothScrollTo("#nearby-section")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold tracking-[0.12em] text-[#284245] transition hover:text-[#0D6B61] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD] dark:text-[#9CA8AA] dark:hover:text-[#3FBFAD] sm:text-sm"
              >
                <span>Scroll to Explore</span>
                <span aria-hidden="true">↓</span>
              </button>
            </div>
          </div>
        </section>

        {/* 3. NEARBY EVENTS STORY SECTION */}
        <section
          id="nearby-section"
          className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] sm:px-8"
        >
          <div className="mx-auto max-w-7xl space-y-12">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="space-y-4 lg:col-span-7">
                <div className="inline-flex items-center gap-2.5 text-sm font-semibold uppercase tracking-[0.08em] text-[#F28C28]">
                  <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F28C28] opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#F28C28]" />
                  </span>
                  <span>Nearby Volunteer Opportunities</span>
                </div>

                <RevealText
                  as="h2"
                  tokens={[
                    { text: "Find neighborhood drives with" },
                    { text: "real distance clarity", highlight: true }
                  ]}
                  className="font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-[#F5F7F7] sm:text-5xl"
                />

                <p className="max-w-2xl text-base leading-relaxed text-[#C6D2D4]">
                  Search by pincode, drag the venue pin across any Indian city, and reserve open shifts before capacity fills.
                </p>
              </div>

              <div className="flex lg:col-span-5 lg:justify-end">
                <MagneticButton
                  variant="secondary"
                  to="/nearby"
                  cursorLabel="View"
                  icon={<MapPin className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />}
                >
                  Open Full Opportunity Map
                </MagneticButton>
              </div>
            </div>

            {/* 3D Tilt Cards with Radial Glare & Pulsing Event Pins */}
            <div className="grid gap-6 md:grid-cols-3">
              {FEATURED_DRIVES.map((drive) => {
                const filledPct = Math.round(((drive.totalSpots - drive.spotsLeft) / drive.totalSpots) * 100);
                return (
                  <TiltCard key={drive.id} cursorLabel="View" className="seva-wipe-card flex h-full flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#3FBFAD]/35 bg-[#3FBFAD]/10 px-3 py-1 text-sm font-semibold uppercase tracking-[0.08em] text-[#3FBFAD]">
                          {drive.cause}
                        </span>
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#F28C28]">
                          <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F28C28] opacity-75" />
                            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#F28C28]" />
                          </span>
                          <span>{drive.city}</span>
                        </span>
                      </div>

                      <h3 className="font-display text-2xl font-bold tracking-tight text-[#F5F7F7]">
                        {drive.title}
                      </h3>

                      <p className="text-base leading-relaxed text-[#D2DCDE] sm:text-[15px]">{drive.summary}</p>
                    </div>

                    <div className="mt-8 space-y-4 border-t border-white/10 pt-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm font-medium text-[#D2DCDE]">
                          <span>{drive.organization}</span>
                          <span className="font-bold text-[#3FBFAD]">{drive.spotsLeft} spots left</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#3FBFAD] to-[#F28C28]"
                            style={{ width: `${filledPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-sm text-[#9CA8AA]">
                        <span>{drive.schedule}</span>
                        <Link
                          to="/nearby"
                          className="font-bold text-[#3FBFAD] transition hover:text-[#F28C28] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD]"
                        >
                          Reserve →
                        </Link>
                      </div>
                    </div>
                  </TiltCard>
                );
              })}
            </div>
          </div>
        </section>

        <ShutterTransition variant="band" className="border-t border-white/10" />

        {/* EXPANDABLE VERIFICATION STAGE & REGIONAL WAVE SLIDER */}
        <ScrollExpandPortal />
        <MorphDriveSlider />
        <ProcessAccordion />

        {/* 3. VOLUNTEERS & FIELD WORKFLOWS SECTION — Morph Target: Group of People */}
        <section
          id="volunteers-section"
          className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] sm:px-8"
        >
          <div className="mx-auto max-w-7xl space-y-12">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-[#3FBFAD]">
                <Users className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />
                <span>Built for Field Teams</span>
              </div>

              <RevealText
                as="h2"
                tokens={[
                  { text: "Every shift works from registration to" },
                  { text: "verified sign-out", highlight: true }
                ]}
                className="font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#F5F7F7] sm:text-5xl"
              />
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {WORKFLOW_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="seva-wipe-card flex flex-col justify-between rounded-3xl border border-white/15 bg-[#11171A] p-8 transition duration-300 hover:border-[#3FBFAD]/50"
                  >
                    <div className="space-y-4">
                      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
                        <Icon className={`h-6 w-6 ${item.accent}`} aria-hidden="true" />
                      </span>
                      <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#9CA8AA]">
                        {item.badge}
                      </div>
                      <h3 className="font-display text-2xl font-bold text-[#F5F7F7]">{item.title}</h3>
                      <p className="text-base leading-relaxed text-[#D2DCDE] sm:text-[15px]">{item.summary}</p>
                    </div>

                    <div className="mt-8 flex items-center gap-2 text-sm font-semibold text-[#3FBFAD]">
                      <CheckCircle2 className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />
                      <span>Ready on mobile &amp; desktop</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. FIELD IMPACT SHOWCASE — Single sticky section cycling all 3 photo-to-tile dissolves back-to-back */}
        <ShutterTransition variant="band" className="border-t border-white/10" />
        <section
          id="impact-showcase"
          data-dissolve-progress="0.000"
          data-dissolve-slide={String(activeShowcaseSlide)}
          className={`relative ${reducedMotion ? "bg-[#F4F6F6] py-12" : "min-h-[340vh] bg-transparent sm:min-h-[360vh]"}`}
        >
          {reducedMotion ? (
            <div className="mx-auto flex max-w-5xl flex-col gap-12 px-4 sm:px-8">
              {IMPACT_SLIDES.map((slide) => (
                <div key={slide.id} className="flex flex-col items-center gap-4 text-center">
                  <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#0A5C53] sm:text-sm">
                    {slide.eyebrow}
                  </div>
                  <h2 className="font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#0B0F10] sm:text-5xl">
                    {slide.lead}{" "}
                    <span className="font-serif font-medium italic text-[#0A5C53]">{slide.accent}</span>
                  </h2>
                  <img
                    src={slide.src}
                    alt={slide.alt}
                    className="aspect-[3/2] w-full max-w-[880px] rounded-2xl object-cover shadow-2xl"
                  />
                  <p className="rounded-full border border-[#0B0F10]/10 bg-[#F4F6F6] px-4 py-1.5 text-sm font-semibold text-[#0B0F10] sm:text-base">
                    {slide.stats}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            (() => {
              const currentSlide = IMPACT_SLIDES[activeShowcaseSlide] ?? IMPACT_SLIDES[0];
              return (
                <div className="sticky top-16 flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center gap-3.5 px-4 pb-[calc(88px+env(safe-area-inset-bottom))] pt-5 sm:gap-5 sm:px-8">
                  <div className="mx-auto max-w-3xl space-y-1.5 text-center">
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#0A5C53] transition-opacity duration-300 sm:text-sm">
                      {currentSlide.eyebrow}
                    </div>
                    <h2 className="font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#0B0F10] sm:text-5xl">
                      {currentSlide.lead}{" "}
                      <span className="font-serif font-medium italic text-[#0A5C53]">{currentSlide.accent}</span>
                    </h2>
                  </div>

                  {/* Single centered 3:2 anchor frame — each photo holds sharp then dissolves to reveal the next */}
                  <div
                    data-photo-dissolve-anchor=""
                    className="relative flex aspect-[3/2] w-full max-w-[min(94vw,880px)] items-center justify-center sm:max-h-[56vh]"
                  >
                    {IMPACT_SLIDES.map((slide, idx) => (
                      <img
                        key={slide.id}
                        src={slide.src}
                        alt={slide.alt}
                        loading={idx === 0 ? "eager" : "eager"}
                        aria-hidden={idx !== activeShowcaseSlide}
                        className="pointer-events-none absolute inset-0 h-full w-full rounded-xl object-cover scale-[1.008] transition-opacity duration-150"
                        style={{
                          opacity:
                            idx === activeShowcaseSlide
                              ? "var(--dissolve-img-opacity, 1)"
                              : 0
                        }}
                      />
                    ))}
                  </div>

                  {/* Compact progress dots + stats chip + CTA */}
                  <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
                    <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-3">
                      <div className="inline-flex items-center gap-1.5" role="tablist" aria-label="Field impact photos">
                        {IMPACT_SLIDES.map((slide, idx) => (
                          <span
                            key={slide.id}
                            aria-label={`Photo ${idx + 1} of ${IMPACT_SLIDES.length}`}
                            className={`h-2 rounded-full transition-all duration-300 ${
                              idx === activeShowcaseSlide ? "w-7 bg-[#0A5C53]" : "w-2 bg-[#0B0F10]/20"
                            }`}
                          />
                        ))}
                      </div>
                      <p className="rounded-full border border-[#0B0F10]/10 bg-[#F4F6F6]/95 px-4 py-1.5 text-sm font-semibold text-[#0B0F10] backdrop-blur-sm sm:text-base">
                        {currentSlide.stats}
                      </p>
                    </div>
                    <Link
                      to={currentSlide.to}
                      data-cursor="Explore"
                      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-[#0B0F10] bg-[#0B0F10] px-5 text-sm font-bold text-[#F5F7F7] shadow-md transition hover:border-[#0A5C53] hover:bg-[#0A5C53] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A5C53]"
                    >
                      <span>{currentSlide.cta}</span>
                      <ArrowUpRight className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              );
            })()
          )}
        </section>
        <ShutterTransition variant="band" className="border-t border-[#0B0F10]/15" />

        {/* 5. VERIFIED IMPACT COUNTERS SECTION */}
        <section
          id="impact-section"
          className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] sm:px-8"
        >
          <div className="mx-auto max-w-7xl space-y-12">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="space-y-4 lg:col-span-7">
                <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#F28C28]">
                  Audited Civic Outcomes
                </div>
                <RevealText
                  as="h2"
                  tokens={[
                    { text: "Numbers backed by" },
                    { text: "real attendance logs", highlight: true }
                  ]}
                  className="font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-[#F5F7F7] sm:text-5xl"
                />
              </div>
              <p className="text-base leading-relaxed text-[#C6D2D4] lg:col-span-5">
                Every hour shown on volunteer profiles and NGO board reports is calculated directly from verified check-in and check-out records.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div className="seva-wipe-card rounded-3xl border border-white/15 bg-[#11171A] p-8">
                <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#9CA8AA]">
                  Verified Service Hours
                </div>
                <div className="mt-4 font-display text-4xl font-extrabold text-[#3FBFAD]">
                  <Counter value={18450} suffix="+" />
                </div>
              </div>

              <div className="seva-wipe-card rounded-3xl border border-white/15 bg-[#11171A] p-8">
                <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#9CA8AA]">
                  Active NGO Chapters
                </div>
                <div className="mt-4 font-display text-4xl font-extrabold text-[#F5F7F7]">
                  <Counter value={120} suffix="+" />
                </div>
              </div>

              <div className="seva-wipe-card rounded-3xl border border-white/15 bg-[#11171A] p-8">
                <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#9CA8AA]">
                  Neighborhood Drives
                </div>
                <div className="mt-4 font-display text-4xl font-extrabold text-[#F28C28]">
                  <Counter value={340} suffix="+" />
                </div>
              </div>

              <div className="seva-wipe-card rounded-3xl border border-white/15 bg-[#11171A] p-8">
                <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#9CA8AA]">
                  On-Time Shift Accuracy
                </div>
                <div className="mt-4 font-display text-4xl font-extrabold text-[#3FBFAD]">
                  <Counter value={99} suffix="%" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. VOICES — DRAGGABLE HORIZONTAL CAROUSEL */}
        <section
          id="voices-section"
          className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-[clamp(64px,10vw,120px)] sm:px-8"
        >
          <div className="mx-auto max-w-7xl space-y-10">
            <div className="max-w-3xl space-y-4">
              <div className="text-sm font-semibold uppercase tracking-[0.08em] text-[#3FBFAD]">
                Community &amp; Partner Voices
              </div>
              <RevealText
                as="h2"
                tokens={[
                  { text: "Trusted by organizers and" },
                  { text: "neighborhood volunteers", highlight: true }
                ]}
                className="font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#F5F7F7] sm:text-5xl"
              />
            </div>

            <VoicesCarousel />
          </div>
        </section>

        {/* 6. CLOSING FLUTED-GLASS CTA BAND */}
        <PeachFlutedCtaBand />

        {/* 7. KEEP SCROLLING TO NEARBY MAP */}
        <KeepScrollingNextPage nextPath="/nearby" labelEn="nearby map" />
      </main>

      {/* 7. CLEAN FOOTER (FloatingDock auto-hides when footer enters view) */}
      <footer id="landing-footer" className="relative z-10 border-t border-white/10 bg-[#0B0F10] px-4 pb-12 pt-12 text-[#D2DCDE] sm:px-8 sm:pb-16">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-[#3FBFAD]">
              <ShieldCheck className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />
              <span>SevaConnect</span>
            </div>
            <p className="max-w-md text-sm text-[#9CA8AA]">
              Connecting NGOs and local volunteers with clear shift scheduling and verified service hours.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm">
            <Link to="/privacy" className="hover:text-[#3FBFAD] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#3FBFAD] hover:underline">
              Terms of Service
            </Link>
            <a href="mailto:hello@sevaconnect.org" className="inline-flex items-center gap-1.5 hover:text-[#3FBFAD]">
              <Mail className="h-4 w-4 text-[#3FBFAD]" aria-hidden="true" />
              <span>hello@sevaconnect.org</span>
            </a>
            <a href="tel:+911140892400" className="inline-flex items-center gap-1.5 hover:text-[#F28C28]">
              <Phone className="h-4 w-4 text-[#F28C28]" aria-hidden="true" />
              <span>+91 (011) 4089-2400</span>
            </a>
            <button
              type="button"
              onClick={() => smoothScrollTo(0)}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-[#F5F7F7] transition hover:border-[#3FBFAD] hover:text-[#3FBFAD] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD]"
            >
              <span>Back to Top</span>
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      <FloatingDock />
    </div>
  );
}

export function LandingPage() {
  return (
    <SmoothScrollProvider>
      <WebGLStageProvider>
        <LandingPageContent />
      </WebGLStageProvider>
    </SmoothScrollProvider>
  );
}
