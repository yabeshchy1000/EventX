import { Router } from "express";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import { z } from "zod";
import { AppDataSource } from "../config/data-source.js";
import { Booking } from "../entities/Booking.js";
import { Event } from "../entities/Event.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { parseId } from "../utils/parseId.js";

// One customer can hold at most this many tickets for one event
export const MAX_PER_EVENT = 10;

const router = Router();

// Only signed-in customers book tickets
router.use(authenticate, authorize("customer"));

const bookingRepo = () => AppDataSource.getRepository(Booking);

const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many booking attempts. Try again later." },
});

const createSchema = z.object({
  eventId: z.coerce
    .number({ error: "Invalid event" })
    .int({ error: "Invalid event" })
    .positive({ error: "Invalid event" }),
  quantity: z.coerce
    .number({ error: "Quantity must be a number" })
    .int({ error: "Quantity must be a whole number" })
    .min(1, { error: "Choose at least 1 ticket" })
    .max(MAX_PER_EVENT, {
      error: `You can book at most ${MAX_PER_EVENT} tickets at a time`,
    }),
});

// Thrown inside a transaction: it rolls everything back and becomes a JSON reply
class BookingError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function newReference() {
  return `EX-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}

// ---------- My bookings ----------
router.get("/", async (req, res) => {
  const rows = await bookingRepo()
    .createQueryBuilder("b")
    .innerJoin("b.user", "u")
    .innerJoinAndSelect("b.event", "event")
    .leftJoinAndSelect("event.category", "category")
    .where("u.id = :userId", { userId: req.user!.id })
    .orderBy("b.createdAt", "DESC")
    .addOrderBy("b.id", "DESC")
    .getMany();

  res.json({ data: rows });
});

// ---------- Book tickets ----------
router.post("/", bookingLimiter, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Invalid booking",
    });
    return;
  }

  const { eventId, quantity } = parsed.data;
  const userId = req.user!.id;

  try {
    const booking = await AppDataSource.transaction(async (manager) => {
      // Lock this event's row. Anyone else booking the same event waits here
      // until we commit, so two people can never take the same last ticket.
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: "pessimistic_write" },
      });

      if (!event) throw new BookingError(404, "Event not found");

      if (event.eventDate.getTime() <= Date.now()) {
        throw new BookingError(409, "Booking is closed. This event has already started.");
      }
      if (event.availableTickets === 0) {
        throw new BookingError(409, "Sorry, this event is sold out.");
      }
      if (quantity > event.availableTickets) {
        throw new BookingError(
          409,
          `Only ${event.availableTickets} ticket${event.availableTickets === 1 ? "" : "s"} left.`
        );
      }

      // Tickets this customer already holds for this event (cancelled ones do not count)
      const held = await manager
        .createQueryBuilder(Booking, "b")
        .innerJoin("b.user", "u")
        .innerJoin("b.event", "e")
        .select("COALESCE(SUM(b.quantity), 0)", "held")
        .where("u.id = :userId AND e.id = :eventId AND b.status = :status", {
          userId,
          eventId,
          status: "confirmed",
        })
        .getRawOne<{ held: string }>();

      const alreadyHeld = Number(held?.held ?? 0);
      if (alreadyHeld + quantity > MAX_PER_EVENT) {
        const canStillBook = Math.max(0, MAX_PER_EVENT - alreadyHeld);
        throw new BookingError(
          409,
          alreadyHeld === 0
            ? `You can book at most ${MAX_PER_EVENT} tickets for one event.`
            : canStillBook === 0
              ? `You already hold the maximum of ${MAX_PER_EVENT} tickets for this event.`
              : `You already hold ${alreadyHeld} ticket${alreadyHeld === 1 ? "" : "s"} for this event. You can book ${canStillBook} more.`
        );
      }

      await manager.update(
        Event,
        { id: eventId },
        { availableTickets: event.availableTickets - quantity }
      );

      // Money in whole paisa so decimals never drift
      const unitPaisa = Math.round(Number(event.price) * 100);

      return manager.save(
        manager.create(Booking, {
          reference: newReference(),
          user: { id: userId },
          event: { id: eventId },
          quantity,
          unitPrice: event.price,
          totalAmount: ((unitPaisa * quantity) / 100).toFixed(2),
          status: "confirmed",
          cancelledAt: null,
        })
      );
    });

    res.status(201).json({
      data: {
        id: booking.id,
        reference: booking.reference,
        quantity: booking.quantity,
        unitPrice: booking.unitPrice,
        totalAmount: booking.totalAmount,
        status: booking.status,
      },
    });
  } catch (error) {
    if (error instanceof BookingError) {
      res.status(error.status).json({ message: error.message });
      return;
    }
    throw error;
  }
});

// ---------- Cancel a booking ----------
router.post("/:id/cancel", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid booking id" });
    return;
  }

  const userId = req.user!.id;

  // Someone else's booking looks exactly like a missing one
  const booking = await bookingRepo()
    .createQueryBuilder("b")
    .innerJoin("b.user", "u")
    .innerJoinAndSelect("b.event", "event")
    .where("b.id = :id AND u.id = :userId", { id, userId })
    .getOne();

  if (!booking) {
    res.status(404).json({ message: "Booking not found" });
    return;
  }

  try {
    await AppDataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: booking.event.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!event) throw new BookingError(404, "Event not found");

      if (event.eventDate.getTime() <= Date.now()) {
        throw new BookingError(409, "This event has already started, so the booking can no longer be cancelled.");
      }

      // Only a still-confirmed booking is cancelled (a double click changes nothing)
      const result = await manager
        .createQueryBuilder()
        .update(Booking)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where("id = :id AND status = :status", { id, status: "confirmed" })
        .execute();

      if (!result.affected) {
        throw new BookingError(409, "This booking is already cancelled.");
      }

      await manager.increment(Event, { id: event.id }, "availableTickets", booking.quantity);
    });
  } catch (error) {
    if (error instanceof BookingError) {
      res.status(error.status).json({ message: error.message });
      return;
    }
    throw error;
  }

  res.json({ data: { id, status: "cancelled" } });
});

export default router;