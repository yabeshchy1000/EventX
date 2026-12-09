import { useEffect, useState } from "react";
import { useAppSelector } from "../app/hooks";
import { api, getErrorMessage } from "../lib/api";
import { formatPrice } from "../lib/format";

interface Stats {
  totalEvents: number;
  upcomingEvents: number;
  categories: number;
  ticketsSold: number;
  soldOutEvents: number;
  revenue: string;
  bookings: { pending: number; confirmed: number; cancelled: number };
}

export default function AdminDashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    api
      .get<{ data: Stats }>("/admin/stats")
      .then((res) => {
        if (active) setStats(res.data.data);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      });

    return () => {
      active = false;
    };
  }, []);

  const cards: { label: string; value: string | number }[] = stats
    ? [
      { label: "Revenue (paid bookings)", value: formatPrice(stats.revenue) },
      { label: "Confirmed bookings", value: stats.bookings.confirmed },
      { label: "Awaiting payment", value: stats.bookings.pending },
      { label: "Cancelled bookings", value: stats.bookings.cancelled },
      { label: "Total events", value: stats.totalEvents },
      { label: "Upcoming events", value: stats.upcomingEvents },
      { label: "Categories", value: stats.categories },
      { label: "Tickets sold", value: stats.ticketsSold },
      { label: "Sold-out events", value: stats.soldOutEvents },
    ]
    : [];

  return (
    <section>
      <h1>Admin Dashboard</h1>
      <p className="muted">Welcome, {user?.name}.</p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!stats && !error && <p className="center-text">Loading statistics...</p> }

      {stats && (
        <div className="stat-grid">
          {cards.map((card) => (
            <div className="stat" key={card.label}>
              <span className="stat-value">{card.value}</span>
              <span className="stat-label">{card.label}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}