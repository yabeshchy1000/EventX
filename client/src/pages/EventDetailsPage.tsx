import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useEffect } from "react";
import { fetchEventById } from "../features/events/eventsSlice";
import { formatDateTime, formatPrice } from "../lib/format";
import { useToast } from "../hooks/useToast";

export default function EventDetailsPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const validId = Number.isInteger(id) && id > 0;

  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const { current, currentStatus, currentError } = useAppSelector((state) => state.events);

  const toast = useToast();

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

  const soldOut = event.availableTickets === 0;

  function handleBook() {
    if (!user) {
      // Booking needs an account: send the visitor to sign in first
      navigate("/login", { state: { from: location } });
      return;
    }
    toast.info("Ticket booking is added in the next task.");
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
          <strong>Tickets:</strong> {" "}
          {soldOut
            ? "Sold out"
            : `${event.availableTickets} of ${event.totalTickets} available`}
        </li>
      </ul>

      <h2>About this event</h2>
      <p className="description">{event.description}</p>

      <button className="btn" onClick={handleBook} disabled={soldOut}>
        {soldOut ? "Sold out" : "Book tickets"}
      </button>
    </article>
  );
}