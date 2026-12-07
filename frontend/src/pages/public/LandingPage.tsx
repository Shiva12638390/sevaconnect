import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useLenis } from "lenis/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CalendarCheck,
  Compass,
  FileCheck2,
  HeartHandshake,
  Mail,
  MapPin,
  MessageSquareText,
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
  { name: "GreenRoots Trust", sector: "Urban Forestry", code: "GR" },
  { name: "Annapurna Seva", sector: "Food Relief", code: "AS" },
  { name: "VidyaDeep Collective", sector: "Education", code: "VD" },
  { name: "Prana Medical Net", sector: "Healthcare", code: "PM" },
  { name: "NadiClean Initiative", sector: "Watershed", code: "NC" },
  { name: "Aasha Care Circle", sector: "Elder Care", code: "AC" },
  { name: "Sahyog Relief Grid", sector: "Disaster Aid", code: "SR" },
  { name: "Yuva Civic Corps", sector: "Youth Mentorship", code: "YC" }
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

const FEATURE_SURFACE_GRADIENTS = [
  "from-[#092b2a] via-[#0c3f3d] to-[#07181b]",
  "from-[#131735] via-[#1c1b47] to-[#0a1426]",
  "from-[#08241d] via-[#0f3a2f] to-[#071315]",
  "from-[#1c1326] via-[#18223d] to-[#081018]"
];

const ZIPPER_CAPABILITIES = [
  {
    title: "Nearby GPS Discovery",
    tag: "5–50 km Radius",
    summary: "Pinpoint community drives by live coordinates or Indian pincode with instant distance sorting.",
    icon: MapPin
  },
  {
    title: "Offline Signed QR Passes",
    tag: "Zero Signal Ready",
    summary: "IndexedDB-cached Argon2id PIN badges let field coordinators verify arrivals even offline.",
    icon: QrCode
  },
  {
    title: "Conflict-Free Shift Locks",
    tag: "Overlap Guard",
    summary: "Atomic capacity updates and overlap detection prevent double-booked volunteer rosters.",
    icon: CalendarCheck
  },
  {
    title: "Live Roll Call & Chat",
    tag: "Coordinator Desk",
    summary: "Real-time event messaging plus instant Check In, Check Out, and Present attendance marking.",
    icon: MessageSquareText
  },
  {
    title: "Verified Impact PDFs",
    tag: "Audit Grade",
    summary: "Export official service logs, multilingual PDFs, and verified hour certificates in one click.",
    icon: FileCheck2
  }
];

const EDITORIAL_TESTIMONIALS = [
  {
    chapter: "North Ward Camp · New Delhi",
    leadBefore: "Offline QR check-in took ",
    highlight: "three seconds",
    leadAfter: " in zero signal.",
    quote:
      "Having my signed QR card cached offline meant check-in took three seconds at an outer-ward flood camp where cellular signal dropped to zero.",
    name: "Priya Sharma",
    role: "Education & Relief Volunteer · New Delhi"
  },
  {
    chapter: "Coastal Aid Chapter · Kochi",
    leadBefore: "Scheduling shifts runs on ",
    highlight: "zero double-booking",
    leadAfter: " every weekend.",
    quote:
      "Scheduling shifts used to mean spreadsheet conflicts every Friday. Now volunteers lock shifts transparently without double-booking across neighborhoods.",
    name: "Arjun Nair",
    role: "District Field Coordinator · Kochi"
  },
  {
    chapter: "Programs Office · Pune",
    leadBefore: "Quarterly reporting is now ",
    highlight: "one clean export",
    leadAfter: " instead of spreadsheets.",
    quote:
      "End-of-quarter impact reporting went from two days of spreadsheet cleanup to one verified PDF and CSV export ready for board audits.",
    name: "Meera Deshmukh",
    role: "Programs Lead · Pune"
  },
  {
    chapter: "Medical Relief Net · Jaipur",
    leadBefore: "Radius alerts mobilized six clinicians in ",
    highlight: "under an hour",
    leadAfter: ".",
    quote:
      "The 10 km radius alert rallied six certified nursing alumni within an hour for an urgent weekend blood and triage drive.",
    name: "Dr. Kabir Verma",
    role: "Medical Volunteer · Jaipur"
  },
  {
    chapter: "Campus Civic Corps · Kolkata",
    leadBefore: "Downloading stamped proof took ",
    highlight: "thirty seconds",
    leadAfter: " end to end.",
    quote:
      "My university needed stamped proof of 40 civic fieldwork hours. Downloading my verified SevaConnect PDF took thirty seconds.",
    name: "Ananya Roy",
    role: "Campus Chapter Fellow · Kolkata"
  },
  {
    chapter: "Supply Logistics · Bengaluru",
    leadBefore: "Scoped event rooms keep field ",
    highlight: "dispatches crystal clear",
    leadAfter: ".",
    quote:
      "Scoped team chat keeps urgent supply dispatches focused per drive without mixing unrelated weekend threads.",
    name: "Rohan Kulkarni",
    role: "Logistics Lead · Bengaluru"
  }
];

