import { Link } from "react-router-dom";
import type { EventItem } from "../types/event";
import { formatDateTime, formatPrice } from "../lib/format";

export default function EventCard({ event }: { event: EventItem }) {
  const soldOut = event.availableTickets === 0;
  const fewLeft = !soldOut && event.availableTickets <= 10;

  return (
    <Link to={`/events/${event.id}`} className="event-card">
      {event.imageUrl ? (
        <img src={event.imageUrl} alt="" className="event-img" loading="lazy" />
      ) : (
        <div className="event-img placeholder" aria-hidden="true">
          {event.category.name.charAt(0)}
        </div>
      )}

      <div className="event-body">
        <span className="badge">{event.category.name}</span>
        <h3>{event.title}</h3>
        <p className="muted">{formatDateTime(event.eventDate)}</p>
        <p className="muted">{event.venue}</p>

        <div className="event-foot">
          <strong>{formatPrice(event.price)}</strong>
          {soldOut && <span className="tag tag-danger">Sold out</span>}
          {fewLeft && <span className="tag tag-warn">Only {event.availableTickets} left</span>}
        </div>
      </div>
    </Link>
  );
}