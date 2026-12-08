import { useEffect, useState } from "react";
import { useToast } from "../hooks/useToast";
import { useConfirm } from "../lib/confirm";
import type { EventItem, EventListMeta } from "../types/event";
import { api, getErrorMessage } from "../lib/api";
import { Link } from "react-router-dom";
import { formatDateTime, formatPrice } from "../lib/format";

const PAGE_SIZE = 10;

function statusOf(event: EventItem) {
  if (new Date(event.eventDate).getTime() < Date.now()) {
    return { label: "Past", className: "tag tag-muted" };
  }
  if (event.availableTickets === 0) {
    return { label: "Sold out", className: "tag tag-danger" };
  }
  return { label: "Upcoming", className: "tag tag-ok" };
}

export default function AdminEventsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [meta, setMeta] = useState<EventListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Debounce the search box
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    api
      .get<{ data: EventItem[]; meta: EventListMeta }>("/events", {
        params: {
          includePast: "true",
          page,
          limit: PAGE_SIZE,
          ...(q ? { search: q } : {}),
        },
      })
      .then((res) => {
        if (!active) return;
        setEvents(res.data.data);
        setMeta(res.data.meta);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    
    return () => {
      active = false;
    };
  }, [q, page, reloadKey]);

  async function remove(event: EventItem) {
    const ok = await confirm({
      title: "Delete event?",
      message: `"${event.title}" will be permanently deleted. Events that have bookings cannot be deleted.`,
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;

    setBusyId(event.id);
    try {
      await api.delete(`/events/${event.id}`);
      toast.success(`Event "${event.title}" deleted.`);
      if (events.length === 1 && page > 1) setPage(page - 1);
      else setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <div className="page-head">
        <h1>Events</h1>
        <Link className="btn" to="/admin/events/new">
          New event
        </Link>
      </div>

      <input 
        type="search" 
        className="search admin-search"
        placeholder="Search by title, venue or description..."
        aria-label="Search events"
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
      />

      {error && (
        <div className="notice-error" role="alert">
          <p>{error}</p>
          <button
            className="btn btn-outline"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {loading && events.length === 0 && (
        <p className="center-text">Loading events...</p>
      )}

      {!loading && !error && events.length === 0 && (
        <p className="center-text">No events found.</p>
      )}

      {events.length > 0 && (
        <div className={`table-wrap ${loading ? "dim" : ""}`}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Date</th>
                <th>Category</th>
                <th>Price</th>
                <th>Sold</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => {
                const status = statusOf(event);
                const sold = event.totalTickets - event.availableTickets;
                return (
                  <tr key={event.id}>
                    <td>
                      <div className="event-cell">
                        {event.imageUrl ? (
                          <img src={event.imageUrl} alt="" className="thumb" />
                        ) : (
                          <div className="thumb placeholder" aria-hidden="true">
                            {event.category.name.charAt(0)}
                          </div>
                        )}
                        <div>
                          <strong>{event.title}</strong>
                          <div className="muted">{event.venue}</div>
                        </div>
                      </div>
                    </td>
                    <td>{formatDateTime(event.eventDate)}</td>
                    <td>{event.category.name}</td>
                    <td>{formatPrice(event.price)}</td>
                    <td>{sold} / {event.totalTickets}</td>
                    <td>
                      <span className={status.className}>{status.label}</span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link
                          className="btn btn-outline btn-sm"
                          to={`/admin/events/${event.id}/edit`}
                        >
                          Edit
                        </Link>
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={busyId === event.id}
                          onClick={() => remove(event)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="pagination" aria-label="Pagination">
          <button
            className="btn btn-outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {meta.page} of {meta.totalPages}</span>
          <button
            className="btn btn-outline"
            disabled={page >= meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}