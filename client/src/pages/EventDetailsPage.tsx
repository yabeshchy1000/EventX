import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useEffect, useState } from "react";
import { fetchEventById } from "../features/events/eventsSlice";
import { formatDateTime, formatPrice } from "../lib/format";
import { useToast } from "../hooks/useToast";
import WishlistButton from "../components/WishlistButton";
import { createBooking, getPaymentUrl } from "../features/bookings/bookingsSlice";
import { MAX_TICKETS_PER_EVENT } from "../lib/constants";
import { useConfirm } from "../lib/confirm";
import { getErrorMessage } from "../lib/api";
import ReviewSection from "../components/ReviewSection";

export default function EventDetailsPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const validId = Number.isInteger(id) && id > 0;

  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const confirm = useConfirm();
  const user = useAppSelector((state) => state.auth.user);
  const { current, currentStatus, currentError } = useAppSelector((state) => state.events);

  const [quantity, setQuantity] = useState(1);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    if (validId) dispatch(fetchEventById(id));
  }, [dispatch, id, validId]);

  if (!validId) {
    return (
      <section className="card">
        <h1>Event not found</h1>
        <Link to="/">Back to events</Link>
      </section>
    );
  }

  const event = current && current.id === id ? current : null;

  if (!event && currentStatus === "failed") {
    return (
      <section className="card">
        <h1>Could not load this event</h1>
        <p>{currentError}</p>
        <Link to="/">Back to events</Link>
      </section>
    );
  }

  if (!event) return <p className="center-text">Loading event...</p>;

  const { id: eventId, title } = event;
  const ended = new Date(event.eventDate).getTime() <= Date.now();
  const soldOut = !ended && event.availableTickets === 0;
  const canBook = !ended && !soldOut;
  const isAdmin = user?.role === "admin";

  // The number can never be above what is left, or above the per-person limit
  const maxQty = Math.max(1, Math.min(MAX_TICKETS_PER_EVENT, event.availableTickets));
  const qty = Math.min(Math.max(quantity, 1), maxQty);
  const totalPaisa = Math.round(Number(event.price) * 100) * qty;
  const totalText = formatPrice((totalPaisa / 100).toFixed(2));

  async function handleBook() {
    if (!user) {
      toast.info("Please sign in to book tickets.");
      // Booking needs an account: send the visitor to sign in first
      navigate("/login", { state: { from: location } });
      return;
    }

    const ok = await confirm({
      title: "Confirm your booking",
      message: `${qty} ticket${qty === 1 ? "" : "s"} for "${title}"\nTotal: ${totalText}`,
      confirmText: "Book now",
    });
    if (!ok) return;

    setBooking(true);
    try {
      const receipt = await dispatch(
        createBooking({ eventId, quantity: qty })
      ).unwrap();

      // Free event: already confirmed, no payment needed
      if (receipt.status === "confirmed") {
        toast.success(`Booked! Your reference is ${receipt.reference}.`);
        navigate("/bookings");
        return;
      }

      // Paid event: card details are typed on Stripe's page, never on our server
      try {
        window.location.assign(await getPaymentUrl(receipt.id));
        return;
      } catch (payError) {
        // The tickets stay held for 30 minutes, so the customer can pay from My bookings
        toast.error(getErrorMessage(payError));
        navigate("/bookings");
        return;
      }

    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Booking failed. Please try again."
      );
      // Tickets may have been taken by someone else: show the real numbers
      dispatch(fetchEventById(eventId));
    } finally {
      setBooking(false);
    }
  }

  return (
    <article className="details">
      <Link to="/">&larr; Back to events</Link>

      {event.imageUrl ? (
        <img src={event.imageUrl} alt="" className="details-img" />
      ) : (
        <div className="details-img placeholder" aria-hidden="true">
          {event.category.name.charAt(0)}
        </div>
      )}

      <div className="details-head">
        <div>
          <span className="badge">{event.category.name}</span>
          <h1>{event.title}</h1>
        </div>
        <div className="price-box">
          <strong>{formatPrice(event.price)}</strong>
          <span className="muted">per ticket</span>
        </div>
      </div>

      <ul className="meta-list">
        <li>
          <strong>When:</strong> {formatDateTime(event.eventDate)}
        </li>
        <li>
          <strong>Where:</strong> {event.venue}
        </li>
        <li>
          <strong>Tickets:</strong>{" "}
          {ended
            ? "This event has ended"
            : soldOut
              ? "Sold out"
              : `${event.availableTickets} of ${event.totalTickets} available`}
        </li>
      </ul>

      <h2>About this event</h2>
      <p className="description">{event.description}</p>

      {isAdmin ? (
        <p className="muted">Admin accounts cannot book tickets.</p>
      ) : (
        <div className="booking-box">
          {canBook && (
            <div className="booking-row">
              <div className="booking-field">
                <span className="booking-label" id="qty-label">
                  Tickets
                </span>
                <div className="qty" role="group" aria-labelledby="qty-label">
                  <button
                    type="button"
                    className="qty-btn"
                    aria-label="Fewer tickets"
                    onClick={() => setQuantity(qty - 1)}
                    disabled={qty <= 1 || booking}
                  >
                    &minus;
                  </button>
                  <output className="qty-value" aria-live="polite">
                    {qty}
                  </output>
                  <button
                    type="button"
                    className="qty-btn"
                    aria-label="More tickets"
                    onClick={() => setQuantity(qty + 1)}
                    disabled={qty >= maxQty || booking}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="booking-total">
                <span className="booking-label">Total</span>
                <strong>{totalText}</strong>
              </div>
            </div>
          )}

          <div className="detail-actions">
            <button
              className="btn"
              onClick={handleBook}
              disabled={!canBook || booking}
            >
              {ended
                ? "Event ended"
                : soldOut
                  ? "Sold out"
                  : booking
                    ? "Booking..."
                    : `Book ${qty} ticket${qty === 1 ? "" : "s"}`}
            </button>
            <WishlistButton eventId={event.id} variant="button" />
          </div>

          {canBook && (
            <p className="muted">
              You can hold up to {MAX_TICKETS_PER_EVENT} tickets for one event.
            </p>
          )}
        </div>
      )}

      <ReviewSection eventId={event.id} />
    </article>
  );
}