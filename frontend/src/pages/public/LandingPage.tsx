import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Compass,
  FileCheck2,
  HeartHandshake,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users
} from "lucide-react";
import { apiFetch } from "../../api/client";
import SplitText from "../../components/SplitText";
import SpotlightCard from "../../components/SpotlightCard";
import TiltedCard from "../../components/TiltedCard";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Marquee } from "../../components/ui/marquee";
import { ShimmerButton } from "../../components/ui/shimmer-button";
import { FloatingPillMenu } from "../../components/landing/FloatingPillMenu";
import { KeepScrollingNextPage } from "../../components/landing/KeepScrollingNextPage";
import { LandingPreloader } from "../../components/landing/LandingPreloader";
import { SmoothScrollProvider } from "../../components/landing/SmoothScrollProvider";
import { useLowPowerDevice, usePrefersReducedMotion } from "../../components/landing/usePrefersReducedMotion";
import { useTheme } from "../../contexts/ThemeContext";
import { formatIndianDate, formatIndianNumber } from "../../lib/formatters";
import { EventItem } from "../../types";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const VantaDotsBg = lazy(() => import("../../components/landing/VantaDotsBg"));

const PARTNER_NGOS = [
  { name: "GreenRoots Trust", sector: "Urban Forestry" },
  { name: "Annapurna Seva", sector: "Food Relief" },
  { name: "VidyaDeep Collective", sector: "Education" },
  { name: "Prana Medical Net", sector: "Healthcare" },
  { name: "NadiClean Initiative", sector: "Watershed" },
  { name: "Aasha Care Circle", sector: "Elder Care" }
];

const SHOWCASE_FALLBACKS = [
  {
    id: "preview-1",
    title: "Mobile First-Aid & Nutrition Outreach",
    cause: "Healthcare",
    city: "New Delhi",
    open_spots: 14,
    approved_count: 16,
    volunteers_needed: 30,
    start_at: "2026-12-12T08:30:00Z",
    description:
      "Coordinate ward-level nutrition kits and primary wellness screening with offline QR attendance check-in."
  },
  {
    id: "preview-2",
    title: "Evening Community Classroom Drive",
    cause: "Education",
    city: "Pune",
    open_spots: 9,
    approved_count: 11,
    volunteers_needed: 20,
    start_at: "2026-12-14T16:00:00Z",
    description:
      "Pair community math and reading mentors with neighborhood learning centers using conflict-free shifts."
  },
  {
    id: "preview-3",
    title: "Urban Tree Belt & Catchment Drive",
    cause: "Environment",
    city: "Bengaluru",
    open_spots: 18,
    approved_count: 22,
    volunteers_needed: 40,
    start_at: "2026-12-18T06:30:00Z",
    description:
      "Organize sapling logistics, geofenced field check-ins, and verified certificate exports for student volunteers."
  },
  {
    id: "preview-4",
    title: "Winter Warmth & Disaster Readiness Kit",
    cause: "Disaster Relief",
    city: "Jaipur",
    open_spots: 12,
    approved_count: 18,
    volunteers_needed: 30,
    start_at: "2026-12-20T09:00:00Z",
    description:
      "Rapid 10 km emergency volunteer dispatch and route guidance for community cold-weather distribution hubs."
  }
];

