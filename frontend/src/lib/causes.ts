import {
  BookOpen,
  HeartHandshake,
  HeartPulse,
  Leaf,
  ShieldAlert,
  Users,
  Utensils,
  type LucideIcon
} from "lucide-react";

export interface CauseMeta {
  key: string;
  label: string;
  icon: LucideIcon;
  badgeClass: string;
  accentBarClass: string;
  iconClass: string;
}

const CAUSE_MAP: Record<string, CauseMeta> = {
  education: {
    key: "education",
    label: "Education",
    icon: BookOpen,
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-200",
    accentBarClass: "bg-sky-600 dark:bg-sky-400",
    iconClass: "text-sky-700 dark:text-sky-300"
  },
  healthcare: {
    key: "healthcare",
    label: "Healthcare",
    icon: HeartPulse,
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200",
    accentBarClass: "bg-rose-600 dark:bg-rose-400",
    iconClass: "text-rose-700 dark:text-rose-300"
  },
  environment: {
    key: "environment",
    label: "Environment",
    icon: Leaf,
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200",
    accentBarClass: "bg-emerald-600 dark:bg-emerald-400",
    iconClass: "text-emerald-700 dark:text-emerald-300"
  },
  "food security": {
    key: "food_security",
    label: "Food Security",
    icon: Utensils,
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200",
    accentBarClass: "bg-amber-600 dark:bg-amber-400",
    iconClass: "text-amber-700 dark:text-amber-300"
  },
  "women empowerment": {
    key: "women_empowerment",
    label: "Women Empowerment",
    icon: Users,
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-200",
    accentBarClass: "bg-violet-600 dark:bg-violet-400",
    iconClass: "text-violet-700 dark:text-violet-300"
  },
  "disaster relief": {
    key: "disaster_relief",
    label: "Disaster Relief",
    icon: ShieldAlert,
    badgeClass:
      "border-orange-200 bg-orange-50 text-orange-900 dark:border-orange-800/70 dark:bg-orange-950/60 dark:text-orange-200",
    accentBarClass: "bg-orange-600 dark:bg-orange-400",
    iconClass: "text-orange-700 dark:text-orange-300"
  }
};

export const CAUSE_OPTIONS = [
  "Education",
  "Healthcare",
  "Environment",
  "Food Security",
  "Women Empowerment",
  "Disaster Relief"
] as const;

export function getCauseMeta(cause: string | null | undefined): CauseMeta {
  const raw = (cause || "").trim();
  const normalized = raw.toLowerCase();

  if (CAUSE_MAP[normalized]) return CAUSE_MAP[normalized];
  if (normalized.includes("educat") || normalized.includes("literacy")) return CAUSE_MAP.education;
  if (normalized.includes("health") || normalized.includes("medic")) return CAUSE_MAP.healthcare;
  if (normalized.includes("environ") || normalized.includes("climate") || normalized.includes("lake") || normalized.includes("tree")) {
    return CAUSE_MAP.environment;
  }
  if (normalized.includes("food") || normalized.includes("hunger") || normalized.includes("meal")) {
    return CAUSE_MAP["food security"];
  }
  if (normalized.includes("women") || normalized.includes("empower")) {
    return CAUSE_MAP["women empowerment"];
  }
  if (normalized.includes("disaster") || normalized.includes("relief") || normalized.includes("flood")) {
    return CAUSE_MAP["disaster relief"];
  }

  return {
    key: "community",
    label: raw || "Community",
    icon: HeartHandshake,
    badgeClass:
      "border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200",
    accentBarClass: "bg-teal-600 dark:bg-teal-400",
    iconClass: "text-teal-700 dark:text-teal-300"
  };
}
