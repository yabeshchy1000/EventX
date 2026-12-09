import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAppSelector } from "../app/hooks";
import { api, getErrorMessage } from "../lib/api";
import { formatDateTime } from "../lib/format";
import { useToast } from "../hooks/useToast";
import type { ReviewState, ReviewSummary } from "../types/review";

// rating comes from radio buttons, so it arrives as a string ("1" to "5")
const schema = z.object({
  rating: z
    .string({ error: "Choose a rating" })
    .regex(/^[1-5]$/, { error: "Choose a rating" }),
  comment: z
    .string()
    .trim()
    .max(1000, { error: "Comment must be 1000 characters or fewer" }),
});

type FormValues = z.infer<typeof schema>;

// Filled and empty stars, e.g. 3 -> ★★★☆☆
function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>
      {"★".repeat(full)}
      {"☆".repeat(5 - full)}
    </span>
  );
}

export default function ReviewSection({ eventId }: { eventId: number }) {
  const toast = useToast();
  const user = useAppSelector((state) => state.auth.user);
  const isCustomer = user?.role === "customer";
  const userId = user?.id;

  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [state, setState] = useState<ReviewState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { comment: "" },
  });

  const chosen = Number(watch("rating") ?? 0);

  const load = useCallback(async () => {
    try {
      const list = await api.get<{ data: ReviewSummary }>(`/reviews/event/${eventId}`);
      setSummary(list.data.data);
      setLoadError(null);

      // Only customers can write, so only they ask "may I review?"
      if (isCustomer) {
        const mine = await api.get<{ data: ReviewState }>(`/reviews/event/${eventId}/mine`);
        setState(mine.data.data);
      } else {
        setState(null);
      }
    } catch (e) {
      setLoadError(getErrorMessage(e));
    }
  }, [eventId, isCustomer, userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function onSubmit(values: FormValues) {
    try {
      await api.post("/reviews", {
        eventId,
        rating: Number(values.rating),
        comment: values.comment,
      });
      toast.success("Thank you for your review!");
      reset({ comment: "" });
      await load(); // show the new review and hide the form
    } catch (e) {
      toast.error(getErrorMessage(e));
      await load(); // the real state may have changed (e.g. already reviewed)
    }
  }

  return (
    <section className="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title">Reviews</h2>

      {loadError && (
        <p className="error" role="alert">
          {loadError}
        </p>
      )}

      {summary && (
        <p className="review-summary">
          {summary.count === 0 ? (
            "No reviews yet."
          ) : (
            <>
              <Stars value={summary.average} /> <strong>{summary.average}</strong> &middot;{" "}
              {summary.count} review{summary.count === 1 ? "" : "s"}
            </>
          )}
        </p>
      )}

      {state?.canReview && (
        <form className="review-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <fieldset className="rating-pick">
            <legend>Your rating</legend>
            <div className="rating-stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= chosen ? "on" : ""}>
                  <input type="radio" value={String(n)} {...register("rating")} />
                  <span aria-hidden="true">★</span>
                  <span className="sr-only">{n} star{n === 1 ? "" : "s"}</span>
                </label>
              ))}
            </div>
            {errors.rating && (
              <p className="error" role="alert">
                {errors.rating.message}
              </p>
            )}
          </fieldset>

          <div className="field">
            <label htmlFor="comment">Comment (optional)</label>
            <textarea
              id="comment"
              rows={4}
              aria-invalid={!!errors.comment}
              {...register("comment")}
            />
            {errors.comment && (
              <p className="error" role="alert">
                {errors.comment.message}
              </p>
            )}
          </div>

          <button className="btn" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Sending..." : "Submit review"}
          </button>
        </form>
      )}

      {state && !state.canReview && state.reason && (
        <p className="muted">{state.reason}</p>
      )}

      {summary && summary.reviews.length > 0 && (
        <ul className="review-list">
          {summary.reviews.map((r) => (
            <li key={r.id} className="review-item">
              <div className="review-top">
                <strong>{r.author}</strong>
                <Stars value={r.rating} />
              </div>
              {r.comment && <p>{r.comment}</p>}
              <span className="muted">{formatDateTime(r.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}