function dispatchLandingHeaderState(detail: { open?: boolean; dark?: boolean }) {
  window.dispatchEvent(new CustomEvent("sevaconnect:landing-header", { detail }));
}

function LandingPageContent() {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const lenis = useLenis();
  const reducedMotion = usePrefersReducedMotion();
  const lowPower = useLowPowerDevice();

  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroBrandRef = useRef<HTMLSpanElement | null>(null);
  const dockBrandRef = useRef<HTMLSpanElement | null>(null);
  const zipperPinRef = useRef<HTMLElement | null>(null);
  const featuredSectionRef = useRef<HTMLElement | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [nearbyPage, setNearbyPage] = useState(0);
  const [activeZipperIdx, setActiveZipperIdx] = useState(0);
  const [heroDocked, setHeroDocked] = useState(false);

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

  // Refresh ScrollTrigger measurements whenever async public events render
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(id);
  }, [events.length]);

  useEffect(() => {
    return () => {
      dispatchLandingHeaderState({ open: false, dark: false });
    };
  }, []);

  const smoothScrollTo = (target: string | number) => {
    if (lenis) {
      lenis.scrollTo(target, { offset: typeof target === "string" ? -64 : 0, duration: 1.05 });
      return;
    }
    if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: reducedMotion ? "auto" : "smooth" });
      return;
    }
    document.querySelector(target)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  };

  // Core HumaniseDigital-style GSAP ScrollTrigger & Flip Choreography
  useGSAP(
    () => {
      if (reducedMotion || !pageRef.current) {
        setStatCounts({
          volunteers: 20,
          initiatives: targetInitiatives,
          hours: 310,
          cities: 8
        });
        setHeroDocked(true);
        return;
      }

      // 1. Header Morph (compact logo -> full SevaConnect wordmark after scrolling past 240px)
      ScrollTrigger.create({
        trigger: "#hero",
        start: "top+=240px top",
        onEnter: () => dispatchLandingHeaderState({ open: true }),
        onLeaveBack: () => dispatchLandingHeaderState({ open: false })
      });

      // Dynamic dark-header inversion over dark Featured Drives stack
      if (featuredSectionRef.current) {
        ScrollTrigger.create({
          trigger: featuredSectionRef.current,
          start: "top 64px",
          end: "bottom 64px",
          onEnter: () => dispatchLandingHeaderState({ dark: true }),
          onLeave: () => dispatchLandingHeaderState({ dark: false }),
          onEnterBack: () => dispatchLandingHeaderState({ dark: true }),
          onLeaveBack: () => dispatchLandingHeaderState({ dark: false })
        });
      }

      // 2. Hero Entrance Stagger
      gsap.from(".hero-stagger", {
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity"
      });

      gsap.fromTo(
        ".hero-micro-label",
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.8, delay: 0.25, ease: "power2.out" }
      );

      // 3. Impact Counters Roll-Up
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

      // 4. Desktop/Tablet Responsive Choreography (GSAP MatchMedia)
      const mm = gsap.matchMedia();

      mm.add("(min-width: 768px)", () => {
        // 4A. Hero "SevaConnect" -> Editorial Mission Line-2 Scrubbed Flight (GSAP Flip equivalent without DOM reparenting)
        const heroBrand = heroBrandRef.current;
        const dockBrand = dockBrandRef.current;
        if (heroBrand && dockBrand) {
          const measureFlight = () => {
            const prev = heroBrand.style.transform;
            heroBrand.style.transform = "none";
            const hr = heroBrand.getBoundingClientRect();
            const dr = dockBrand.getBoundingClientRect();
            heroBrand.style.transform = prev;
            const scale = hr.height > 0 ? dr.height / hr.height : 0.65;
            return {
              x: dr.left - hr.left,
              y: dr.top - hr.top,
              scale
            };
          };

          gsap.to(heroBrand, {
            x: () => measureFlight().x,
            y: () => measureFlight().y,
            scale: () => measureFlight().scale,
            ease: "none",
            scrollTrigger: {
              trigger: "#hero",
              start: "top 64px",
              endTrigger: "#editorial-intro",
              end: "top 30%",
              scrub: 0.55,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                setHeroDocked(self.progress >= 0.99);
              }
            }
          });
        }

        // 4B. Featured Drives Sticky Card Stack: Scale + Depth Dimming + Floating Badge Parallax
        const featuredCards = gsap.utils.toArray<HTMLElement>(".featured-stack-card");
        featuredCards.forEach((card, idx) => {
          const inner = card.querySelector<HTMLElement>(".featured-card-surface");
          const badge = card.querySelector<HTMLElement>(".featured-badge-parallax");
          const railFill = card.querySelector<HTMLElement>(".featured-rail-fill");

          if (badge) {
            gsap.fromTo(
              badge,
              { y: 36, scale: 0.95 },
              {
                y: -36,
                scale: 1.03,
                ease: "none",
                scrollTrigger: {
                  trigger: card,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.6
                }
              }
            );
          }

          if (railFill) {
            gsap.fromTo(
              railFill,
              { scaleX: 0.15 },
              {
                scaleX: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: card,
                  start: "top 80%",
                  end: "top 20%",
                  scrub: true
                }
              }
            );
          }

          if (inner && idx < featuredCards.length - 1) {
            const nextCard = featuredCards[idx + 1];
            gsap.to(inner, {
              scale: 0.94,
              opacity: 0.62,
              ease: "none",
              scrollTrigger: {
                trigger: nextCard,
                start: "top 90%",
                end: "top 18%",
                scrub: 0.5
              }
            });
          }
        });

        // 4C. Pinned "Zipper Mode" Capabilities Showcase (~1700px pinned scroll runway)
        const zipperSection = zipperPinRef.current;
        if (zipperSection) {
          const zipperRows = gsap.utils.toArray<HTMLElement>(".zipper-row");
          const zipTl = gsap.timeline({
            scrollTrigger: {
              trigger: zipperSection,
              start: "top top",
              end: "+=1700",
              pin: true,
              scrub: 0.7,
              anticipatePin: 1,
              onUpdate: (self) => {
                const idx = Math.min(
                  ZIPPER_CAPABILITIES.length - 1,
                  Math.max(0, Math.floor(self.progress * ZIPPER_CAPABILITIES.length))
                );
                setActiveZipperIdx(idx);
              }
            }
          });

          zipperRows.forEach((row, idx) => {
            if (idx === 0) return;
            const fromRight = idx % 2 === 1;
            zipTl.fromTo(
              row,
              { xPercent: fromRight ? 42 : -42, opacity: 0 },
              { xPercent: 0, opacity: 1, duration: 1, ease: "power2.out" },
              (idx - 1) * 0.85
            );
          });
        }
      });

      // Mobile / Narrow Fallback (no pin/cross-section flight clipping)
      mm.add("(max-width: 767px)", () => {
        setHeroDocked(true);
        gsap.utils.toArray<HTMLElement>(".zipper-row").forEach((row, idx) => {
          if (idx === 0) return;
          gsap.from(row, {
            x: idx % 2 === 1 ? 36 : -36,
            opacity: 0,
            duration: 0.6,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: row,
              start: "top 88%",
              once: true
            }
          });
        });
      });

      // 5. Tilted Capability Cards Entrance
      gsap.from(".slide-tilt-card", {
        x: (idx) => (idx % 2 === 0 ? -40 : 40),
        y: 24,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: ".pillar-cards-grid",
          start: "top 82%",
          once: true
        }
      });

      // 6. Stacked Editorial Testimonial Cards Entrance
      gsap.utils.toArray<HTMLElement>(".testimonial-editorial-card").forEach((card) => {
        gsap.fromTo(
          card,
          { y: 42, scale: 0.97, opacity: 0.2 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: card,
              start: "top 94%",
              end: "top 58%",
              scrub: 0.45
            }
          }
        );
      });

      // 7. Generic Reveals
      gsap.utils.toArray<HTMLElement>(".gs-reveal").forEach((el) => {
        gsap.from(el, {
          y: 26,
          opacity: 0,
          duration: 0.68,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true
          }
        });
      });

      // 8. Dual Opposing Scroll-Scrubbed Tracks (Ribbon & Partner Logo Wall)
      gsap.to(".humanise-scrub-track-a", {
        xPercent: -18,
        ease: "none",
        scrollTrigger: {
          trigger: ".humanise-scrub-band",
          start: "top bottom",
          end: "bottom top",
          scrub: 0.75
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
            scrub: 0.75
          }
        }
      );

      gsap.fromTo(
        ".partner-wall-track-a",
        { xPercent: 0 },
        {
          xPercent: -24,
          ease: "none",
          scrollTrigger: {
            trigger: ".partner-logo-wall",
            start: "top bottom",
            end: "bottom top",
            scrub: 0.65
          }
        }
      );

      gsap.fromTo(
        ".partner-wall-track-b",
        { xPercent: -24 },
        {
          xPercent: 0,
          ease: "none",
          scrollTrigger: {
            trigger: ".partner-logo-wall",
            start: "top bottom",
            end: "bottom top",
            scrub: 0.65
          }
        }
      );

      return () => {
        mm.revert();
      };
    },
    { scope: pageRef, dependencies: [reducedMotion, targetInitiatives] }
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

  const showcaseItems = useMemo(
    () => (events.length > 0 ? events.slice(0, 4) : SHOWCASE_FALLBACKS),
    [events]
  );
  const showcaseIsFallback = events.length === 0;

  const nearbyPerPage = 3;
  const nearbyTotalPages = Math.max(1, Math.ceil(events.length / nearbyPerPage));
  const safeNearbyPage = Math.min(nearbyPage, nearbyTotalPages - 1);
  const visibleNearbyEvents = events.slice(
    safeNearbyPage * nearbyPerPage,
    safeNearbyPage * nearbyPerPage + nearbyPerPage
  );

  const activeZipper = ZIPPER_CAPABILITIES[activeZipperIdx] || ZIPPER_CAPABILITIES[0];

  return (
    <div ref={pageRef} className="relative overflow-x-clip bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <LandingPreloader onDone={() => ScrollTrigger.refresh()} />
      <FloatingPillMenu />

      <main id="main-content" tabIndex={-1} className="outline-none">
        {/* 1. HERO CANVAS (OPEN OVERFLOW SO BRAND WORDMARK FLIES INTO SECTION 2) */}
        <section
          id="hero"
          className="relative z-20 flex min-h-[calc(100vh-4rem)] flex-col justify-between bg-gradient-to-br from-teal-50/80 via-background to-ember-50/60 px-4 pb-10 pt-8 dark:from-[#07161a] dark:via-background dark:to-[#1a110a] sm:px-8 sm:pt-12"
        >
          {/* Ambient clipped glows layer */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/15" />
            <div className="absolute -bottom-24 left-12 h-80 w-80 rounded-full bg-ember-400/20 blur-3xl dark:bg-ember-500/15" />
          </div>

          <div className="relative z-20 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between gap-8">
            <div className="hero-stagger flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-ember-500" />
                <span>SevaConnect · Verified NGO Portal</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant="secondary"
                  size="sm"
                  className="bg-teal-100 text-teal-900 dark:bg-teal-950/70 dark:text-teal-200"
                >
                  Pan-India Network
                </Badge>
                <span className="hidden font-mono text-ember-600 dark:text-ember-400 sm:inline">
                  8 Cities · Field Tested
                </span>
              </div>
            </div>

            {/* Center Monumental Brand Typography + Flanking Micro-Labels */}
            <div className="my-auto py-4">
              <div className="flex items-center justify-center gap-4 md:justify-between">
                <span className="hero-micro-label hidden font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground md:inline-block">
                  WE ARE
                </span>

                <div className="relative z-30 text-center">
                  <span
                    ref={heroBrandRef}
                    className={`inline-block origin-top-left will-change-transform transition-opacity duration-100 ${
                      !reducedMotion && heroDocked ? "pointer-events-none md:opacity-0" : "opacity-100"
                    }`}
                  >
                    {reducedMotion ? (
                      <h1 className="text-[clamp(2.9rem,9.5vw,7.75rem)] font-extrabold leading-[0.95] tracking-tight text-foreground">
                        SevaConnect
                      </h1>
                    ) : (
                      <SplitText
                        tag="h1"
                        text="SevaConnect"
                        splitType="chars"
                        effect="rise"
                        trigger="load"
                        delay={28}
                        duration={0.85}
                        textAlign="center"
                        accentColor="#f97316"
                        className="text-[clamp(2.9rem,9.5vw,7.75rem)] font-extrabold leading-[0.95] tracking-tight text-foreground"
                      />
                    )}
                  </span>
                </div>

                <span className="hero-micro-label hidden font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground md:inline-block">
                  EST. 2026
                </span>
              </div>

              <p className="hero-stagger mx-auto mt-7 max-w-2xl text-center text-lg font-medium leading-relaxed text-foreground/85 sm:text-xl">
                Connecting NGOs to communities through{" "}
                <span className="font-serif italic text-ember-600 dark:text-ember-400">
                  verified field experiences
                </span>
                .
              </p>

              <div className="hero-stagger mt-7 flex flex-wrap items-center justify-center gap-3.5">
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

            {/* Hero Bottom Scroll Footer Bar */}
            <div className="hero-stagger flex flex-wrap items-center justify-between gap-4 border-t border-border/80 pt-5 text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
              <button
                type="button"
                onClick={() => smoothScrollTo("#editorial-intro")}
                className="inline-flex items-center gap-2 transition-colors hover:text-teal-700 dark:hover:text-teal-300"
              >
                <ArrowDown className={`h-3.5 w-3.5 text-ember-500 ${reducedMotion ? "" : "animate-bounce"}`} />
                <span>Scroll to Explore</span>
              </button>

              <button
                type="button"
                onClick={() => smoothScrollTo("#vanta-dots")}
                className="hidden items-center gap-1 transition-colors hover:text-ember-600 dark:hover:text-ember-400 sm:inline-flex"
              >
                <span>Featured Drives</span>
                <sup className="text-[9px] text-ember-500">04</sup>
              </button>
            </div>
          </div>
        </section>

        {/* 2. EDITORIAL MISSION LOCKUP (HERO BRAND LANDS HERE ON SCROLL) */}
        <section
          id="editorial-intro"
          className="relative z-10 border-y border-border bg-background px-4 py-20 sm:px-8 sm:py-32"
        >
          <div className="mx-auto max-w-7xl">
            <h2 className="text-[clamp(2.35rem,6.4vw,5.25rem)] font-extrabold leading-[1.03] tracking-tight text-foreground">
              <span className="block">We</span>
              <span className="block">
                <span
                  ref={dockBrandRef}
                  className={`inline-block transition-opacity duration-150 ${
                    reducedMotion || heroDocked
                      ? "text-teal-700 opacity-100 dark:text-teal-400"
                      : "select-none text-transparent opacity-0"
                  }`}
                >
                  SevaConnect
                </span>
              </span>
              <span className="block">local drives</span>
              <span className="block">
                to generate real{" "}
                <span className="text-ember-500 dark:text-ember-400">impact</span>
              </span>
            </h2>

            <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:items-end">
              <div className="gs-reveal lg:col-span-6 lg:col-start-7">
                <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                  We build where communities, field coordinators, and volunteer logistics meet.
                  Offline-ready QR badges, conflict-free shifts, and verified service records —
                  every action tracked transparently.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-5">
                  <Link
                    to="/nearby"
                    className="group inline-flex items-center gap-3 text-sm font-bold text-foreground transition-colors hover:text-ember-600 dark:hover:text-ember-400"
                  >
                    <span>Explore Nearby Map</span>
                    <span className="h-2.5 w-2.5 rounded-full bg-ember-500 transition-transform duration-300 group-hover:scale-150" />
                  </Link>
                  <Link
                    to="/events"
                    className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 hover:underline dark:text-teal-300"
                  >
                    Browse All Drives →
                  </Link>
                </div>
              </div>
            </div>

            {/* Impact Counters Bar */}
            <div className="impact-counters-band gs-reveal mt-16 grid grid-cols-2 gap-6 border-t border-border/80 pt-8 sm:grid-cols-4">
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

        {/* 3. FEATURED DRIVES — FULL-BLEED STICKY STACKING PARALLAX CARDS (01 — 04) */}
        <section
          id="vanta-dots"
          ref={featuredSectionRef}
          className="relative border-b border-teal-500/20 bg-[#071115] px-4 py-20 text-white sm:px-8 sm:py-28"
        >
          {!reducedMotion && !lowPower && (
            <Suspense
              fallback={
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#071115]" />
              }
            >
              <VantaDotsBg />
            </Suspense>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071115]/75 via-[#071115]/45 to-[#071115]/90"
          />

          <div className="relative z-10 mx-auto max-w-7xl">
            <div className="gs-reveal flex flex-wrap items-end justify-between gap-4 pb-10">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-teal-300">
                  <span className="h-2 w-2 rounded-full bg-ember-500" />
                  <span>01 · Featured Initiatives</span>
                </div>
                <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-6xl">
                  Featured Drives
                  <sup className="ml-1.5 font-mono text-lg font-bold text-ember-400 sm:text-2xl">
                    0{showcaseItems.length}
                  </sup>
                </h2>
              </div>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-slate-300">
                SCROLL TO EXPLORE
              </span>
            </div>

            {/* Vertical Sticky Stacking Card Runway */}
            <div className="space-y-8 md:space-y-12">
              {showcaseItems.map((ev, idx) => {
                const gradient = FEATURE_SURFACE_GRADIENTS[idx % FEATURE_SURFACE_GRADIENTS.length];
                return (
                  <article
                    key={ev.id}
                    className="featured-stack-card md:sticky"
                    style={{
                      top: `calc(5.25rem + ${idx * 14}px)`,
                      zIndex: 10 + idx
                    }}
                  >
                    <div
                      className={`featured-card-surface relative flex min-h-[460px] flex-col justify-between overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br ${gradient} p-6 shadow-2xl sm:min-h-[540px] sm:p-10`}
                    >
                      {/* Decorative glowing geometric arcs matching Humanise Showcase */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-teal-400/20"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full border border-ember-400/20"
                      />

                      {/* Card Top Row: 01 ——— 04 progress meter + Open spots */}
                      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums text-white/90">
                          <span>{String(idx + 1).padStart(2, "0")}</span>
                          <div className="h-0.5 w-16 overflow-hidden rounded-full bg-white/25 sm:w-24">
                            <div className="featured-rail-fill h-full w-full origin-left bg-ember-400" />
                          </div>
                          <span className="text-white/55">
                            {String(showcaseItems.length).padStart(2, "0")}
                          </span>
                        </div>

                        <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-semibold text-ember-300 backdrop-blur-sm">
                          {formatIndianNumber(ev.open_spots)} spots open
                        </span>
                      </div>

                      {/* Center Floating Parallax Cause Emblem Badge */}
                      <div className="featured-badge-parallax relative z-10 my-8 flex justify-center">
                        <div className="flex max-w-xs flex-col items-center rounded-3xl border border-white/20 bg-white/95 px-8 py-6 text-center text-slate-900 shadow-2xl">
                          <CauseBadge cause={ev.cause} size="sm" />
                          <div className="mt-3 text-base font-extrabold tracking-tight text-slate-900">
                            {ev.city}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] font-semibold text-teal-700">
                            {formatIndianDate(ev.start_at)} ·{" "}
                            {formatIndianNumber(ev.approved_count)}/{formatIndianNumber(ev.volunteers_needed)} filled
                          </div>
                        </div>
                      </div>

                      {/* Card Bottom Details + Action */}
                      <div className="relative z-10 flex flex-col justify-between gap-5 border-t border-white/15 pt-5 md:flex-row md:items-end">
                        <div className="max-w-2xl">
                          <h3 className="text-2xl font-extrabold leading-tight text-white [overflow-wrap:anywhere] sm:text-3xl">
                            {ev.title}
                          </h3>
                          <p className="mt-2 line-clamp-2 text-sm text-slate-200/85">
                            {ev.description}
                          </p>
                        </div>

                        <Link
                          to={showcaseIsFallback ? "/nearby" : `/events/${ev.id}`}
                          className="btn-tactile inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-ember-500 px-6 text-xs font-bold text-white shadow-lg hover:bg-ember-600"
                        >
                          <span>{showcaseIsFallback ? "Explore Nearby Map" : "View Shifts & Apply"}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. PINNED "ZIPPER MODE" CORE CAPABILITIES (PINNED ON DESKTOP + INTERACTIVE TILTED CARDS) */}
        <section
          id="features"
          ref={zipperPinRef}
          className="relative flex min-h-[82vh] items-center overflow-hidden border-b border-border bg-background px-4 pb-16 pt-24 sm:px-8"
        >
          <div className="mx-auto flex max-w-7xl flex-col justify-center">
            <div className="text-center">
              <div className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-muted-foreground">
                02 · Core Capabilities
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Scroll smoothly through our field platform stack — or select any row to inspect.
              </p>
            </div>

            <div className="mt-10 flex flex-col items-center space-y-2 sm:space-y-3">
              {ZIPPER_CAPABILITIES.map((cap, idx) => {
                const isActive = idx === activeZipperIdx;
                return (
                  <button
                    key={cap.title}
                    type="button"
                    onMouseEnter={() => setActiveZipperIdx(idx)}
                    onFocus={() => setActiveZipperIdx(idx)}
                    onClick={() => setActiveZipperIdx(idx)}
                    className={`zipper-row block max-w-full cursor-pointer text-center text-[clamp(1.65rem,4.6vw,3.85rem)] font-extrabold leading-[1.08] tracking-tight transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-500 ${
                      isActive
                        ? "text-ember-500 dark:text-ember-400"
                        : "text-foreground/85 hover:text-teal-700 dark:hover:text-teal-300"
                    }`}
                  >
                    {cap.title}
                  </button>
                );
              })}
            </div>

            {/* Active Zipper Capability Detail Strip */}
            <div className="mx-auto mt-10 flex w-full max-w-2xl items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 shadow-sm">
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                  <activeZipper.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{activeZipper.title}</span>
                    <Badge
                      variant="secondary"
                      size="sm"
                      className="bg-ember-100 text-ember-700 dark:bg-ember-700/30 dark:text-ember-200"
                    >
                      {activeZipper.tag}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {activeZipper.summary}
                  </p>
                </div>
              </div>
              <span className="hidden shrink-0 font-mono text-xs font-bold tabular-nums text-muted-foreground sm:inline">
                0{activeZipperIdx + 1} / 0{ZIPPER_CAPABILITIES.length}
              </span>
            </div>
          </div>
        </section>

        {/* Interactive Tilted Pillar Cards Grid */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="pillar-cards-grid grid gap-6 sm:grid-cols-2">
            {pillars.map((p) => {
              const Icon = p.icon;
              const isOrange = p.accent === "orange";
              return (
                <div key={p.title} className="slide-tilt-card">
                  <TiltedCard
                    containerWidth="100%"
                    containerHeight="250px"
                    imageWidth="100%"
                    imageHeight="250px"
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
                    <div className="flex h-full w-full flex-col justify-between rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl sm:h-12 sm:w-12 ${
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
                        <h3 className="text-lg font-bold text-foreground sm:text-xl">{p.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                          {p.desc}
                        </p>
                      </div>
                    </div>
                  </TiltedCard>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. NEARBY OPPORTUNITIES SPOTLIGHT GRID */}
        <section id="nearby-grid" className="mx-auto max-w-7xl px-4 pb-20 pt-4 sm:px-6 sm:pb-24">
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
                    <h3 className="mt-4 line-clamp-2 text-lg font-bold text-foreground [overflow-wrap:anywhere]">
                      {ev.title}
                    </h3>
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
                    <Badge
                      variant="secondary"
                      className="bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
                    >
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

        {/* 6. STACKED EDITORIAL TESTIMONIAL CARDS (01 / 06 .. 06 / 06) */}
        <section id="voices" className="border-t border-border bg-muted/30 px-4 py-20 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-5xl">
            <div className="gs-reveal mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-foreground">
                  <span className="h-2.5 w-2.5 bg-ember-500" />
                  <span>04 · Voices From The Field</span>
                </div>
                <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Volunteers &amp; NGO Coordinators
                </h2>
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-muted-foreground">
                01 — 0{EDITORIAL_TESTIMONIALS.length}
              </span>
            </div>

            <div className="space-y-6">
              {EDITORIAL_TESTIMONIALS.map((item, idx) => (
                <article
                  key={item.name}
                  className="testimonial-editorial-card rounded-3xl border border-border bg-card p-7 shadow-md sm:p-10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                    <span>{item.chapter}</span>
                    <span className="font-mono tabular-nums">
                      {String(idx + 1).padStart(2, "0")} /{" "}
                      {String(EDITORIAL_TESTIMONIALS.length).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="mt-5 font-mono text-3xl font-black tracking-tighter text-ember-500">
                    //
                  </div>

                  <h3 className="mt-3 text-2xl font-extrabold leading-snug tracking-tight text-foreground sm:text-3xl">
                    {item.leadBefore}
                    <span className="text-ember-500 dark:text-ember-400">{item.highlight}</span>
                    {item.leadAfter}
                  </h3>

                  <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {item.quote}
                  </p>

                  <div className="mt-6 flex items-center gap-3 pt-2 text-xs">
                    <span className="h-px w-8 bg-ember-500" />
                    <span className="font-bold text-foreground">{item.name}</span>
                    <span className="text-muted-foreground">{item.role}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 7. PARTNER NGO COALITION — DUAL OPPOSING SCROLL-SCRUBBED TRACKS */}
        <section
          aria-label="Partner NGO coalition"
          className="partner-logo-wall overflow-hidden border-t border-border bg-background py-16 sm:py-20"
        >
          <div className="mx-auto mb-8 max-w-7xl px-4 sm:px-8">
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
              Partner NGO Coalition · Sample Network
            </div>
          </div>

          {reducedMotion ? (
            <Marquee pauseOnHover repeat={2} className="[&_div]:!animate-none justify-center px-4">
              {PARTNER_NGOS.map((ngo) => (
                <div
                  key={ngo.name}
                  className="flex h-28 w-64 flex-col justify-center rounded-2xl border border-border bg-card px-6 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-700 font-mono text-xs font-bold text-white">
                      {ngo.code}
                    </span>
                    <span className="font-bold text-foreground">{ngo.name}</span>
                  </div>
                  <span className="mt-1.5 text-xs text-ember-600 dark:text-ember-400">{ngo.sector}</span>
                </div>
              ))}
            </Marquee>
          ) : (
            <div className="space-y-4">
              <div className="partner-wall-track-a flex w-max gap-4 px-4">
                {[...PARTNER_NGOS, ...PARTNER_NGOS].map((ngo, idx) => (
                  <div
                    key={`a-${ngo.name}-${idx}`}
                    className="flex h-28 min-w-[230px] flex-col justify-center rounded-2xl border border-border bg-card px-6 shadow-sm sm:h-32 sm:min-w-[270px]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 font-mono text-xs font-bold text-white">
                        {ngo.code}
                      </span>
                      <span className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        {ngo.name}
                      </span>
                    </div>
                    <span className="mt-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ember-600 dark:text-ember-400">
                      {ngo.sector}
                    </span>
                  </div>
                ))}
              </div>

              <div className="partner-wall-track-b flex w-max gap-4 px-4">
                {[...PARTNER_NGOS.slice().reverse(), ...PARTNER_NGOS.slice().reverse()].map((ngo, idx) => (
                  <div
                    key={`b-${ngo.name}-${idx}`}
                    className="flex h-28 min-w-[230px] flex-col justify-center rounded-2xl border border-border bg-card px-6 shadow-sm sm:h-32 sm:min-w-[270px]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ember-500 font-mono text-xs font-bold text-white">
                        {ngo.code}
                      </span>
                      <span className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        {ngo.name}
                      </span>
                    </div>
                    <span className="mt-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      {ngo.sector}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 8. EDITORIAL 3-COLUMN ACTION BAND */}
        <section className="border-t border-border bg-background px-4 py-14 sm:px-8 sm:py-16">
          <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-3">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                <span className="h-2 w-2 bg-ember-500" />
                <span>Start Volunteering</span>
              </div>
              <Link
                to="/register"
                className="mt-3 inline-flex items-center gap-2 text-xl font-extrabold text-foreground transition-colors hover:text-ember-600 dark:hover:text-ember-400 sm:text-2xl"
              >
                <span>Join a drive</span>
                <ArrowUpRight className="h-5 w-5" />
              </Link>
            </div>

            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                <span className="h-2 w-2 bg-ember-500" />
                <span>Find Chapters</span>
              </div>
              <div className="mt-3 text-xl font-extrabold text-foreground sm:text-2xl">
                Pan-India · 8 Cities
              </div>
              <div className="mt-1 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Live volunteer dispatch active</span>
              </div>
            </div>

            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                <span className="h-2 w-2 bg-ember-500" />
                <span>Connect</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-5 text-lg font-extrabold text-foreground sm:text-xl">
                <a
                  href="mailto:hello@sevaconnect.org"
                  className="inline-flex items-center gap-1 hover:text-teal-700 dark:hover:text-teal-300"
                >
                  <span>Email</span>
                  <ArrowUpRight className="h-4 w-4" />
                </a>
                <a
                  href="tel:+911140892400"
                  className="inline-flex items-center gap-1 hover:text-ember-600 dark:hover:text-ember-400"
                >
                  <span>Helpline</span>
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 9. FOOTER + BACK TO TOP */}
      <footer className="border-t border-border bg-teal-950 px-4 py-12 text-slate-100 sm:px-8">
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
            <a
              href="mailto:hello@sevaconnect.org"
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline"
            >
              <Mail className="h-3.5 w-3.5 text-teal-300" /> hello@sevaconnect.org
            </a>
            <a
              href="tel:+911140892400"
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline"
            >
              <Phone className="h-3.5 w-3.5 text-ember-400" /> +91 (011) 4089-2400
            </a>
            <ShieldCheck className="h-4 w-4 text-teal-400" aria-hidden="true" />
            <button
              type="button"
              onClick={() => smoothScrollTo(0)}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-white/10"
            >
              <span>Back to Top</span>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>

      {/* 10. KEEP SCROLLING TO THE NEXT PAGE */}
      <KeepScrollingNextPage nextPath="/nearby" labelEn="nearby map" />
    </div>
  );
}

export function LandingPage() {
  return (
    <SmoothScrollProvider>
      <LandingPageContent />
    </SmoothScrollProvider>
  );
}
