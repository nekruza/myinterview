"use client";

import { useState } from "react";
import { CheckCircle, Star } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useSessionUser } from "@/lib/session-user";

export type FeedbackCategory = "bug" | "suggestion" | "other";

export interface SubmittedFeedback {
  rating: number | null;
  category: FeedbackCategory;
  hasMessage: boolean;
}

/**
 * The "Share your feedback" dialog.
 *
 * It owns its form state, so typing re-renders only the dialog, not the page
 * or sidebar that opened it. Render it only while open
 * (`{open && <FeedbackDialog … />}`): unmounting on close resets the form.
 */
export function FeedbackDialog({
  onClose,
  sessionId = null,
  ratingLabel = "How's the app?",
  onSubmitted,
}: {
  onClose: () => void;
  /** The interview session the feedback is about, if any. */
  sessionId?: string | null;
  ratingLabel?: string;
  onSubmitted?: (feedback: SubmittedFeedback) => void;
}) {
  const sessionUser = useSessionUser();
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState<FeedbackCategory>("suggestion");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const canSubmit = message.trim().length > 0 || rating > 0;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const { error } = await createClient()
        .from("user_feedback")
        .insert({
          user_id: sessionUser?.id ?? null,
          session_id: sessionId,
          rating: rating || null,
          message: message.trim() || null,
          category,
        });
      if (error) throw error;
      onSubmitted?.({
        rating: rating || null,
        category,
        hasMessage: message.trim().length > 0,
      });
      setSubmitted(true);
    } catch {
      toast.error("Could not submit feedback. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share your feedback"
        className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl"
        style={{ border: "1px solid rgba(0,0,0,0.06)" }}
      >
        {submitted ? (
          <div className="text-center py-6 space-y-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto"
              style={{ background: "#f0fdf4", border: "1px solid #bbf7d0" }}
            >
              <CheckCircle className="w-6 h-6" style={{ color: "#2dec29" }} />
            </div>
            <p className="font-bold text-secondary text-lg">Thanks for your feedback!</p>
            <p className="text-sm text-neutral-500">We read every submission and use it to improve.</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-5 py-2 rounded-xl text-sm font-semibold border border-neutral-200 text-secondary hover:bg-neutral-50 transition"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-secondary">Share your feedback</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="text-neutral-300 hover:text-neutral-500 transition text-xl leading-none w-7 h-7 flex items-center justify-center rounded-lg hover:bg-neutral-100"
              >
                &times;
              </button>
            </div>

            {/* Rating */}
            <div className="mb-4">
              <p className="text-xs font-semibold text-neutral-400 uppercase tracking-widest mb-2">
                {ratingLabel}
              </p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} star${star === 1 ? "" : "s"}`}
                    aria-pressed={star <= rating}
                    onClick={() => setRating(star)}
                    className="transition-transform hover:scale-110 active:scale-95"
                  >
                    <Star
                      className="w-7 h-7 transition-colors"
                      style={{
                        color: star <= rating ? "#f59e0b" : "#e5e7eb",
                        fill: star <= rating ? "#f59e0b" : "none",
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div className="mb-4">
              <p className="text-xs font-semibold text-neutral-400 uppercase tracking-widest mb-2">
                Type
              </p>
              <div className="flex gap-2">
                {(["suggestion", "bug", "other"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={category === c}
                    onClick={() => setCategory(c)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium transition capitalize"
                    style={{
                      border: category === c ? "1.5px solid #2dec29" : "1.5px solid transparent",
                      background: category === c
                        ? "linear-gradient(135deg, #f0fdf4, #dcfce7)"
                        : "#f9fafb",
                      color: category === c ? "#112715" : "#6b7280",
                      boxShadow: category === c ? "0 0 0 3px rgba(45,236,41,0.08)" : "none",
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Message */}
            <div className="mb-5">
              <label
                htmlFor="feedback-message"
                className="block text-xs font-semibold text-neutral-400 uppercase tracking-widest mb-2"
              >
                Message
              </label>
              <textarea
                id="feedback-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what you think, what's broken, or what you'd love to see..."
                rows={4}
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm text-secondary placeholder:text-neutral-300 focus:outline-none focus:border-[#2dec29] focus:ring-1 focus:ring-[#2dec29] transition resize-none"
              />
            </div>

            <button
              type="button"
              onClick={submit}
              disabled={submitting || !canSubmit}
              className="w-full py-2.5 rounded-xl font-bold text-sm transition-all hover:brightness-110 disabled:opacity-40"
              style={{ background: "#2dec29", color: "#071a09" }}
            >
              {submitting ? "Submitting…" : "Submit Feedback"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
