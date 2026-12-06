import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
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
  Leaf,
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
import { Badge } from "../../components/ui/badge";
import { BentoGrid, BentoGridItem } from "../../components/ui/bento-grid";
import { Button } from "../../components/ui/button";
import { Marquee } from "../../components/ui/marquee";
import { LandingPreloader } from "../../components/landing/LandingPreloader";
import { OrganicArtwork } from "../../components/landing/OrganicArtwork";
import { SmoothScrollProvider } from "../../components/landing/SmoothScrollProvider";
import { usePrefersReducedMotion } from "../../components/landing/usePrefersReducedMotion";
import { useTheme } from "../../contexts/ThemeContext";
import { EventItem } from "../../types";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const VantaHeroBg = lazy(() => import("../../components/landing/VantaHeroBg"));

const TESTIMONIALS = [
  {
    quote:
      "Having my signed QR card cached offline meant check-in took three seconds at an outer-ward flood camp where mobile bars dropped to zero.",
    name: "Priya Sharma",
    role: "Education & Relief Volunteer · New Delhi"
  },
  {
    quote:
      "Scheduling shifts used to mean spreadsheet conflicts every Friday. Now volunteers see open capacities and lock shifts without double-booking.",
    name: "Arjun Nair",
    role: "District Field Coordinator · Kochi"
  },
  {
    quote:
      "End-of-quarter reporting went from two days of manual reconciliations to one clean export of verified service hours and attendance sheets.",
    name: "Meera Deshmukh",
    role: "Programs Lead · Pune"
  },
  {
    quote:
      "The 10 km radius alerts notified our nursing circle immediately during a weekend blood donation drive. Six verified alumni joined within an hour.",
    name: "Dr. Kabir Verma",
    role: "Community Medical Volunteer · Jaipur"
  },
  {
    quote:
      "My university required stamped proof of 40 civic fieldwork hours. Downloading my verified SevaConnect service certificate took thirty seconds.",
    name: "Ananya Roy",
    role: "Campus Chapter Fellow · Kolkata"
  },
  {
    quote:
      "Team chat scoped per event keeps urgent supply updates focused without mixing messages from five unrelated weekend campaigns.",
    name: "Rohan Kulkarni",
    role: "Logistics Volunteer Lead · Bengaluru"
  }
];

const PARTNER_NGOS = [
  { name: "GreenRoots Trust", sector: "Urban Forestry" },
  { name: "Annapurna Seva", sector: "Community Kitchens" },
  { name: "VidyaDeep Collective", sector: "Rural Literacy" },
  { name: "Prana Relief Net", sector: "Medical Outreach" },
  { name: "NadiClean Initiative", sector: "Watershed Care" },
  { name: "Aasha Care Circle", sector: "Senior Support" }
];

const BENEFITS = [
  {
    icon: MapPin,
    title: "Radius Map & Alerts",
    detail: "Discover open civic drives 5–50 km away via GPS or pincode with instant route links."
  },
  {
    icon: QrCode,
    title: "Offline Signed QR ID",
    detail: "Carry an encrypted volunteer badge cached in IndexedDB for low-connectivity field sites."
  },
  {
    icon: CalendarCheck,
    title: "Conflict-Free Shifts",
    detail: "Book time slots with automatic overlap guards and live open-capacity tracking."
  },
  {
    icon: ShieldCheck,
    title: "Geofenced Check-In",
    detail: "Verify attendance on-site within active shift windows and coordinator-approved zones."
  },
  {
    icon: FileCheck2,
    title: "Verified PDF Records",
    detail: "Download official service certificates, attendance rosters, and donor impact summaries."
  },
  {
    icon: MessageSquareText,
    title: "Scoped Team Chat",
    detail: "Coordinate logistics per event with verified team members and priority call-outs."
  }
];

const STEPS = [
  {
    num: "01",
    title: "Register & Verify Profile",
    detail: "Share your skills, alert radius, availability slots, and private ID document for Admin approval."
  },
  {
    num: "02",
    title: "Match & Book Shifts",
    detail: "Filter nearby opportunities by cause or distance, apply in one tap, and reserve conflict-free shifts."
  },
  {
    num: "03",
    title: "Scan QR & Track Impact",
    detail: "Check in on location even offline, build verified hours, unlock milestones, and export certificates."
  }
];

