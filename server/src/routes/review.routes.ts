import { Router } from "express";
import { z } from "zod";
import { AppDataSource } from "../config/data-source.js";
import { Booking } from "../entities/Booking.js";
import { Event } from "../entities/Event.js";
import { Review } from "../entities/Review.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { dbErrorCode } from "../utils/dbError.js";
import { parseId } from "../utils/parseId.js";
import rateLimit from "express-rate-limit";

const router = Router();

// Reading reviews is public. Writing needs a signed-in customer.
const customerOnly = [authenticate, authorize("customer")];

// Stops one person from flooding an event with reviews
const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again later." },
});

const reviewRepo = () => AppDataSource.getRepository(Review);
const eventRepo = () => AppDataSource.getRepository(Event);

const createSchema = z.object({
  eventId: z.coerce
    .number({ error: "Invalid event" })
    .int({ error: "Invalid event" })
    .positive({ error: "Invalid event" }),
  rating: z.coerce
    .number({ error: "Choose a rating" })
    .int({ error: "Rating must be a whole number" })
    .min(1, { error: "Rating must be between 1 and 5" })
    .max(5, { error: "Rating must be between 1 and 5" }),
  comment: z
    .string()
    .trim()
    .max(1000, { error: "Comment must be 1000 characters or fewer" })
    .optional(),
});

// Can this customer review this event right now? Returns the reason if not.
async function reviewState(userId: number, event: Event) {
  if (event.eventDate.getTime() > Date.now()) {
    return { canReview: false, reason: "You can review this event after it has taken place." };
  }

  const attended = await AppDataSource.getRepository(Booking)
    .createQueryBuilder("b")
    .innerJoin("b.user", "u")
    .innerJoin("b.event", "e")
    .where("u.id = :userId AND e.id = :eventId AND b.status = :status", {
      userId,
      eventId: event.id,
      status: "confirmed",
    })
    .getCount();

  if (attended === 0) {
    return { canReview: false, reason: "Only customers who booked this event can review it." };
  }

  const existing = await reviewRepo()
    .createQueryBuilder("r")
    .innerJoin("r.user", "u")
    .innerJoin("r.event", "e")
    .where("u.id = :userId AND e.id = :eventId", { userId, eventId: event.id })
    .getCount();

  if (existing > 0) {
    return { canReview: false, reason: "You have already reviewed this event." };
  }

  return { canReview: true, reason: null };
}

// ---------- Public: reviews of one event + average ----------
router.get("/event/:eventId", async (req, res) => {
  const eventId = parseId(req.params.eventId);
  if (!eventId) {
    res.status(400).json({ message: "Invalid event id" });
    return;
  }

  const summary = await reviewRepo()
    .createQueryBuilder("r")
    .innerJoin("r.event", "e")
    .select("COUNT(*)", "count")
    .addSelect("COALESCE(AVG(r.rating), 0)", "average")
    .where("e.id = :eventId", { eventId })
    .getRawOne<{ count: string; average: string }>();

  const rows = await reviewRepo()
    .createQueryBuilder("r")
    .innerJoinAndSelect("r.user", "u")
    .innerJoin("r.event", "e")
    .where("e.id = :eventId", { eventId })
    .orderBy("r.createdAt", "DESC")
    .addOrderBy("r.id", "DESC")
    .take(50)
    .getMany();

  res.json({
    data: {
      count: Number(summary?.count ?? 0),
      average: Number(Number(summary?.average ?? 0).toFixed(1)),
      // Only the name is public: never the email or any other user field
      reviews: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        author: r.user.name,
      })),
    },
  });
});

// ---------- Customer: may I review this event? ----------
router.get("/event/:eventId/mine", ...customerOnly, async (req, res) => {
  const eventId = parseId(req.params.eventId);
  if (!eventId) {
    res.status(400).json({ message: "Invalid event id" });
    return;
  }

  const event = await eventRepo().findOneBy({ id: eventId });
  if (!event) {
    res.status(404).json({ message: "Event not found" });
    return;
  }

  res.json({ data: await reviewState(req.user!.id, event) });
});

// ---------- Customer: write a review ----------
router.post("/", ...customerOnly, reviewLimiter, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Invalid review",
    });
    return;
  }

  const { eventId, rating, comment } = parsed.data;
  const userId = req.user!.id;

  const event = await eventRepo().findOneBy({ id: eventId });
  if (!event) {
    res.status(404).json({ message: "Event not found" });
    return;
  }

  // The server decides: the browser's idea of "can review" is only for convenience
  const state = await reviewState(userId, event);
  if (!state.canReview) {
    res.status(403).json({ message: state.reason });
    return;
  }

  try {
    const saved = await reviewRepo().save(
      reviewRepo().create({
        user: { id: userId },
        event: { id: eventId },
        rating,
        comment: comment ? comment : null,
      })
    );
    res.status(201).json({ data: { id: saved.id } });
  } catch (error) {
    // Two requests at the same moment: the unique index lets only one through
    if (dbErrorCode(error) === "ER_DUP_ENTRY") {
      res.status(409).json({ message: "You have already reviewed this event." });
      return;
    }
    throw error;
  }
});

export default router;