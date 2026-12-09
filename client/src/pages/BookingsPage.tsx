import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { cancelBooking, fetchBookings, getPaymentUrl, syncBooking } from "../features/bookings/bookingsSlice";
import { formatDateTime, formatPrice } from "../lib/format";
import { useConfirm } from "../lib/confirm";
import { useToast } from "../hooks/useToast";
import type { Booking } from "../types/booking";
import { getErrorMessage } from "../lib/api";

function statusOf(booking: Booking) {
  if (booking.status === "cancelled") {
    return { label: "Cancelled", className: "tag tag-danger" };
  }

  if (booking.status === "pending") {
  const timeIsUp =
    !!booking.expiresAt && new Date(booking.expiresAt).getTime() <= Date.now();
  return timeIsUp
    ? { label: "Payment expired", className: "tag tag-danger" }
    : { label: "Awaiting payment", className: "tag tag-warn" };
  }

  if (new Date(booking.event.eventDate).getTime() <= Date.now()) {
    return { label: "Completed", className: "tag tag-muted" };
  }
  return { label: "Confirmed", className: "tag tag-ok" };
}

export default function BookingsPage() {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const confirm = useConfirm();
  const { items, status, error } = useAppSelector((state) => state.bookings);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [params, setParams] = useSearchParams();

  // Remembers which Stripe return was already handled (StrictMode runs effects twice in dev)
  const handledReturn = useRef<string | null>(null);

  useEffect(() => {
    const returned = params.get("checkout");
    const bookingId = Number(params.get("booking"));
    const fromStripe = !!returned && Number.isInteger(bookingId) && bookingId > 0;

    async function load() {
      if (fromStripe) {
        const key = `${returned}-${bookingId}`;

        // Already handled: just reload the list, do not toast or sync again
        if (handledReturn.current !== key) {
          handledReturn.current = key;

          try {
            await syncBooking(bookingId);
          } catch {
            /* the list below still shows the real status */
          }

          if (returned === "success") {
            toast.success("Payment received. Thank you!");
          } else {
            toast.info("Payment cancelled. Your tickets are held for 30 minutes. Press Pay now to try again.");
          }

          // Remove the query so a page refresh does not repeat this
          setParams({}, { replace: true });
        }
      }

      dispatch(fetchBookings());
    }

    load();
  }, [dispatch, params, setParams, toast]);

  async function pay(booking: Booking) {
    setBusyId(booking.id);
    try {
      window.location.assign(await getPaymentUrl(booking.id));
    } catch (e) {
      toast.error(getErrorMessage(e));
      dispatch(fetchBookings());
      setBusyId(null);
    }
  }

  async function cancel(booking: Booking) {
    const paid = booking.status === "confirmed" && Number(booking.totalAmount)  > 0;
    const ok = await confirm({
      title: "Cancel this booking?",
      message: `${booking.quantity} ticket${booking.quantity === 1 ? "" : "s"} for "${booking.event.title}" will be cancelled and returned to the event.${
        paid ? " Your payment will be refunded to your card." : ""
      } This cannot be undone.`,
      confirmText: "Cancel booking",
      cancelText: "Keep booking",
      danger: true,
    });
    if (!ok) return;

    setBusyId(booking.id);
    try {
      const result = await dispatch(cancelBooking(booking.id)).unwrap();
      toast.success(
        result.refunded
          ? "Booking cancelled. Your refund is on its way (5-10 business days)."
          : "Booking cancelled."
      );
    } catch (e) {
      toast.error(typeof e === "string" ? e : "Could not cancel the booking.");
      dispatch(fetchBookings());
    } finally {
      setBusyId(null);
    }
  }

  const firstLoad = status === "loading" && items.length === 0;

  return (
    <section>
      <h1>My bookings</h1>

      {status === "failed" && (
        <div className="notice-error" role="alert">
          <p>{error}</p>
          <button
            className="btn btn-outline"
            onClick={() => dispatch(fetchBookings())}
          >
            Try again
          </button>
        </div>
      )}

      {firstLoad && <p className="center-text">Loading your bookings...</p>}

      {status === "succeeded" && items.length === 0 && (
        <div className="empty-state">
          <p>You have no bookings yet.</p>
          <p className="muted">Find an event and book your first ticket.</p>
          <Link className="btn" to="/">
            Browse events
          </Link>
        </div>
      )}

      {items.length > 0 && (
        <ul className="booking-list">
          {items.map((booking) => {
            const state = statusOf(booking);

            const canPay = state.label === "Awaiting payment";
            const canCancel = canPay || state.label === "Confirmed";

            return (
              <li key={booking.id} className="booking-card">
                {booking.event.imageUrl ? (
                  <img src={booking.event.imageUrl} alt="" className="booking-img" />
                ) : (
                  <div className="booking-img placeholder" aria-hidden="true">
                    {booking.event.category.name.charAt(0)}
                  </div>
                )}

                <div className="booking-info">
                  <div className="booking-top">
                    <h3>
                      <Link to={`/events/${booking.event.id}`}>
                        {booking.event.title}
                      </Link>
                    </h3>
                    <span className={state.className}>{state.label}</span>
                  </div>
                  <p className="muted">
                    {formatDateTime(booking.event.eventDate)} &middot; {booking.event.venue}
                  </p>
                  <p>
                    {booking.quantity} &times; {formatPrice(booking.unitPrice)} ={" "}
                    <strong>{formatPrice(booking.totalAmount)}</strong>
                  </p>
                  <p className="muted">
                    Reference: <span className="ref">{booking.reference}</span>
                  </p>
                </div>

                <div className="booking-actions">
                  {canPay && (
                    <button
                      className="btn btn-sm"
                      disabled={busyId === booking.id}
                      onClick={() => pay(booking)}
                    >
                      Pay now
                    </button>
                  )}

                  {booking.status === "confirmed" && (
                    <Link
                      className="btn btn-outline btn-sm"
                      to={`/bookings/${booking.id}`}
                    >
                      View ticket
                    </Link>
                  )}

                  {canCancel && (
                    <button
                      className="btn btn-danger btn-sm"
                      disabled={busyId === booking.id}
                      onClick={() => cancel(booking)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}