export function LandingPage() {
  const { theme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const testimonialRef = useRef<HTMLDivElement | null>(null);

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

  // Page scroll reveals + metric count-ups (GSAP only, skipped when reduced motion is enabled)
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
        y: 22,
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
        duration: 1.1,
        ease: "power2.out",
        scrollTrigger: {
          trigger: ".hero-stats-band",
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

      gsap.utils.toArray<HTMLElement>(".gs-reveal").forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.72,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 85%",
            once: true
          }
        });
      });
    },
    { scope: pageRef, dependencies: [reducedMotion, targetInitiatives] }
  );

  // Smooth GSAP reveal when switching testimonial slides
  useGSAP(
    () => {
      if (reducedMotion || !testimonialRef.current) return;
      gsap.fromTo(
        testimonialRef.current,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.42, ease: "power2.out", clearProps: "transform,opacity" }
      );
    },
    { dependencies: [testimonialIdx, reducedMotion] }
  );

  const featuredEvents = events.slice(0, 4);
  const safeShowcaseIdx = Math.min(activeShowcaseIdx, Math.max(0, featuredEvents.length - 1));
  const activeEvent = featuredEvents[safeShowcaseIdx];

  const nearbyPerPage = 3;
  const nearbyTotalPages = Math.max(1, Math.ceil(events.length / nearbyPerPage));
  const safeNearbyPage = Math.min(nearbyPage, nearbyTotalPages - 1);
  const visibleNearbyEvents = events.slice(
    safeNearbyPage * nearbyPerPage,
    safeNearbyPage * nearbyPerPage + nearbyPerPage
  );

  const activeTestimonial = TESTIMONIALS[testimonialIdx];

  const cycleTestimonial = (delta: number) => {
    setTestimonialIdx((prev) => (prev + delta + TESTIMONIALS.length) % TESTIMONIALS.length);
  };

  return (
    <SmoothScrollProvider>
      <div ref={pageRef} className="relative overflow-x-clip bg-background text-foreground">
        <LandingPreloader />

        {/* 1. HUMANISE HERO + LAZY VANTA BACKGROUND */}
        <section className="relative flex min-h-[88vh] flex-col justify-between overflow-hidden border-b border-border bg-gradient-to-b from-cream-50 via-cream-100 to-secondary/35 px-4 pb-12 pt-10 dark:from-ngo-950 dark:via-background dark:to-ngo-900/35 sm:px-8 sm:pt-14">
          {!reducedMotion && (
            <Suspense fallback={null}>
              <VantaHeroBg />
            </Suspense>
          )}

          {/* Soft readability wash */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/55 via-background/30 to-background/90"
          />

          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between gap-12">
            {/* Editorial top metadata bar */}
            <div className="hero-stagger flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
              <div className="flex items-center gap-2">
                <Leaf className="h-3.5 w-3.5 text-primary" />
                <span>Verified Civic Relief Network</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" size="sm">
                  Offline-Ready QR
                </Badge>
                <span className="hidden sm:inline font-mono">8 Cities · Field Tested</span>
              </div>
            </div>

            {/* Bold Humanise Wordmark & Primary CTAs */}
            <div className="my-auto max-w-5xl py-4">
              {reducedMotion ? (
                <h1 className="font-serif text-[clamp(3.2rem,10.5vw,8.5rem)] font-semibold leading-[0.94] tracking-tight text-foreground">
                  SevaConnect
                </h1>
              ) : (
                <SplitText
                  tag="h1"
                  text="SevaConnect"
                  splitType="chars"
                  effect="rise"
                  trigger="load"
                  delay={32}
                  duration={0.9}
                  textAlign="left"
                  className="font-serif text-[clamp(3.2rem,10.5vw,8.5rem)] font-semibold leading-[0.94] tracking-tight text-foreground"
                />
              )}

              <p className="hero-stagger mt-6 max-w-2xl text-lg font-normal leading-relaxed text-foreground/85 sm:text-2xl">
                Serve neighborhoods transparently — uniting nearby volunteer discovery, conflict-free shifts, and signed offline QR check-ins.
              </p>

              <div className="hero-stagger mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/register"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Apply to Volunteer
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/nearby"
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-border bg-card/85 px-6 text-sm font-semibold text-foreground backdrop-blur transition-colors hover:bg-muted"
                >
                  <MapPin className="h-4 w-4 text-primary" />
                  Explore Nearby Events
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-12 items-center px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Member Sign In
                </Link>
              </div>
            </div>

            {/* Scroll Cue + Live Metric Strip */}
            <div className="hero-stats-band hero-stagger flex flex-col gap-8 border-t border-border/70 pt-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-4">
                <div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
                    {statCounts.volunteers}+
                  </div>
                  <div className="mt-1 text-xs font-medium text-muted-foreground">Seeded Volunteers</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
                    {statCounts.initiatives}
                  </div>
                  <div className="mt-1 text-xs font-medium text-muted-foreground">Open Initiatives</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
                    {statCounts.hours}+
                  </div>
                  <div className="mt-1 text-xs font-medium text-muted-foreground">Verified Hours</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
                    {statCounts.cities}
                  </div>
                  <div className="mt-1 text-xs font-medium text-muted-foreground">Active Cities</div>
                </div>
              </div>

              <a
                href="#mission"
                className="inline-flex items-center gap-2 self-start text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-primary lg:self-end"
              >
                <span>Scroll to explore</span>
                <ArrowDown className={`h-3.5 w-3.5 ${reducedMotion ? "" : "animate-bounce"}`} />
              </a>
            </div>
          </div>
        </section>

        {/* 2. ANKRA ALTERNATING STORY SECTIONS (MISSION / HOW IT WORKS / IMPACT) */}
        <section id="mission" className="mx-auto max-w-7xl space-y-24 px-4 py-20 sm:px-6 sm:py-28">
          {/* Story 01 */}
          <div className="gs-reveal grid items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                01 · Our Mission
              </div>
              <h2 className="font-serif text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                Stewardship rooted in quiet, reliable field tools.
              </h2>
              <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                Grassroots relief shouldn’t stall behind fragmented chats or flaky cell towers. SevaConnect connects local chapters and neighborhood helpers through an offline-tolerant, warm digital desk.
              </p>
              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <div className="border-b border-border pb-3">
                  <div className="text-sm font-semibold text-foreground">Verified Onboarding</div>
                  <div className="mt-1 text-xs text-muted-foreground">Private ID review & role-based access control.</div>
                </div>
                <div className="border-b border-border pb-3">
                  <div className="text-sm font-semibold text-foreground">Zero Network Lockout</div>
                  <div className="mt-1 text-xs text-muted-foreground">IndexedDB QR caching for remote outreach tents.</div>
                </div>
              </div>
            </div>
            <div className="lg:col-span-6">
              <OrganicArtwork variant="mission" />
            </div>
          </div>

          {/* Story 02: How It Works */}
          <div id="how-it-works" className="gs-reveal grid items-center gap-12 lg:grid-cols-12">
            <div className="order-2 lg:order-1 lg:col-span-6">
              <OrganicArtwork variant="workflow" />
            </div>
            <div className="order-1 space-y-7 lg:order-2 lg:col-span-6">
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                02 · How It Works
              </div>
              <h2 className="font-serif text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                Three calm steps from signup to certified hours.
              </h2>
              <div className="divide-y divide-border border-y border-border">
                {STEPS.map((st) => (
                  <div key={st.num} className="flex items-start gap-5 py-5">
                    <span className="font-mono text-sm font-semibold text-primary pt-0.5">
                      {st.num}
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-foreground">{st.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{st.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Story 03: Impact + Aceternity Bento Highlights */}
          <div className="gs-reveal space-y-12">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                  03 · Measurable Impact
                </div>
                <h2 className="font-serif text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                  Built for coordinator calm and transparent audits.
                </h2>
                <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                  Coordinators see scoped event rosters and auto-suggested volunteers by proximity and skills, while donors and institutions receive signed impact exports.
                </p>
                <div className="pt-2">
                  <Link
                    to="/events"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    Browse all active initiatives <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-6">
                <OrganicArtwork variant="impact" />
              </div>
            </div>

            <BentoGrid className="md:auto-rows-[13.5rem]">
              <BentoGridItem
                className="md:col-span-2 bg-secondary/40 dark:bg-card"
                icon={<Compass className="h-5 w-5 text-primary" strokeWidth={1.5} />}
                title="Skill & Proximity Auto-Matching"
                description="Matches verified first-aid, teaching, driving, and relief volunteers dynamically within their preferred travel radius."
              />
              <BentoGridItem
                icon={<Sparkles className="h-5 w-5 text-primary" strokeWidth={1.5} />}
                title="Milestones & Badges"
                description="Automatic recognition tiers celebrate sustained community service hours across cities."
              />
            </BentoGrid>
          </div>
        </section>

        {/* 3. ANKRA BOTTOM-HAIRLINE LINE-ICON BENEFITS GRID */}
        <section className="border-y border-border bg-card/55 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="gs-reveal flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                  Field Capabilities
                </div>
                <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                  Thoughtful infrastructure for every shift.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Designed mobile-first so volunteers and site coordinators work from one shared source of truth.
              </p>
            </div>

            <div className="gs-reveal mt-12 grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map((b) => {
                const Icon = b.icon;
                return (
                  <div
                    key={b.title}
                    className="flex flex-col justify-between border-b border-sage-200/90 py-7 dark:border-border"
                  >
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background text-primary">
                        <Icon className="h-4 w-4" strokeWidth={1.5} />
                      </span>
                      <h3 className="text-base font-bold text-foreground">{b.title}</h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{b.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. HUMANISE NUMBERED FEATURED EVENTS SHOWCASE (01 / 04 STYLE) */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="gs-reveal flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
            <div>
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Featured Initiatives
              </div>
              <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                Active drives open for onboarding
              </h2>
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-muted-foreground">
              {featuredEvents.length > 0
                ? `${String(safeShowcaseIdx + 1).padStart(2, "0")} / ${String(featuredEvents.length).padStart(2, "0")}`
                : "01 / 04"}
            </div>
          </div>

          {featuredEvents.length > 0 ? (
            <div className="gs-reveal mt-10 grid gap-10 lg:grid-cols-12 lg:items-start">
              {/* Interactive numbered index list */}
              <div className="divide-y divide-border border-y border-border lg:col-span-7">
                {featuredEvents.map((ev, idx) => {
                  const isActive = idx === safeShowcaseIdx;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onMouseEnter={() => setActiveShowcaseIdx(idx)}
                      onFocus={() => setActiveShowcaseIdx(idx)}
                      onClick={() => setActiveShowcaseIdx(idx)}
                      className={`group flex w-full items-center justify-between gap-4 px-3 py-6 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isActive ? "bg-secondary/50 dark:bg-secondary/35" : "hover:bg-muted/60"
                      }`}
                    >
                      <div className="flex items-start gap-5">
                        <span
                          className={`font-mono text-sm font-semibold pt-1 ${
                            isActive ? "text-primary" : "text-muted-foreground"
                          }`}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <div className="font-serif text-xl font-semibold text-foreground sm:text-2xl">
                            {ev.title}
                          </div>
                          <div className="mt-1 text-xs font-medium text-muted-foreground">
                            {ev.cause} · {ev.city} · {new Date(ev.start_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          isActive
                            ? "translate-x-0 text-primary"
                            : "-translate-x-1 text-muted-foreground opacity-60 group-hover:translate-x-0"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* GSAP Reveal Preview Card */}
              {activeEvent && (
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary">{activeEvent.cause}</Badge>
                    <Badge variant="success">{activeEvent.open_spots} spots open</Badge>
                  </div>
                  <h3 className="mt-5 font-serif text-2xl font-semibold leading-snug text-foreground">
                    {activeEvent.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {activeEvent.description}
                  </p>
                  <div className="mt-6 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
                    <div className="flex justify-between">
                      <span>Location</span>
                      <span className="font-semibold text-foreground">{activeEvent.city}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Scheduled Date</span>
                      <span className="font-semibold text-foreground">
                        {new Date(activeEvent.start_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Roster Status</span>
                      <span className="font-semibold capitalize text-foreground">
                        {activeEvent.approved_count}/{activeEvent.volunteers_needed} confirmed
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 flex gap-3">
                    <Link
                      to={`/events/${activeEvent.id}`}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                    >
                      View Shifts & Apply <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-8 rounded-3xl border border-dashed border-border bg-card p-10 text-center">
              <HeartHandshake className="mx-auto h-8 w-8 text-primary" strokeWidth={1.5} />
              <h3 className="mt-3 font-serif text-xl font-semibold">Live NGO initiatives load here</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Open drives appear automatically when connected to the SevaConnect server. You can also explore map search directly.
              </p>
              <Link
                to="/nearby"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
              >
                Open Nearby Map
              </Link>
            </div>
          )}
        </section>

        {/* 5. ANKRA NEARBY CARD GRID WITH CATEGORY TAGS & PAGER */}
        <section className="border-t border-border bg-secondary/25 py-20 dark:bg-card/30 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="gs-reveal flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                  Nearby Opportunities
                </div>
                <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                  Ready for your local chapter
                </h2>
              </div>
              <div className="flex items-center gap-3">
                {events.length > 0 && nearbyTotalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  Open Live Map <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {events.length > 0 ? (
              <div className="gs-reveal mt-10 grid gap-5 md:grid-cols-3">
                {visibleNearbyEvents.map((ev) => (
                  <SpotlightCard
                    key={ev.id}
                    theme={theme}
                    spotlightColor={theme === "dark" ? "#4bbd86" : "#275942"}
                    intensity={theme === "dark" ? 0.16 : 0.12}
                    className="flex flex-col justify-between rounded-3xl border border-border !bg-card p-6 !shadow-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="secondary">{ev.cause}</Badge>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                          <Users className="h-3.5 w-3.5" /> {ev.open_spots} open
                        </span>
                      </div>
                      <h3 className="mt-4 font-serif text-xl font-semibold text-foreground">
                        {ev.title}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                        <span>
                          {ev.city} · {new Date(ev.start_at).toLocaleDateString()}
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
                        className="text-xs font-semibold text-primary hover:underline"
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
                  { tag: "GPS Radius Search", title: "Find drives within 5–50 km", desc: "Use live location or any pincode to discover vetted neighborhood shifts.", to: "/nearby" },
                  { tag: "Cause Filters", title: "Match your skills & schedule", desc: "Filter active drives across education, medical aid, logistics, and environment.", to: "/events" },
                  { tag: "Volunteer Onboarding", title: "Ready to join a field team?", desc: "Submit your skills once to unlock verified shift bookings and offline QR check-in.", to: "/register" }
                ].map((item) => (
                  <SpotlightCard
                    key={item.title}
                    theme={theme}
                    spotlightColor={theme === "dark" ? "#4bbd86" : "#275942"}
                    intensity={theme === "dark" ? 0.16 : 0.12}
                    className="flex flex-col justify-between rounded-3xl border border-border !bg-card p-6 !shadow-sm"
                  >
                    <div>
                      <Badge variant="secondary">{item.tag}</Badge>
                      <h3 className="mt-4 font-serif text-xl font-semibold text-foreground">{item.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                    </div>
                    <div className="mt-6 border-t border-border pt-4">
                      <Link to={item.to} className="text-xs font-semibold text-primary hover:underline">
                        Open {item.tag} →
                      </Link>
                    </div>
                  </SpotlightCard>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 6. TESTIMONIALS CAROUSEL WITH 01 / 06 COUNTER & ARROWS */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="gs-reveal rounded-3xl border border-border bg-card p-8 sm:p-14">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
              <div>
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                  Voices From The Field
                </div>
                <h2 className="mt-1 font-serif text-2xl font-semibold sm:text-3xl">
                  Volunteers & NGO Coordinators
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <span
                  aria-live="polite"
                  className="font-mono text-sm font-semibold tabular-nums text-foreground"
                >
                  {String(testimonialIdx + 1).padStart(2, "0")} /{" "}
                  {String(TESTIMONIALS.length).padStart(2, "0")}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => cycleTestimonial(-1)}
                  aria-label="Previous testimonial"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => cycleTestimonial(1)}
                  aria-label="Next testimonial"
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div ref={testimonialRef} className="py-10 sm:py-12">
              <blockquote className="max-w-4xl font-serif text-2xl font-normal leading-relaxed text-foreground sm:text-4xl sm:leading-snug">
                “{activeTestimonial.quote}”
              </blockquote>
              <div className="mt-8 flex items-center justify-between gap-4">
                <div>
                  <div className="text-base font-bold text-foreground">{activeTestimonial.name}</div>
                  <div className="text-xs font-medium text-muted-foreground">{activeTestimonial.role}</div>
                </div>
                <div className="flex gap-1.5" role="tablist" aria-label="Choose testimonial">
                  {TESTIMONIALS.map((item, idx) => (
                    <button
                      key={item.name}
                      type="button"
                      role="tab"
                      aria-selected={idx === testimonialIdx}
                      aria-label={`View quote ${idx + 1} from ${item.name}`}
                      onClick={() => setTestimonialIdx(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === testimonialIdx
                          ? "w-7 bg-primary"
                          : "w-2 bg-border hover:bg-muted-foreground"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. PARTNER NGO PLACEHOLDER MARQUEE (MAGIC UI) */}
        <section className="border-t border-border py-14 sm:py-16">
          <div className="mx-auto mb-6 max-w-7xl px-4 text-center sm:px-6">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
              Built for community coalitions · Sample Partner NGOs
            </span>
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
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-secondary font-serif text-xs font-bold text-secondary-foreground">
                  {ngo.name.charAt(0)}
                </span>
                <span className="font-semibold text-foreground">{ngo.name}</span>
                <span className="text-xs text-muted-foreground">· {ngo.sector}</span>
              </div>
            ))}
          </Marquee>
        </section>

        {/* 8. DECORATIVE FOREST-GREEN ANKRA FOOTER */}
        <footer className="relative overflow-hidden bg-ngo-900 px-4 pb-12 pt-16 text-cream-100 sm:px-8 sm:pt-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-ngo-700/35 blur-3xl"
          />
          <div className="relative mx-auto max-w-7xl">
            <div className="grid gap-12 border-b border-cream-100/15 pb-14 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-6">
                <div className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-sage-200">
                  <Leaf className="h-4 w-4 text-emerald-300" />
                  <span>SevaConnect Community Portal</span>
                </div>
                <h2 className="font-serif text-3xl font-semibold leading-tight text-cream-50 sm:text-5xl">
                  Rooted in service. Verified on the ground.
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-cream-200/80">
                  Empowering citizens and local NGO teams with calm shift scheduling, live map matching, and verified field attendance.
                </p>
                <div className="pt-2">
                  <Link
                    to="/register"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-cream-100 px-6 text-sm font-semibold text-ngo-900 transition-colors hover:bg-sage-100"
                  >
                    Apply to Volunteer <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="grid gap-8 sm:grid-cols-2 lg:col-span-6">
                <div>
                  <div className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-sage-200">
                    Explore Portal
                  </div>
                  <ul className="mt-4 space-y-3 text-sm text-cream-200/85">
                    <li>
                      <Link to="/nearby" className="hover:text-white hover:underline underline-offset-4">
                        Nearby Events Map
                      </Link>
                    </li>
                    <li>
                      <Link to="/events" className="hover:text-white hover:underline underline-offset-4">
                        All Open Initiatives
                      </Link>
                    </li>
                    <li>
                      <Link to="/register" className="hover:text-white hover:underline underline-offset-4">
                        Volunteer Application
                      </Link>
                    </li>
                    <li>
                      <Link to="/login" className="hover:text-white hover:underline underline-offset-4">
                        Member Sign In (Email / QR)
                      </Link>
                    </li>
                  </ul>
                </div>

                <div>
                  <div className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-sage-200">
                    Field Coordination Desk
                  </div>
                  <ul className="mt-4 space-y-3 text-sm text-cream-200/85">
                    <li className="flex items-center gap-2.5">
                      <Mail className="h-4 w-4 shrink-0 text-emerald-300" />
                      <span>hello@sevaconnect.org</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-emerald-300" />
                      <span>+91 (011) 4089-2400</span>
                    </li>
                    <li className="text-xs leading-relaxed text-cream-200/70">
                      Mon – Sat · 09:00 – 18:00 IST
                      <br />
                      Community Volunteer & NGO Network
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start justify-between gap-3 pt-8 text-xs text-cream-200/65 sm:flex-row sm:items-center">
              <div>© {new Date().getFullYear()} SevaConnect. Built for verifiable community impact.</div>
              <div>Open-source frontend stack attributed in CREDITS.md</div>
            </div>
          </div>
        </footer>
      </div>
    </SmoothScrollProvider>
  );
}
