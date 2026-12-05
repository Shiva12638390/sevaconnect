import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CalendarCheck, FileCheck2, MapPin, QrCode, ShieldCheck, Sparkles, Users } from "lucide-react";
import { apiFetch } from "../../api/client";
import { AnimatedCard, AnimatedCounter, ScrollReveal } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { EventItem } from "../../types";

export function LandingPage() {
  const { i18n } = useTranslation();
  const reduced = useReducedMotion();
  const [events, setEvents] = useState<EventItem[]>([]);
  const isHindi = i18n.language === "hi";

  useEffect(() => {
    apiFetch<{ items: EventItem[] }>("/events/public?status=open")
      .then((res) => setEvents(res.items.slice(0, 4)))
      .catch(() => {});
  }, []);

  const features = [
    {
      icon: MapPin,
      title: isHindi ? "आस-पास के सेवा कार्यक्रम" : "Nearby Events Map & Alerts",
      desc: isHindi
        ? "GPS या पिनकोड द्वारा 5–50 किमी दायरे में सेवा अवसर खोजें और तुरंत दिशा-निर्देश प्राप्त करें।"
        : "Discover opportunities within 5–50 km via GPS or city/pincode fallback with instant directions and radius push alerts."
    },
    {
      icon: QrCode,
      title: isHindi ? "ऑफ़लाइन-तैयार सुरक्षित QR आईडी" : "Offline-Ready Signed QR System",
      desc: isHindi
        ? "पिन-सुरक्षित QR लॉगिन, ऑफ़लाइन डिजिटल आईडी कार्ड और जियोफेंस स्व-चेक-इन।"
        : "PIN-protected QR login, offline-cached digital ID cards for low-signal sites, and geofenced event self check-in."
    },
    {
      icon: FileCheck2,
      title: isHindi ? "द्विभाषी प्रमाणपत्र व रिपोर्ट" : "Branded PDFs & Certificates",
      desc: isHindi
        ? "हर स्वयंसेवक के लिए सत्यापित घंटे, सेवा प्रमाणपत्र, शिफ्ट शेड्यूल और प्रभाव रिपोर्ट।"
        : "Download verified service records, bilingual participation certificates, attendance sheets, and donor impact PDFs."
    },
    {
      icon: CalendarCheck,
      title: isHindi ? "स्मार्ट शिफ्ट और कौशल मिलान" : "Conflict-Free Shift Scheduling",
      desc: isHindi
        ? "ओवरलैप रोकथाम और कौशल-आधारित स्वयंसेवक मिलान के साथ आसान समन्वय।"
        : "Automatic overlap conflict protection and skill + proximity volunteer matching for NGO coordinators."
    }
  ];

  const steps = [
    {
      num: "01",
      title: isHindi ? "ऑनबोर्डिंग पंजीकरण" : "Register & Verify Profile",
      desc: isHindi
        ? "अपने कौशल, उपलब्धता और पहचान पत्र के साथ आवेदन करें।"
        : "Share your skills, preferred alert radius, languages, and private ID document for Admin approval."
    },
    {
      num: "02",
      title: isHindi ? "नज़दीकी कार्यक्रम चुनें" : "Match & Book Shifts",
      desc: isHindi
        ? "मानचित्र पर अवसर देखें, आवेदन करें और बिना टकराव के शिफ्ट चुनें।"
        : "Browse the live Leaflet map, apply with one tap, and book conflict-free event shifts."
    },
    {
      num: "03",
      title: isHindi ? "QR स्कैन और प्रमाणपत्र" : "Scan QR & Track Impact",
      desc: isHindi
        ? "कार्यक्रम स्थल पर QR स्कैन से उपस्थिति दर्ज करें और प्रमाणपत्र डाउनलोड करें।"
        : "Check in via QR even offline, earn verified service hours, and download official certificates."
    }
  ];

  return (
    <div className="space-y-16 pb-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-700 px-6 py-14 text-white shadow-xl sm:px-12 sm:py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-emerald-300/20 blur-3xl"
        />

        <motion.div
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.4 }}
          className="relative max-w-3xl"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-teal-200" />
            {isHindi ? "सेवाकनेक्ट • एनजीओ स्वयंसेवक मंच" : "SevaConnect NGO Platform • सेवाकनेक्ट"}
          </span>

          <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl leading-tight">
            {isHindi
              ? "स्थानीय समुदाय की सेवा करें। पारदर्शी प्रभाव बनाएं।"
              : "Serve locally. Verify transparently. Amplify NGO impact."}
          </h1>

          <p className="mt-4 max-w-2xl text-sm text-teal-50 sm:text-base leading-relaxed">
            {isHindi
              ? "नज़दीकी स्वयंसेवा कार्यक्रम खोजें, ऑफ़लाइन QR आईडी से उपस्थिति दर्ज करें और सत्यापित प्रमाणपत्र प्राप्त करें।"
              : "A mobile-first volunteer hub built for NGOs: discover nearby drives on an interactive map, manage conflict-free shifts, check in with offline-ready signed QR codes, and export verified impact reports."}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/nearby"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-teal-800 shadow-sm transition hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-white"
            >
              <MapPin className="h-4 w-4" />
              {isHindi ? "आस-पास के कार्यक्रम देखें" : "Explore Nearby Events"}
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-950/40 px-5 py-3 text-sm font-bold text-white ring-1 ring-white/30 transition hover:bg-teal-950/60"
            >
              {isHindi ? "स्वयंसेवक बनें" : "Apply to Volunteer"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-teal-100 underline-offset-4 hover:underline"
            >
              {isHindi ? "साइन इन" : "Sign In"}
            </Link>
          </div>
        </motion.div>

        {/* Animated Counters Bar */}
        <div className="relative mt-12 grid grid-cols-2 gap-4 border-t border-white/20 pt-8 sm:grid-cols-4">
          {[
            { label: isHindi ? "सक्रिय स्वयंसेवक" : "Seeded Volunteers", val: 20, suffix: "+" },
            { label: isHindi ? "प्रमुख सेवा कार्यक्रम" : "Active Initiatives", val: Math.max(8, events.length), suffix: "" },
            { label: isHindi ? "सत्यापित सेवा घंटे" : "Verified Hours", val: 310, suffix: "+" },
            { label: isHindi ? "शहरों में नेटवर्क" : "Cities Covered", val: 8, suffix: "" }
          ].map((stat) => (
            <div key={stat.label}>
              <div className="text-2xl font-extrabold sm:text-3xl">
                <AnimatedCounter value={stat.val} suffix={stat.suffix} />
              </div>
              <div className="mt-0.5 text-xs text-teal-100">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Scroll-Animated Feature Cards */}
      <ScrollReveal className="space-y-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">
            {isHindi ? "एनजीओ और स्वयंसेवकों के लिए संपूर्ण समाधान" : "Built for Field Reliability & NGO Scale"}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {isHindi
              ? "कम नेटवर्क वाले क्षेत्रों में भी ऑफ़लाइन QR और द्विभाषी इंटरफ़ेस के साथ सुचारू संचालन।"
              : "Fast on mobile phones, offline-capable for field drives, and accessible in English and Hindi."}
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f, idx) => {
            const Icon = f.icon;
            return (
              <AnimatedCard
                key={f.title}
                delay={idx * 0.06}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold">{f.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{f.desc}</p>
              </AnimatedCard>
            );
          })}
        </div>
      </ScrollReveal>

      {/* Scroll-Animated 3-Step Workflow */}
      <ScrollReveal className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">{isHindi ? "कैसे जुड़ें" : "How SevaConnect Works"}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {isHindi ? "तीन सरल चरणों में सेवा यात्रा शुरू करें" : "Three simple steps from registration to verified service."}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
            <ShieldCheck className="h-4 w-4" /> Role-Verified &amp; Secure
          </span>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {steps.map((st, idx) => (
            <AnimatedCard
              key={st.num}
              delay={idx * 0.08}
              className="rounded-2xl bg-slate-50 p-5 dark:bg-slate-950"
            >
              <div className="text-xs font-extrabold tracking-widest text-teal-700 dark:text-teal-400">
                STEP {st.num}
              </div>
              <h3 className="mt-2 text-base font-bold">{st.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{st.desc}</p>
            </AnimatedCard>
          ))}
        </div>
      </ScrollReveal>

      {/* Live Featured Opportunities */}
      {events.length > 0 && (
        <ScrollReveal className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold sm:text-2xl">
              {isHindi ? "आगामी खुले अवसर" : "Open Opportunities Near You"}
            </h2>
            <Link to="/nearby" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
              {isHindi ? "मानचित्र खोलें →" : "Open Interactive Map →"}
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {events.map((ev, idx) => (
              <AnimatedCard
                key={ev.id}
                delay={idx * 0.05}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-base">{ev.title}</h3>
                    <StatusBadge value={ev.status} />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {ev.cause} • {ev.city} • {new Date(ev.start_at).toLocaleDateString()}
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                    <Users className="h-3.5 w-3.5" /> {ev.open_spots} spots open
                  </span>
                  <Link
                    to={`/events/${ev.id}`}
                    className="rounded-lg bg-teal-700 px-3 py-1.5 font-semibold text-white hover:bg-teal-800"
                  >
                    View Shifts
                  </Link>
                </div>
              </AnimatedCard>
            ))}
          </div>
        </ScrollReveal>
      )}
    </div>
  );
}
