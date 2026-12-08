import { useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import {addToWishlist, removeFromWishlist } from "../features/wishlist/wishlistSlice";
import { useToast } from "../hooks/useToast";

interface Props {
  eventId: number;
  variant?: "icon" | "button";
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

export default function WishlistButton({ eventId, variant = "icon" }: Props) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const user = useAppSelector((state) => state.auth.user);
  const { ids, pendingIds } = useAppSelector((state) => state.wishlist);

  // The wishlist is for customers only
  if (user?.role === "admin") return null;

  const saved = ids.includes(eventId);
  const busy = pendingIds.includes(eventId);

  async function handleClick() {
    if (!user) {
      toast.info("Please sign in to save events to your wishlist.");
      navigate("/login", { state: { from: location } });
      return;
    }

    try {
      if (saved) {
        await dispatch(removeFromWishlist(eventId)).unwrap();
        toast.success("Removed from your wishlist.");
      } else {
        await dispatch(addToWishlist(eventId)).unwrap();
        toast.success("Added to your wishlist.");
      }
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Could not update your wishlist."
      );
    }
  }

  const label = saved ? "Remove from wishlist" : "Add to wishlist";

  if (variant === "button") {
    return (
      <button
        type="button"
        className={`btn btn-outline wish-btn-text ${saved ? "saved" : ""}`}
        aria-pressed={saved}
        disabled={busy}
        onClick={handleClick}
      >
        <HeartIcon filled={saved} />
        {saved ? "Saved" : "Add to wishlist"}
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`wish-btn ${saved ? "saved" : ""}`}
      aria-label={label}
      aria-pressed={saved}
      title={label}
      disabled={busy}
      onClick={handleClick}
    >
      <HeartIcon filled={saved} />
    </button>
  );
}