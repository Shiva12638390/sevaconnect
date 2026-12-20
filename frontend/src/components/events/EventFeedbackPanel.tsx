import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Lock, Star } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { formatCountLabel, formatIndianDateTime } from "../../lib/formatters";
import {
  feedbackSchema,
  sanitizeText,
  VALIDATION_LIMITS,
  zodToValidationResult
} from "../../lib/schemas";
import { MotionButton } from "../motion/MotionPrimitives";
import { useToast } from "../ui/ToastProvider";

interface FeedbackSummary {
  event_id: string;
  rating_count: number;
  average_rating: number;
  avg_organization: number;
  avg_safety: number;
  distribution: Record<string, number>;
  comments: Array<{
    id: string;
    author: string;
    rating: number;
    comment: string;
    anonymous: boolean;
    created_at: string;
  }>;
  comments_restricted: boolean;
}

export function EventFeedbackPanel({
  eventId,
  canVolunteerRate
}: {
  eventId: string;
  canVolunteerRate: boolean;
}) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [rating, setRating] = useState(5);
  const [orgRating, setOrgRating] = useState(5);
  const [safetyRating, setSafetyRating] = useState(5);
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const feedbackCheck = zodToValidationResult(feedbackSchema, {
    rating,
    organizationRating: orgRating,
    safetyRating,
    comment,
    anonymous
  });

  const loadSummary = async () => {
    if (!user) return;
    try {
      const data = await apiFetch<FeedbackSummary>(`/events/${eventId}/feedback`);
      setSummary(data);
    } catch {
      // Ignore if unauthenticated
    }
  };

  useEffect(() => {
    loadSummary();
  }, [eventId, user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setStatusMsg("");
    if (!feedbackCheck.valid) {
      setError(feedbackCheck.firstError);
      toast({ message: feedbackCheck.firstError, tone: "error" });
      return;
    }
    setSubmitting(true);
    try {
      const cleanedComment = sanitizeText(comment);
      const res = await apiFetch<{ message: string }>(`/events/${eventId}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          rating,
          organization_rating: orgRating,
          safety_rating: safetyRating,
          comment: cleanedComment,
          anonymous
        })
      });
      setStatusMsg(res.message);
      toast({ message: res.message, tone: "success" });
      setComment("");
      await loadSummary();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not submit feedback.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <div className="glass-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 text-amber-500" />
          <h2 className="text-lg font-bold">{t("pages.feedbackTitle")}</h2>
        </div>
        {summary && summary.rating_count > 0 && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
              {summary.average_rating.toFixed(1)} / 5 ({formatCountLabel(summary.rating_count, "review")})
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Org: {summary.avg_organization.toFixed(1)} · Safety: {summary.avg_safety.toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {summary && summary.rating_count === 0 && (
        <p className="mt-2 text-xs text-slate-500">No volunteer ratings submitted yet for this event.</p>
      )}

      {/* Raw comments visible strictly to Admin / Assigned Coordinator */}
      {summary && (
        <div className="mt-4">
          {summary.comments_restricted ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Written comments are restricted to NGO Administrators and assigned Event Coordinators.</span>
            </div>
          ) : summary.comments.length > 0 ? (
            <div className="space-y-2">
              {summary.comments.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/80">
                  <div className="flex min-w-0 items-center justify-between gap-2 font-semibold">
                    <span title={c.author} className="min-w-0 truncate">{c.author}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      {c.created_at && (
                        <span className="font-normal text-[11px] text-slate-500 dark:text-slate-400">
                          {formatIndianDateTime(c.created_at)}
                        </span>
                      )}
                      <span className="text-amber-600 dark:text-amber-400">{"★".repeat(c.rating)}</span>
                    </div>
                  </div>
                  <p className="mt-1 text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300">{c.comment}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {user.role === "volunteer" && canVolunteerRate && (
        <form onSubmit={handleSubmit} className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">Submit Your Experience</div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Overall (1-5)", val: rating, set: setRating },
              { label: "Organization (1-5)", val: orgRating, set: setOrgRating },
              { label: "Safety (1-5)", val: safetyRating, set: setSafetyRating }
            ].map((item) => (
              <label key={item.label} className="block text-xs">
                <span className="mb-1 block text-slate-500">{item.label}</span>
                <select
                  value={item.val}
                  onChange={(e) => item.set(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} ★
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="space-y-1">
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, VALIDATION_LIMITS.feedbackCommentMax))}
              rows={2}
              maxLength={VALIDATION_LIMITS.feedbackCommentMax}
              placeholder="Share constructive notes (visible only to staff/admin)..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              <span className="text-rose-600 dark:text-rose-400">{feedbackCheck.errors.comment || ""}</span>
              <span>{comment.length} / {VALIDATION_LIMITS.feedbackCommentMax}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              Hide my name from staff feedback list
            </label>
            <MotionButton
              type="submit"
              disabled={submitting || !feedbackCheck.valid}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Feedback"}
            </MotionButton>
          </div>
          {statusMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{statusMsg}</p>}
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </form>
      )}
    </div>
  );
}
