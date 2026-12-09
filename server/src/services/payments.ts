import Stripe from "stripe";
import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { Booking } from "../entities/Booking.js";
import { Event } from "../entities/Event.js";
import { LessThan } from "typeorm";

export const stripe = new Stripe(env.stripe.secretKey);

const bookingRepo = () => AppDataSource.getRepository(Booking);

// Money back to the customer. The idempotency key means a repeated call never refunds twice.
export async function refundBooking(booking: Booking, paymentIntentId: string) {
  const refund = await stripe.refunds.create(
    { payment_intent: paymentIntentId },
    { idempotencyKey: `refund-booking-${booking.id}` }
  );

  await bookingRepo().update(
    { id: booking.id },
    { refundedAt: new Date(), refundId: refund.id, paymentIntentId }
  );
}

// pending -> confirmed (only the first caller wins) and remember the payment id
async function confirmBooking(id: number, session: Stripe.Checkout.Session) {
  const pi = session.payment_intent;
  const paymentIntentId = typeof pi === "string" ? pi : (pi?.id ?? null);

  const result = await bookingRepo()
    .createQueryBuilder()
    .update(Booking)
    .set({ status: "confirmed", paidAt: new Date(), paymentIntentId })
    .where("id = :id AND status = :status", { id, status: "pending" })
    .execute();

  if (result.affected) return;

  // Not pending any more. If we already gave the tickets back (time ran out) but the money still arrived, the customer must not lose it: refund automatically.
  const booking = await bookingRepo().findOne({ where: { id } });
  if (
    booking &&
    booking.status === "cancelled" &&
    !booking.refundedAt &&
    paymentIntentId
  ) {
    await refundBooking(booking, paymentIntentId);
  }
}

// pending -> cancelled, and return to ticket event
export async function releaseBooking(id: number) {
  await AppDataSource.transaction(async (manager) => {
    const booking = await manager.findOne(Booking, {
      where: { id },
      relations: { event: true },
    });
    if (!booking) return;

    const result = await manager
      .createQueryBuilder()
      .update(Booking)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where("id = :id AND status = :status", { id, status: "pending" })
      .execute();

    // if affected, return ticket
    if (result.affected) {
      await manager.increment(
        Event,
        { id: booking.event.id },
        "availableTickets",
        booking.quantity
      );
    }
  });
}

// manage booking by asking Stripe
export async function settleBooking(id: number) {
  const booking = await bookingRepo().findOne({ where: { id } });
  if (!booking || booking.status !== "pending") return;

  const timeIsUp =
    !!booking.expiresAt && booking.expiresAt.getTime() <= Date.now();

  // The payment page was never created
  if (!booking.stripeSessionId) {
    if (timeIsUp) await releaseBooking(id);
    return;
  }

  let session = await stripe.checkout.sessions.retrieve(booking.stripeSessionId);

  // Paid: confirm it. This check must come BEFORE the expired check.
  if (session.payment_status === "paid") {
    await confirmBooking(id, session);
    return;
  }

  if (session.status === "expired") {
    await releaseBooking(id);
    return;
  }

  if (timeIsUp) {
    // Our time is up: close the payment page so that nobody can make a late payment.
    try {
      await stripe.checkout.sessions.expire(session.id);
    } catch {
      // Someone may have already paid at this point; we'll check again below.
    }
    session = await stripe.checkout.sessions.retrieve(session.id);

    // Check "paid" again, because the customer may have paid at the last second
    if (session.payment_status === "paid") await confirmBooking(id, session);
    else if (session.status === "expired") await releaseBooking(id);
  }
}

// Handle expired pending bookings
export async function sweepExpiredBookings() {
  const rows = await bookingRepo().find({
    where: { status: "pending", expiresAt: LessThan(new Date()) },
    take: 50,
  });

  for (const row of rows) {
    try {
      await settleBooking(row.id);
    } catch (error) {
      // One booking should not accidentally block the remaining bookings
      console.error(`Could not settle booking ${row.id}:`, error);
    }
  }
}

// run every minute
export function startBookingSweeper() {
  let running = false;

  const timer = setInterval(async () => {
    if (running) return; // If the previous one is still running, don't start the second one
    running = true;
    try {
      await sweepExpiredBookings();
    } catch (error) {
      console.error("Booking sweeper failed:", error);
    } finally {
      running = false;
    }
  }, 60_000);

  timer.unref(); // Stopping the server does not stop this timer
}