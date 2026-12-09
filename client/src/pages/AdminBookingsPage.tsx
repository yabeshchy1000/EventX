import { useEffect, useState } from "react";
import { api, getErrorMessage } from "../lib/api";
import { formatDateTime, formatPrice } from "../lib/format";
import type { AdminBooking, BookingStatus } from "../types/booking";

interface Meta {
  page: number;
  totalPages: number;
  total: number;
}

const TAGS: Record<BookingStatus, { label: string; className: string }> = {
  pending: { label: "Pending", className: "tag tag-warn" },
  confirmed: { label: "Confirmed", className: "tag tag-ok" },
  cancelled: { label: "Cancelled", className: "tag tag-danger" },
};

function paymentText(b: AdminBooking) {
  if (b.refundedAt) return `Refunded ${formatDateTime(b.refundedAt)}`;
  if (b.paidAt) return b.paymentIntentId ? "Paid (Stripe)" : "Free";
  return "Not paid";
}

export default function AdminBookingsPage() {
  const [status, setStatus] = useState<"" | BookingStatus>("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AdminBooking[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    api
      .get<{ data: AdminBooking[]; meta: Meta }>("/admin/bookings", {
        params: { page, ...(status ? { status } : {}) },
      })
      .then((res) => {
        if (!active) return;
        setRows(res.data.data);
        setMeta(res.data.meta);
        setError(null);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Ignore a late answer if the filter or page changed meanwhile
    return () => {
      active = false;
    };
  }, [page, status]);

  return (
    <section>
      <h1>Bookings</h1>

      <div className="filters">
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as "" | BookingStatus);
            setPage(1); // a new filter starts from the first page
          }}
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className={loading ? "table-wrap dim" : "table-wrap"}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Customer</th>
              <th>Event</th>
              <th>Tickets</th>
              <th>Total</th>
              <th>Payment</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>
                  <span className="ref">{b.reference}</span>
                  <div className="muted">{formatDateTime(b.createdAt)}</div>
                </td>
                <td>
                  {b.customer.name}
                  <div className="muted">{b.customer.email}</div>
                </td>
                <td>
                  {b.event.title}
                  <div className="muted">{formatDateTime(b.event.eventDate)}</div>
                </td>
                <td>{b.quantity}</td>
                <td>{formatPrice(b.totalAmount)}</td>
                <td>{paymentText(b)}</td>
                <td>
                  <span className={TAGS[b.status].className}>{TAGS[b.status].label}</span>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="center-text">
                  No bookings found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {meta && meta.totalPages > 1 && (
        <div className="pagination">
          <button
            className="btn btn-outline btn-sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            className="btn btn-outline btn-sm"
            disabled={page >= meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}