import { useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useEffect, useState } from "react";
import { fetchCategories, fetchEvents } from "../features/events/eventsSlice";
import EventCard from "../components/EventCard";

const PAGE_SIZE = 6;

export default function HomePage() {
  const dispatch = useAppDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    categories,
    categoriesStatus,
    list,
    meta,
    listStatus,
    listError,
  } = useAppSelector((state) => state.events);

  // The URL is the source of truth for the filters
  const q = searchParams.get("q") ?? "";
  const categoryParam = Number(searchParams.get("category"));
  const categoryId = Number.isInteger(categoryParam) && categoryParam > 0 ? categoryParam : null;
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const includePast = searchParams.get("past") === "1";
  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

  const invalidRange = from !== "" && to !== "" && from > to;

  const [searchInput, setSearchInput] = useState(q);

  function updateParams(changes: Record<string, string | null>, keepPage = false) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!keepPage) next.delete("page");
    setSearchParams(next);
  }

  useEffect(() => {
    if (categoriesStatus === "idle") dispatch(fetchCategories());
  }, [categoriesStatus, dispatch]);

  // Keep the input in sync when the URL changes (e.g. "clear filters")
  useEffect(() => {
    setSearchInput((current) => (current.trim() === q ? current : q));
  }, [q]);

  // Debounce: update the URL 400ms after the user stops typing
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === q) return;
    const timer = setTimeout(() => updateParams({ q: trimmed || null }), 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    if (invalidRange) return;
    dispatch(
      fetchEvents({
        search: q,
        categoryId,
        from,
        to,
        includePast,
        page,
        limit: PAGE_SIZE,
      })
    );
  }, [dispatch, q, categoryId, from, to, includePast, page, invalidRange]);

  const hasFilters = q || categoryId || from || to || includePast;
  const firstLoad = listStatus === "loading" && list.length === 0;

  return (
    <section>
      <h1>Discover Events</h1>

      <div className="filters">
        <input 
          type="search"
          placeholder="Search by event or venue..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Search events"
          className="search"
        />

        <label className="date-field">
          From
          <input 
            type="date"
            value={from}
            onChange={(e) => updateParams({ from: e.target.value || null })}
          />
        </label>

        <label className="date-field">
          To
          <input 
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => updateParams({ to: e.target.value || null })}
          />
        </label>

        <button
          type="button"
          className={includePast ? "btn" : "btn btn-outline"}
          aria-pressed={includePast}
          onClick={() => updateParams({ past: includePast ? null : "1" })}
        >
          {includePast ? "Back to upcoming events" : "Show finished events"}
        </button>

        {hasFilters && (
          <button 
            className="btn btn-outline"
            onClick={() => setSearchParams(new URLSearchParams())}
          >
            Clear filters
          </button>
        )}
      </div>

      {invalidRange && (
        <p className="error">The end date must be on or after the start date.</p>
      )}

      <div className="chips" role="group" aria-label="Categories">
        <button
          className={`chip ${categoryId === null ? "active" : ""}`}
          onClick={() => updateParams({ category: null })}
        >
          All
        </button>
        {categories.map((category) => (
          <button
            key={category.id}
            className={`chip ${categoryId === category.id ? "active" : ""}`}
            onClick={() => updateParams({ category: String(category.id) })}
          >
            {category.name}
          </button>
        ))}
      </div>

      {listStatus === "failed" && (
        <div className="notice-error" role="alert">
          <p>{listError}</p>
          <button
            className="btn btn-outline"
            onClick={() => 
              dispatch(
                fetchEvents({
                  search: q,
                  categoryId,
                  from,
                  to,
                  includePast,
                  page,
                  limit: PAGE_SIZE,
                })
              )
            }
          >
            Try again
          </button>
        </div>
      )}

      {firstLoad && <p className="center-text">Loading events...</p>}

      {listStatus !== "failed" && !firstLoad && list.length === 0 && (
        <p className="center-text">No events found. Try changing your filters.</p>
      )}

      {list.length > 0 && (
        <div className={`event-grid ${listStatus === "loading" ? "dim" : ""}`}>
          {list.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="pagination" aria-label="Pagination">
          <button
            className="btn btn-outline"
            disabled={page <= 1}
            onClick={() => 
              updateParams({ page: page - 1 > 1 ? String(page - 1) : null }, true)
            }
          >
            Previous
          </button>
          <span>
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            className="btn btn-outline"
            disabled={page >= meta.totalPages}
            onClick={() => updateParams({ page: String(page + 1) }, true)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}