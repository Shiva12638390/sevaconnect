import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Award, Medal, Search, Trophy } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, AnimatedCounter, MotionButton, PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";

interface MilestoneItem {
  key: string;
  title: string;
  title_hi: string;
  description: string;
  threshold_type: string;
  threshold: number;
  earned: boolean;
  current_value: number;
  progress_pct: number;
}

interface GamificationMe {
  total_verified_hours: number;
  events_completed: number;
  badges: Array<{ key: string; title: string; title_hi: string; description: string; awarded_at?: string }>;
  milestones: MilestoneItem[];
}

interface LeaderboardRow {
  rank: number;
  id: string;
  full_name: string;
  city: string;
  total_verified_hours: number;
  events_completed: number;
  badge_count: number;
}

export function BadgesLeaderboardPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();

  const [me, setMe] = useState<GamificationMe | null>(null);
  const [leaders, setLeaders] = useState<LeaderboardRow[]>([]);
  const [cityFilter, setCityFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLeaderboard = async (cityVal = cityFilter) => {
    try {
      const qs = cityVal.trim() ? `?city=${encodeURIComponent(cityVal.trim())}` : "";
      const res = await apiFetch<{ items: LeaderboardRow[] }>(`/gamification/leaderboard${qs}`);
      setLeaders(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load leaderboard.");
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [myData] = await Promise.all([apiFetch<GamificationMe>("/gamification/me"), loadLeaderboard("")]);
        setMe(myData);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load recognition data.");
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id]);

  return (
    <PageTransition>
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("pages.badgesTitle")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t("pages.badgesSubtitle")}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && !me ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      ) : me && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <AnimatedCard className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500">Verified Hours</div>
              <div className="mt-1 text-3xl font-extrabold text-teal-700 dark:text-teal-400">
                <AnimatedCounter value={me.total_verified_hours} decimals={1} suffix=" hrs" />
              </div>
            </AnimatedCard>
            <AnimatedCard delay={0.05} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500">Events Completed</div>
              <div className="mt-1 text-3xl font-extrabold text-teal-700 dark:text-teal-400">
                <AnimatedCounter value={me.events_completed} />
              </div>
            </AnimatedCard>
            <AnimatedCard delay={0.1} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500">Badges Unlocked</div>
              <div className="mt-1 text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                <AnimatedCounter value={me.badges.length} /> / {me.milestones.length}
              </div>
            </AnimatedCard>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              <h2 className="text-lg font-bold">Impact Milestones & Badges</h2>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {me.milestones.map((m, idx) => (
                <AnimatedCard
                  key={m.key}
                  delay={idx * 0.04}
                  className={`rounded-2xl border p-4 ${
                    m.earned
                      ? "border-teal-300 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/30"
                      : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold">{m.title}</div>
                    <Medal className={`h-5 w-5 shrink-0 ${m.earned ? "text-amber-500" : "text-slate-400"}`} />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{m.description}</p>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold">
                      <span>{m.earned ? "Unlocked ✓" : "Progress"}</span>
                      <span>
                        {m.current_value} / {m.threshold} ({m.progress_pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <motion.div
                        initial={reducedMotion ? false : { width: 0 }}
                        animate={{ width: `${Math.min(100, Math.max(0, m.progress_pct))}%` }}
                        transition={{ duration: reducedMotion ? 0 : 0.7, delay: reducedMotion ? 0 : idx * 0.05, ease: "easeOut" }}
                        className={`h-full rounded-full ${
                          m.earned ? "bg-teal-700 dark:bg-teal-400" : "bg-ember-500"
                        }`}
                      />
                    </div>
                  </div>
                </AnimatedCard>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            <h2 className="text-lg font-bold">Volunteer Impact Leaderboard</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadLeaderboard(cityFilter);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                placeholder="Exact city (e.g. Mumbai)"
                className="rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <MotionButton
              type="submit"
              className="rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Filter
            </MotionButton>
          </form>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">Rank</th>
                <th className="py-2 pr-3">Volunteer</th>
                <th className="py-2 pr-3">City</th>
                <th className="py-2 pr-3">Verified Hours</th>
                <th className="py-2 pr-3">Events</th>
                <th className="py-2">Badges</th>
              </tr>
            </thead>
            <tbody>
              {leaders.map((row) => {
                const isSelf = row.id === user?.id;
                return (
                  <tr
                    key={row.id}
                    className={`border-b border-slate-100 dark:border-slate-800/70 ${
                      isSelf ? "bg-teal-50/70 font-semibold dark:bg-teal-950/30" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                          row.rank === 1
                            ? "bg-amber-400 text-slate-950"
                            : row.rank === 2
                            ? "bg-slate-300 text-slate-900"
                            : row.rank === 3
                            ? "bg-amber-700 text-white"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      {row.full_name} {isSelf && <span className="text-teal-700 dark:text-teal-400">(You)</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500">{row.city || "—"}</td>
                    <td className="py-2.5 pr-3 font-semibold text-teal-700 dark:text-teal-400">
                      {row.total_verified_hours.toFixed(1)} hrs
                    </td>
                    <td className="py-2.5 pr-3">{row.events_completed}</td>
                    <td className="py-2.5">{row.badge_count}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
    </PageTransition>
  );
}
