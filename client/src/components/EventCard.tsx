import { Link } from "react-router-dom";
import type { EventItem } from "../types/event";
import { formatDateTime, formatPrice } from "../lib/format";
import WishlistButton from "./WishlistButton";

export default function EventCard({ event }: { event: EventItem }) {
  const ended = new Date(event.eventDate).getTime() < Date.now();
  const soldOut = !ended && event.availableTickets === 0;
  const fewLeft = !ended && !soldOut && event.availableTickets <= 10;

  return (
    <article className="event-card">
      <div className="event-media">
        {event.imageUrl ? (
          <img src={event.imageUrl} alt="" className="event-img" loading="lazy" />
        ) : (
          <div className="event-img placeholder" aria-hidden="true">
            {event.category.name.charAt(0)}
          </div>
        )}
        <div className="wish-slot">
          <WishlistButton eventId={event.id} />
        </div>
      </div>

      <div className="event-body">
        <span className="badge">{event.category.name}</span>
        <h3>
          <Link to={`/events/${event.id}`} className="event-link">
            {event.title}
          </Link>
        </h3>
        <p className="muted">{formatDateTime(event.eventDate)}</p>
        <p className="muted">{event.venue}</p>

        <div className="event-foot">
          <strong>{formatPrice(event.price)}</strong>
          {ended && <span className="tag tag-muted">Ended</span>}
          {soldOut && <span className="tag tag-danger">Sold out</span>}
          {fewLeft && <span className="tag tag-warn">Only {event.availableTickets} left</span>}
        </div>
      </div>
    </article>
  );
}