export function LandingPage() {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const reducedMotion = usePrefersReducedMotion();
  const lowPower = useLowPowerDevice();

  const pageRef = useRef<HTMLDivElement | null>(null);
  const testimonialRef = useRef<HTMLDivElement | null>(null);
  const showcasePreviewRef = useRef<HTMLDivElement | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [activeShowcaseIdx, setActiveShowcaseIdx] = useState(0);
  const [nearbyPage, setNearbyPage] = useState(0);
  const [testimonialIdx, setTestimonialIdx] = useState(0);

  const [statCounts, setStatCounts] = useState({
    volunteers: 20,
    initiatives: 8,
    hours: 310,
    cities: 8
  });

  useEffect(() => {
    apiFetch<{ items: EventItem[] }>("/events/public?status=open")
      .then((res) => setEvents(res.items.slice(0, 8)))
      .catch(() => {});
  }, []);

  const targetInitiatives = Math.max(8, events.length);

  // GSAP ScrollTrigger & Hero/Card/Counter Animations
  useGSAP(
    () => {
      if (reducedMotion || !pageRef.current) {
        setStatCounts({
          volunteers: 20,
          initiatives: targetInitiatives,
          hours: 310,
          cities: 8
        });
        return;
      }

      gsap.from(".hero-stagger", {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity"
      });

      const statsProxy = { v: 0, i: 0, h: 0, c: 0 };
      gsap.to(statsProxy, {
        v: 20,
        i: targetInitiatives,
        h: 310,
        c: 8,
        duration: 1.15,
        ease: "power2.out",
        scrollTrigger: {
          trigger: ".impact-counters-band",
          start: "top 90%",
          once: true
        },
        onUpdate: () => {
          setStatCounts({
            volunteers: Math.round(statsProxy.v),
            initiatives: Math.round(statsProxy.i),
            hours: Math.round(statsProxy.h),
            cities: Math.round(statsProxy.c)
          });
        }
      });

      gsap.from(".slide-tilt-card", {
        x: (idx) => (idx % 2 === 0 ? -42 : 42),
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: "#features",
          start: "top 80%",
          once: true
        }
      });

      gsap.utils.toArray<HTMLElement>(".gs-reveal").forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.7,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true
          }
        });
      });

      gsap.to(".humanise-scrub-track-a", {
        xPercent: -18,
        ease: "none",
        scrollTrigger: {
          trigger: ".humanise-scrub-band",
          start: "top bottom",
          end: "bottom top",
          scrub: 0.8
        }
      });

      gsap.fromTo(
        ".humanise-scrub-track-b",
        { xPercent: -18 },
        {
          xPercent: 4,
          ease: "none",
          scrollTrigger: {
            trigger: ".humanise-scrub-band",
            start: "top bottom",
            end: "bottom top",
            scrub: 0.8
          }
        }
      );
    },
    { scope: pageRef, dependencies: [reducedMotion, targetInitiatives] }
  );

  // Animate Dark Showcase Preview Panel on selection change
  useGSAP(
    () => {
      if (reducedMotion || !showcasePreviewRef.current) return;
      gsap.fromTo(
        showcasePreviewRef.current,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.32, ease: "power2.out", clearProps: "transform,opacity" }
      );
    },
    { dependencies: [activeShowcaseIdx, reducedMotion] }
  );

  // Animate Testimonials Carousel crossfade
  useGSAP(
    () => {
      if (reducedMotion || !testimonialRef.current) return;
      gsap.fromTo(
        testimonialRef.current,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.36, ease: "power2.out", clearProps: "transform,opacity" }
      );
    },
    { dependencies: [testimonialIdx, reducedMotion] }
  );

  const pillars = [
    {
      icon: MapPin,
      badge: "Live GPS Radius",
      title: "Nearby Events Map & Alerts",
      desc: "Discover community drives within 5–50 km via GPS or pincode with instant navigation & push alerts.",
      accent: "teal" as const
    },
    {
      icon: QrCode,
      badge: "Zero Signal Ready",
      title: "Offline-Ready Signed QR ID",
      desc: "PIN-protected QR login, IndexedDB-cached volunteer ID passes, and geofenced on-site check-in.",
      accent: "orange" as const
    },
    {
      icon: CalendarCheck,
      badge: "Conflict Guard",
      title: "Conflict-Free Shift Scheduling",
      desc: "Automatic overlap validation and skill + proximity volunteer matching for NGO coordinators.",
      accent: "teal" as const
    },
    {
      icon: FileCheck2,
      badge: "Instant Audits",
      title: "Branded PDFs & Certificates",
      desc: "Export signed volunteer service records, official certificates, and donor impact PDFs.",
      accent: "orange" as const
    }
  ];

  const testimonials = [
    {
      quote:
        "Having my signed QR card cached offline meant check-in took three seconds at an outer-ward flood camp where signal dropped to zero.",
      name: "Priya Sharma",
      role: "Education & Relief Volunteer · New Delhi"
    },
    {
      quote:
        "Scheduling shifts used to mean spreadsheet conflicts every Friday. Now volunteers lock shifts transparently without double-booking.",
      name: "Arjun Nair",
      role: "District Field Coordinator · Kochi"
    },
    {
      quote:
        "End-of-quarter impact reporting went from two days of spreadsheet cleanup to one verified PDF and CSV export.",
      name: "Meera Deshmukh",
      role: "Programs Lead · Pune"
    },
    {
      quote:
        "The 10 km radius alert rallied six certified nursing alumni within an hour for an urgent weekend blood drive.",
      name: "Dr. Kabir Verma",
      role: "Medical Volunteer · Jaipur"
    },
    {
      quote:
        "My university needed stamped proof of 40 civic fieldwork hours. Downloading my verified SevaConnect PDF took thirty seconds.",
      name: "Ananya Roy",
      role: "Campus Chapter Fellow · Kolkata"
    },
    {
      quote:
        "Scoped team chat keeps urgent supply dispatches focused per drive without mixing unrelated weekend threads.",
      name: "Rohan Kulkarni",
      role: "Logistics Lead · Bengaluru"
    }
  ];

  const showcaseItems = events.length > 0 ? events.slice(0, 4) : SHOWCASE_FALLBACKS;
  const safeShowcaseIdx = Math.min(activeShowcaseIdx, showcaseItems.length - 1);
  const activeShowcase = showcaseItems[safeShowcaseIdx];
  const showcaseIsFallback = events.length === 0;

  const nearbyPerPage = 3;
  const nearbyTotalPages = Math.max(1, Math.ceil(events.length / nearbyPerPage));
  const safeNearbyPage = Math.min(nearbyPage, nearbyTotalPages - 1);
  const visibleNearbyEvents = events.slice(
    safeNearbyPage * nearbyPerPage,
    safeNearbyPage * nearbyPerPage + nearbyPerPage
  );

  const activeTestimonial = testimonials[testimonialIdx];

  return (
    <SmoothScrollProvider>
      <div ref={pageRef} className="relative overflow-x-clip bg-background text-foreground">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <LandingPreloader />
        <FloatingPillMenu />

        <main id="main-content" tabIndex={-1} className="outline-none">
          {/* 1. HERO: BOLD HEADLINE REVEAL + TEAL & ORANGE ATMOSPHERE + IMPACT COUNTERS */}
        <section
          id="hero"
          className="relative flex min-h-[88vh] flex-col justify-between overflow-hidden border-b border-border bg-gradient-to-br from-teal-50/80 via-background to-ember-50/60 px-4 pb-12 pt-10 dark:from-[#07161a] dark:via-background dark:to-[#1a110a] sm:px-8 sm:pt-14"
        >
          {/* Ambient Teal & Orange radial orbs */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-12 h-80 w-80 rounded-full bg-ember-400/20 blur-3xl dark:bg-ember-500/15"
          />

          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between gap-10">
            <div className="hero-stagger flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-ember-500" />
                <span>SevaConnect · Verified NGO Portal</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" size="sm" className="bg-teal-100 text-teal-900 dark:bg-teal-950/70 dark:text-teal-200">
                  Pan-India Network
                </Badge>
                <span className="hidden sm:inline font-mono text-ember-600 dark:text-ember-400">
                  8 Cities · Field Tested
                </span>
              </div>
            </div>

            <div className="my-auto max-w-5xl py-2">
              {reducedMotion ? (
                <h1 className="text-[clamp(3.1rem,10vw,8.25rem)] font-extrabold leading-[0.95] tracking-tight text-foreground">
                  SevaConnect
                </h1>
              ) : (
                <SplitText
                  tag="h1"
                  text="SevaConnect"
                  splitType="chars"
                  effect="rise"
                  trigger="load"
                  delay={30}
                  duration={0.88}
                  textAlign="left"
                  accentColor="#f97316"
                  className="text-[clamp(3.1rem,10vw,8.25rem)] font-extrabold leading-[0.95] tracking-tight text-foreground"
                />
              )}

              <p className="hero-stagger mt-6 max-w-2xl text-lg font-medium leading-relaxed text-foreground/85 sm:text-2xl">
                <span className="font-serif italic text-teal-800 dark:text-teal-200">
                  Serve local communities with clarity
                </span>{" "}
                — uniting nearby event discovery, conflict-free shifts, and offline QR verification.
              </p>

              <div className="hero-stagger mt-8 flex flex-wrap items-center gap-4">
                <ShimmerButton
                  type="button"
                  onClick={() => navigate("/register")}
                  shimmerColor="#fb923c"
                  background="#0f766e"
                  className="h-12 px-7 text-sm font-bold shadow-lg shadow-teal-700/20"
                >
                  <span>Apply to Volunteer</span>
                  <ArrowRight className="ml-2 h-4 w-4 text-ember-200" />
                </ShimmerButton>

                <Link
                  to="/nearby"
                  className="btn-tactile inline-flex h-12 items-center gap-2 rounded-full border border-teal-600/30 bg-card/90 px-6 text-sm font-bold text-teal-800 backdrop-blur hover:border-ember-500/60 hover:bg-card dark:text-teal-200"
                >
                  <MapPin className="h-4 w-4 text-ember-500" />
                  <span>Explore Nearby Events</span>
                </Link>

                <Link
                  to="/login"
                  className="btn-tactile inline-flex h-12 items-center px-3 text-sm font-semibold text-foreground/80 underline-offset-4 hover:text-ember-600 hover:underline dark:hover:text-ember-400"
                >
                  Member Sign In
                </Link>
              </div>
            </div>

            {/* Impact Counters Bar */}
            <div className="impact-counters-band hero-stagger flex flex-col gap-8 border-t border-border/80 pt-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-4">
                <div>
                  <div className="font-mono text-2xl font-extrabold tabular-nums text-teal-700 dark:text-teal-300 sm:text-3xl">
                    {formatIndianNumber(statCounts.volunteers)}+
                  </div>
                  <div className="mt-1 h-0.5 w-10 rounded-full bg-ember-500" />
                  <div className="mt-1.5 text-xs font-medium text-muted-foreground">
                    Verified Volunteers
                  </div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-extrabold tabular-nums text-foreground sm:text-3xl">
                    {formatIndianNumber(statCounts.initiatives)}
                  </div>
                  <div className="mt-1 h-0.5 w-10 rounded-full bg-teal-500" />
                  <div className="mt-1.5 text-xs font-medium text-muted-foreground">
                    Open Initiatives
                  </div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-extrabold tabular-nums text-ember-600 dark:text-ember-400 sm:text-3xl">
                    {formatIndianNumber(statCounts.hours)}+
                  </div>
                  <div className="mt-1 h-0.5 w-10 rounded-full bg-ember-500" />
                  <div className="mt-1.5 text-xs font-medium text-muted-foreground">
                    Verified Hours
                  </div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-extrabold tabular-nums text-foreground sm:text-3xl">
                    {formatIndianNumber(statCounts.cities)}
                  </div>
                  <div className="mt-1 h-0.5 w-10 rounded-full bg-teal-500" />
                  <div className="mt-1.5 text-xs font-medium text-muted-foreground">
                    Active Cities
                  </div>
                </div>
              </div>

              <a
                href="#features"
                className="inline-flex items-center gap-2 self-start text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-teal-700 dark:hover:text-teal-300 lg:self-end"
              >
                <span>Scroll to explore</span>
                <ArrowDown className={`h-3.5 w-3.5 text-ember-500 ${reducedMotion ? "" : "animate-bounce"}`} />
              </a>
            </div>
          </div>
        </section>

        {/* HUMANISE SCROLL-SCRUBBED KINETIC TYPOGRAPHY RIBBON */}
        <section
          aria-hidden="true"
          className="humanise-scrub-band overflow-hidden border-b border-border bg-card/65 py-6 select-none"
        >
          <div className="humanise-scrub-track-a flex w-max gap-8 whitespace-nowrap font-mono text-xs font-bold uppercase tracking-[0.28em] text-teal-700/80 dark:text-teal-300/80">
            {Array.from({ length: 4 }).map((_, idx) => (
              <span key={idx}>
                VERIFIED VOLUNTEERS • NEARBY MAP • OFFLINE SIGNED QR • TRANSPARENT HOURS •
              </span>
            ))}
          </div>
          <div className="humanise-scrub-track-b mt-2.5 flex w-max gap-8 whitespace-nowrap text-2xl font-extrabold uppercase tracking-tight text-foreground/15 dark:text-white/15 sm:text-3xl">
            {Array.from({ length: 4 }).map((_, idx) => (
              <span key={idx}>
                LOCAL ACTION <span className="text-ember-500/60">/</span> FIELD CLARITY{" "}
                <span className="text-teal-500/60">/</span> SHARED IMPACT{" "}
                <span className="text-ember-500/60">/</span>
              </span>
            ))}
          </div>
        </section>

        {/* 2. CARDS THAT SLIDE AND TILT (REACT BITS TILTED CARD + GSAP SCROLL SLIDE) */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="gs-reveal flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ember-600 dark:text-ember-400">
                01 · Core Capabilities
              </div>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">
                Built for real-world field coordination.
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Tilt any pillar to inspect field-tested offline QR, shift matching, and verified export guarantees.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            {pillars.map((p) => {
              const Icon = p.icon;
              const isOrange = p.accent === "orange";
              return (
                <div key={p.title} className="slide-tilt-card">
                  <TiltedCard
                    containerWidth="100%"
                    containerHeight="265px"
                    imageWidth="100%"
                    imageHeight="265px"
                    rotateAmplitude={lowPower ? 0 : 10}
                    scaleOnHover={lowPower ? 1 : 1.03}
                    smoothness={0.35}
                    intro={false}
                    glare={lowPower ? 0 : 0.25}
                    glareColor={isOrange ? "#fb923c" : "#2dd4bf"}
                    shadow={lowPower ? 0 : 0.28}
                    showTooltip={false}
                    radius="1.5rem"
                    className="w-full"
                  >
                    <div className="flex h-full w-full flex-col justify-between rounded-3xl border border-border bg-card p-5 sm:p-7 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className={`inline-flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl ${
                            isOrange
                              ? "bg-ember-100 text-ember-600 dark:bg-ember-700/30 dark:text-ember-300"
                              : "bg-teal-100 text-teal-700 dark:bg-teal-950/80 dark:text-teal-300"
                          }`}
                        >
                          <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            isOrange
                              ? "border-ember-300 text-ember-700 dark:border-ember-700/60 dark:text-ember-300"
                              : "border-teal-300 text-teal-800 dark:border-teal-800 dark:text-teal-300"
                          }
                        >
                          {p.badge}
                        </Badge>
                      </div>

                      <div className="mt-4">
                        <h3 className="text-lg sm:text-xl font-bold text-foreground">{p.title}</h3>
                        <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-muted-foreground">{p.desc}</p>
                      </div>
                    </div>
                  </TiltedCard>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. ONE DARK SECTION WITH VANTA DOTS (01 / 04 SHOWCASE) */}
        <section
          id="vanta-dots"
          className="relative overflow-hidden border-y border-teal-500/20 bg-[#071115] py-20 text-white sm:py-28"
        >
          {!reducedMotion && !lowPower && (
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#071115]"
                />
              }
            >
              <VantaDotsBg />
            </Suspense>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071115]/70 via-[#071115]/45 to-[#071115]/85"
          />

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
            <div className="gs-reveal flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-teal-300">
                  <span className="h-2 w-2 rounded-full bg-ember-500" />
                  <span>02 · Featured Drives Matrix</span>
                </div>
                <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">
                  Active initiatives in motion
                </h2>
              </div>
              <div className="font-mono text-base font-bold tabular-nums text-ember-400">
                {String(safeShowcaseIdx + 1).padStart(2, "0")} /{" "}
                {String(showcaseItems.length).padStart(2, "0")}
              </div>
            </div>

            <div className="gs-reveal mt-10 grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="divide-y divide-white/15 border-y border-white/15 lg:col-span-7">
                {showcaseItems.map((ev, idx) => {
                  const isActive = idx === safeShowcaseIdx;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      aria-pressed={isActive}
                      onMouseEnter={() => setActiveShowcaseIdx(idx)}
                      onFocus={() => setActiveShowcaseIdx(idx)}
                      onClick={() => setActiveShowcaseIdx(idx)}
                      className={`group flex w-full items-center justify-between gap-4 px-4 py-5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400 ${
                        isActive ? "bg-teal-950/65" : "hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <span
                          className={`font-mono text-sm font-bold pt-0.5 ${
                            isActive ? "text-ember-400" : "text-teal-400/70"
                          }`}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <div className="text-lg font-bold text-white sm:text-xl">{ev.title}</div>
                          <div className="mt-1 text-xs text-slate-300">
                            {ev.cause} · {ev.city} · {formatIndianDate(ev.start_at)}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          isActive
                            ? "translate-x-0 text-ember-400"
                            : "-translate-x-1 text-slate-400 group-hover:translate-x-0"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {activeShowcase && (
                <div
                  ref={showcasePreviewRef}
                  className="rounded-3xl border border-white/15 bg-[#0b1a1f]/90 p-7 shadow-2xl backdrop-blur-md lg:col-span-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CauseBadge cause={activeShowcase.cause} size="sm" />
                    <span className="rounded-full bg-ember-500/20 px-3 py-1 text-xs font-semibold text-ember-300">
                      {formatIndianNumber(activeShowcase.open_spots)} spots open
                    </span>
                  </div>

                  <h3 className="mt-5 text-2xl font-bold leading-snug text-white [overflow-wrap:anywhere]">
                    {activeShowcase.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {activeShowcase.description}
                  </p>

                  <div className="mt-6 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>City</span>
                      <span className="font-semibold text-white">{activeShowcase.city}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Date</span>
                      <span className="font-semibold text-white">
                        {formatIndianDate(activeShowcase.start_at)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Roster</span>
                      <span className="font-semibold text-teal-300">
                        {formatIndianNumber(activeShowcase.approved_count)}/{formatIndianNumber(activeShowcase.volunteers_needed)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 flex gap-3">
                    <Link
                      to={showcaseIsFallback ? "/nearby" : `/events/${activeShowcase.id}`}
                      className="btn-tactile inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ember-500 px-5 text-xs font-bold text-white hover:bg-ember-600"
                    >
                      <span>
                        {showcaseIsFallback ? "Explore on Nearby Map" : "View Shifts & Apply"}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4. NEARBY OPPORTUNITIES SPOTLIGHT GRID */}
        <section id="nearby-grid" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24">
          <div className="gs-reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-400">
                03 · Nearby Opportunities
              </div>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Ready for your local chapter
              </h2>
            </div>

            <div className="flex items-center gap-3">
              {events.length > 0 && nearbyTotalPages > 1 && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold tabular-nums text-muted-foreground">
                    {safeNearbyPage + 1}/{nearbyTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setNearbyPage((p) => (p - 1 + nearbyTotalPages) % nearbyTotalPages)}
                    aria-label="Previous nearby events page"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setNearbyPage((p) => (p + 1) % nearbyTotalPages)}
                    aria-label="Next nearby events page"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
              <Link
                to="/nearby"
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-foreground hover:border-teal-500/50 hover:bg-muted"
              >
                <Compass className="h-3.5 w-3.5 text-ember-500" />
                <span>Open Interactive Map</span>
              </Link>
            </div>
          </div>

          {events.length > 0 ? (
            <div className="gs-reveal mt-10 grid gap-5 md:grid-cols-3">
              {visibleNearbyEvents.map((ev) => (
                <SpotlightCard
                  key={ev.id}
                  theme={theme}
                  spotlightColor={theme === "dark" ? "#2dd4bf" : "#0f766e"}
                  intensity={theme === "dark" ? 0.16 : 0.12}
                  className="flex flex-col justify-between rounded-3xl border border-border !bg-card p-6 !shadow-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CauseBadge cause={ev.cause} size="sm" />
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-ember-600 dark:text-ember-400">
                        <Users className="h-3.5 w-3.5" /> {formatIndianNumber(ev.open_spots)} open
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-foreground line-clamp-2 [overflow-wrap:anywhere]">{ev.title}</h3>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                      <span className="truncate">
                        {ev.city} · {formatIndianDate(ev.start_at)}
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {ev.description}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {(ev.required_skills || []).slice(0, 2).map((sk) => (
                        <Badge key={sk} variant="outline" size="sm">
                          {sk.replace(/_/g, " ")}
                        </Badge>
                      ))}
                    </div>
                    <Link
                      to={`/events/${ev.id}`}
                      className="text-xs font-bold text-teal-700 hover:text-ember-600 hover:underline dark:text-teal-300"
                    >
                      View Shifts →
                    </Link>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          ) : (
            <div className="gs-reveal mt-10 grid gap-5 md:grid-cols-3">
              {[
                {
                  tag: "GPS Radius Search",
                  title: "Find drives 5–50 km away",
                  desc: "Use live location or any city pincode to discover vetted neighborhood drives.",
                  to: "/nearby"
                },
                {
                  tag: "Cause Filters",
                  title: "Match skills & shifts",
                  desc: "Filter open drives across healthcare, education, relief logistics, and climate.",
                  to: "/events"
                },
                {
                  tag: "Verified Onboarding",
                  title: "Apply once to join the field",
                  desc: "Submit skills and availability once to unlock shift bookings and offline QR passes.",
                  to: "/register"
                }
              ].map((card) => (
                <SpotlightCard
                  key={card.title}
                  theme={theme}
                  spotlightColor={theme === "dark" ? "#fb923c" : "#0f766e"}
                  intensity={theme === "dark" ? 0.16 : 0.12}
                  className="flex flex-col justify-between rounded-3xl border border-border !bg-card p-6 !shadow-sm"
                >
                  <div>
                    <Badge variant="secondary" className="bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200">
                      {card.tag}
                    </Badge>
                    <h3 className="mt-4 text-lg font-bold text-foreground">{card.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{card.desc}</p>
                  </div>
                  <div className="mt-6 border-t border-border pt-4">
                    <Link
                      to={card.to}
                      className="text-xs font-bold text-ember-600 hover:underline dark:text-ember-400"
                    >
                      {card.tag} →
                    </Link>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          )}
        </section>

        {/* 5. TESTIMONIALS CAROUSEL (01 / 06) + PARTNER NGO MARQUEE */}
        <section id="voices" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
          <div className="gs-reveal rounded-3xl border border-border bg-card p-8 shadow-sm sm:p-12">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
              <div>
                <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ember-600 dark:text-ember-400">
                  Voices From The Field
                </div>
                <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                  Volunteers & NGO Coordinators
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <span aria-live="polite" className="font-mono text-sm font-bold tabular-nums text-foreground">
                  {String(testimonialIdx + 1).padStart(2, "0")} /{" "}
                  {String(testimonials.length).padStart(2, "0")}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setTestimonialIdx((i) => (i - 1 + testimonials.length) % testimonials.length)}
                  aria-label="Previous testimonial"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setTestimonialIdx((i) => (i + 1) % testimonials.length)}
                  aria-label="Next testimonial"
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div ref={testimonialRef} className="py-8 sm:py-10">
              <blockquote className="max-w-4xl font-serif text-xl leading-relaxed text-foreground sm:text-3xl sm:leading-snug">
                “{activeTestimonial.quote}”
              </blockquote>
              <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-base font-bold text-foreground">{activeTestimonial.name}</div>
                  <div className="text-xs font-medium text-teal-700 dark:text-teal-300">
                    {activeTestimonial.role}
                  </div>
                </div>
                <div className="flex gap-1.5" role="tablist" aria-label="Choose testimonial">
                  {testimonials.map((item, idx) => (
                    <button
                      key={item.name}
                      type="button"
                      role="tab"
                      aria-selected={idx === testimonialIdx}
                      aria-label={`View quote ${idx + 1}`}
                      onClick={() => setTestimonialIdx(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === testimonialIdx
                          ? "w-7 bg-gradient-to-r from-teal-500 to-ember-500"
                          : "w-2 bg-border hover:bg-muted-foreground"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-12">
            <div className="mb-5 text-center font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
              Partner NGO Coalition · Sample Network
            </div>
            <Marquee
              pauseOnHover
              repeat={3}
              className={reducedMotion ? "[&_div]:!animate-none justify-center" : ""}
            >
              {PARTNER_NGOS.map((ngo) => (
                <div
                  key={ngo.name}
                  className="flex items-center gap-3 rounded-full border border-border bg-card px-5 py-2.5 text-sm shadow-sm"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                    {ngo.name.charAt(0)}
                  </span>
                  <span className="font-semibold text-foreground">{ngo.name}</span>
                  <span className="text-xs text-ember-600 dark:text-ember-400">· {ngo.sector}</span>
                </div>
              ))}
            </Marquee>
          </div>
        </section>
        </main>

        {/* 6. FOOTER */}
        <footer className="border-t border-border bg-teal-950 px-4 py-14 text-slate-100 sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 md:flex-row md:items-center">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-teal-300">
                <HeartHandshake className="h-4 w-4 text-ember-400" />
                <span>SevaConnect</span>
              </div>
              <p className="mt-2 max-w-md text-sm text-slate-200">
                Empowering local NGO chapters and field volunteers with reliable shift coordination and verified hours.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-200">
              <Link to="/privacy" className="hover:text-white hover:underline">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-white hover:underline">
                Terms of Service
              </Link>
              <a href="mailto:hello@sevaconnect.org" className="inline-flex items-center gap-1.5 hover:text-white hover:underline">
                <Mail className="h-3.5 w-3.5 text-teal-300" /> hello@sevaconnect.org
              </a>
              <a href="tel:+911140892400" className="inline-flex items-center gap-1.5 hover:text-white hover:underline">
                <Phone className="h-3.5 w-3.5 text-ember-400" /> +91 (011) 4089-2400
              </a>
              <ShieldCheck className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
          </div>
        </footer>

        {/* 7. KEEP SCROLLING TO THE NEXT PAGE */}
        <KeepScrollingNextPage nextPath="/nearby" />
      </div>
    </SmoothScrollProvider>
  );
}
