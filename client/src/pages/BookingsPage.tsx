import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { cancelBooking, fetchBookings } from "../features/bookings/bookingsSlice";
import { formatDateTime, formatPrice } from "../lib/format";
import { useConfirm } from "../lib/confirm";
import { useToast } from "../hooks/useToast";
import type { Booking } from "../types/booking";

function statusOf(booking: Booking) {
  if (booking.status === "cancelled") {
    return { label: "Cancelled", className: "tag tag-danger" };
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

  useEffect(() => {
    dispatch(fetchBookings());
  }, [dispatch]);

  async function cancel(booking: Booking) {
    const ok = await confirm({
      title: "Cancel this booking?",
      message: `${booking.quantity} ticket${booking.quantity === 1 ? "" : "s"} for "${booking.event.title}" will be cancelled and returned to the event. This cannot be undone.`,
      confirmText: "Cancel booking",
      cancelText: "Keep booking",
      danger: true,
    });
    if (!ok) return;

    setBusyId(booking.id);
    try {
      await dispatch(cancelBooking(booking.id)).unwrap();
      toast.success("Booking cancelled.");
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
            const canCancel = state.label === "Confirmed";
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

                {canCancel && (
                  <button
                    className="btn btn-danger btn-sm"
                    disabled={busyId === booking.id}
                    onClick={() => cancel(booking)}
                  >
                    Cancel
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}