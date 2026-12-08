import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { fetchWishlist } from "../features/wishlist/wishlistSlice";
import EventCard from "../components/EventCard";

export default function WishlistPage() {
  const dispatch = useAppDispatch();
  const { items, ids, itemsStatus, itemsError } = useAppSelector(
    (state) => state.wishlist
  );

  useEffect(() => {
    dispatch(fetchWishlist());
  }, [dispatch]);

  // Hearts that were just un-clicked disappear at once (before the server answers)
  const visible = items.filter((item) => ids.includes(item.id));
  const firstLoad = itemsStatus === "loading" && items.length === 0;

  return (
    <section>
      <h1>My wishlist{visible.length > 0 ? ` (${visible.length})` : ""}</h1>

      {itemsStatus === "failed" && (
        <div className="notice-error" role="alert">
          <p>{itemsError}</p>
          <button
            className="btn btn-outline"
            onClick={() => dispatch(fetchWishlist())}
          >
            Try again
          </button>
        </div>
      )}

      {firstLoad && <p className="center-text">Loading your wishlist...</p>}

      {itemsStatus === "succeeded" && visible.length === 0 && (
        <div className="empty-state">
          <p>Your wishlist is empty.</p>
          <p className="muted">Tap the heart on any event to save it here.</p>
          <Link className="btn" to="/">
            Browse events
          </Link>
        </div>
      )}

      {visible.length > 0 && (
        <div className="event-grid">
          {visible.map((item) => (
            <EventCard key={item.id} event={item} />
          ))}
        </div>
      )}
    </section>
  );
}