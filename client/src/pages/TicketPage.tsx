import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { api, getErrorMessage } from "../lib/api";
import { formatDateTime, formatPrice } from "../lib/format";
import type { Booking } from "../types/booking";

export default function TicketPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const validId = Number.isInteger(id) && id > 0;

  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!validId) return;
    let active = true;

    api
      .get<{ data: Booking }>(`/bookings/${id}`)
      .then((res) => {
        if (active) setBooking(res.data.data);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      });

    // Ignore the answer if the customer leaves the page before it arrives
    return () => {
      active = false;
    };
  }, [id, validId]);

  if (!validId || error) {
    return (
      <section className="card">
        <h1>Ticket not found</h1>
        <p>{error ?? "This booking does not exist."}</p>
        <Link to="/bookings">Back to my bookings</Link>
      </section>
    );
  }

  if (!booking) return <p className="center-text">Loading your ticket...</p>;

  const { event } = booking;

  // Only a paid (confirmed) booking has a ticket
  if (booking.status !== "confirmed") {
    return (
      <section className="card">
        <h1>No ticket available</h1>
        <p>
          {booking.status === "pending"
            ? "This booking is still waiting for payment."
            : "This booking was cancelled."}
        </p>
        <Link to="/bookings">Back to my bookings</Link>
      </section>
    );
  }

  return (
    <section className="ticket-page">
      <Link to="/bookings">&larr; My bookings</Link>

      <div className="ticket">
        <div className="ticket-main">
          <span className="badge">{event.category.name}</span>
          <h1>{event.title}</h1>
          <p>
            <strong>When:</strong> {formatDateTime(event.eventDate)}
          </p>
          <p>
            <strong>Where:</strong> {event.venue}
          </p>
          <p>
            <strong>Tickets:</strong> {booking.quantity} &times;{" "}
            {formatPrice(booking.unitPrice)} = {formatPrice(booking.totalAmount)}
          </p>
          <p className="muted">
            Reference: <span className="ref">{booking.reference}</span>
          </p>
        </div>

        <div className="ticket-qr">
          {/* The QR holds only the reference; the gate checks it against our database */}
          <QRCodeSVG value={booking.reference} size={160} level="M" />
          <span className="muted">Show this code at the entrance</span>
        </div>
      </div>
    </section>
  );
}