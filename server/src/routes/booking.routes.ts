import { Router } from "express";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import { z } from "zod";
import { AppDataSource } from "../config/data-source.js";
import { Booking } from "../entities/Booking.js";
import { Event } from "../entities/Event.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { parseId } from "../utils/parseId.js";
import { stripe, settleBooking, releaseBooking, refundBooking } from "../services/payments.js";
import { env } from "../config/env.js";

// One customer can hold at most this many tickets for one event
export const MAX_PER_EVENT = 10;

// time for payment 
export const HOLD_MINUTES = 30;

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

// Payment page and cancel talk to Stripe, so repeated clicks are limited per IP
const actionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again in a few minutes." },
});

// The customer gets only these fields. Stripe ids stay on the server.
// We list the fields we WANT (instead of removing the ones we don't), so a column added to Booking later can never leak by accident.
function publicBooking(b: Booking) {
  return {
    id: b.id,
    reference: b.reference,
    quantity: b.quantity,
    unitPrice: b.unitPrice,
    totalAmount: b.totalAmount,
    status: b.status,
    expiresAt: b.expiresAt,
    paidAt: b.paidAt,
    refundedAt: b.refundedAt,
    cancelledAt: b.cancelledAt,
    createdAt: b.createdAt,
    event: b.event,
  };
}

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

  res.json({ data: rows.map(publicBooking) })
});

// ---------- One booking (used by the ticket page) ----------
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid booking id" });
    return;
  }

  // Someone else's booking looks exactly like a missing one
  const booking = await bookingRepo()
    .createQueryBuilder("b")
    .innerJoin("b.user", "u")
    .innerJoinAndSelect("b.event", "event")
    .leftJoinAndSelect("event.category", "category")
    .where("b.id = :id AND u.id = :userId", { id, userId: req.user!.id })
    .getOne();

  if (!booking) {
    res.status(404).json({ message: "Booking not found" });
    return;
  }

  res.json({ data: publicBooking(booking) });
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
        .where("u.id = :userId AND e.id = :eventId AND b.status IN (:...statuses)", {
          userId,
          eventId,
          statuses: ["pending", "confirmed"],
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
          status: unitPaisa === 0 ? "confirmed" : "pending",
          expiresAt:
            unitPaisa === 0 ? null : new Date(Date.now() + HOLD_MINUTES * 60 * 1000),
          cancelledAt: null,
          stripeSessionId: null,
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

// ---------- Create Stripe Checkout Session ----------
router.post("/:id/checkout", actionLimiter, async (req, res) => {
  const id = parseId(req.params.id);

  if (!id) {
    res.status(400).json({ message: "Invalid booking id" });
    return;
  }

  if (!env.stripe.secretKey) {
    res.status(503).json({ message: "Stripe is not configured" });
    return;
  }

  const booking = await bookingRepo()
    .createQueryBuilder("b")
    .innerJoinAndSelect("b.event", "event")
    .innerJoin("b.user", "u")
    .where("b.id = :id AND u.id = :userId", {
      id,
      userId: req.user!.id,
    })
    .getOne();

  if (!booking) {
    res.status(404).json({ message: "Booking not found" });
    return;
  }

  if (booking.status !== "pending") {
    res.status(409).json({ message: "Booking is not awaiting payment" });
    return;
  }

  if (booking.expiresAt && booking.expiresAt.getTime() <= Date.now()) {
    res.status(409).json({ message: "Payment time has ended. Please book again." });
    return;
  }

  // Reuse an existing open Checkout Session
  if (booking.stripeSessionId) {
    const existingSession = await stripe.checkout.sessions.retrieve(
      booking.stripeSessionId
    );

    if (existingSession.status === "open" && existingSession.url) {
      res.json({ url: existingSession.url });
      return;
    }
  }

  const session = await stripe.checkout.sessions.create({
    mode: "payment",

    // 2 more minutes than stripe
    expires_at: Math.floor(Date.now() / 1000) + (HOLD_MINUTES + 2) * 60,

    line_items: [
      {
        price_data: {
          currency: env.stripe.currency,
          product_data: {
            name: booking.event.title,
          },
          unit_amount: Math.round(Number(booking.unitPrice) * 100),
        },
        quantity: booking.quantity,
      },
    ],

    metadata: {
      bookingId: String(booking.id),
      bookingReference: booking.reference,
    },

    // Send the customer back to My bookings; the page then asks the server to sync
    success_url: `${env.clientUrl}/bookings?checkout=success&booking=${booking.id}`,
    cancel_url: `${env.clientUrl}/bookings?checkout=cancelled&booking=${booking.id}`,
  });

  await bookingRepo().update(booking.id, {
    stripeSessionId: session.id,
  });

  res.json({ url: session.url });
});

// ---------- Ask Stripe what happened (called after returning from the payment page) ----------
router.post("/:id/sync", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid booking id" });
    return;
  }

  // Someone else's booking looks exactly like a missing one
  const booking = await bookingRepo()
    .createQueryBuilder("b")
    .innerJoin("b.user", "u")
    .where("b.id = :id AND u.id = :userId", { id, userId: req.user!.id })
    .getOne();

  if (!booking) {
    res.status(404).json({ message: "Booking not found" });
    return;
  }

  await settleBooking(id);
  res.json({ data: { ok: true } });
});

// ---------- Cancel a booking ----------
router.post("/:id/cancel", actionLimiter, async (req, res) => {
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

    // Unpaid bookings: close the payment page and release the reserved tickets
  if (booking.status === "pending") {
    if (booking.stripeSessionId) {
      try {
        await stripe.checkout.sessions.expire(booking.stripeSessionId);
      } catch {
        // It may have already been paid or expired; settleBooking checks this below.
      }
      await settleBooking(id);
    } else {
      await releaseBooking(id);
    }

    const after = await bookingRepo().findOne({ where: { id } });
    if (after?.status === "confirmed") {
      res.status(409).json({
        message: "Your payment just went through, so this booking is confirmed.",
      });
      return;
    }

    res.json({ data: { id, status: "cancelled" } });
    return;
  }

    // Paid booking: refund FIRST. If the refund fails the booking stays confirmed and the customer can try again. The refund is idempotent, so a retry never pays twice.
  let refunded = false;

  if (booking.status === "confirmed") {
    if (booking.event.eventDate.getTime() <= Date.now()) {
      res.status(409).json({
        message: "This event has already started, so the booking can no longer be cancelled.",
      });
      return;
    }

    if (booking.paymentIntentId && !booking.refundedAt) {
      try {
        await refundBooking(booking, booking.paymentIntentId);
        refunded = true;
      } catch (refundError) {
        console.error("Refund failed:", refundError);
        res.status(502).json({
          message: "The refund could not be made. Nothing was cancelled. Please try again.",
        });
        return;
      }
    }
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

  res.json({ data: { id, status: "cancelled", refunded } });
});

export default router;