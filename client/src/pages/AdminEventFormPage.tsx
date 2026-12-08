import { useEffect, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { fetchCategories } from "../features/events/eventsSlice";
import { api, getErrorMessage } from "../lib/api";
import { toLocalInput } from "../lib/format";
import { useToast } from "../hooks/useToast";
import type { EventItem } from "../types/event";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { error: "Title must be at least 3 characters" })
    .max(200, { error: "Title must be at most 200 characters" }),
  description: z
    .string()
    .trim()
    .min(10, { error: "Description must be at least 10 characters" })
    .max(5000, { error: "Description must be at most 5000 characters" }),
  venue: z
    .string()
    .trim()
    .min(2, { error: "Venue must be at least 2 characters" })
    .max(255, { error: "Venue must be at most 255 characters" }),
  categoryId: z.string().min(1, { error: "Select a category" }),
  eventDate: z.string().min(1, { error: "Choose a date and time" }),
  price: z
    .string()
    .min(1, { error: "Enter a price (0 for free)" })
    .refine(
      (v) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1_000_000,
      { error: "Price must be between 0 and 1,000,000" }
    ),
  totalTickets: z
    .string()
    .min(1, { error: "Enter the number of tickets" })
    .refine(
      (v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 100_000,
      { error: "Tickets must be a whole number from 1 to 100,000" }
    ),
});

type FormValues = z.infer<typeof schema>;

function EventForm({ event }: { event: EventItem | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const categories = useAppSelector((state) => state.events.categories);

  const [imageUrl, setImageUrl] = useState<string | null>(event?.imageUrl ?? null);
  const [uploading, setUploading] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: event
      ? {
          title: event.title,
          description: event.description,
          venue: event.venue,
          categoryId: String(event.category.id),
          eventDate: toLocalInput(event.eventDate),
          price: String(Number(event.price)),
          totalTickets: String(event.totalTickets),
        }
      : {
          title: "",
          description: "",
          venue: "",
          categoryId: "",
          eventDate: "",
          price: "",
          totalTickets: "",
        },
  });

  async function onPickImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Image must be 5 MB or smaller.");
      return;
    }

    const body = new FormData();
    body.append("image", file);

    setUploading(true);
    try {
      const res = await api.post<{ data: { url: string } }>(
        "/admin/uploads/image",
        body
      );
      setImageUrl(res.data.data.url);
      toast.success("Image uploaded.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(values: FormValues) {
    const date = new Date(values.eventDate);
    if (Number.isNaN(date.getTime())) {
      setError("eventDate", { message: "Enter a valid date and time" });
      return;
    }
    if (!event && date.getTime() <= Date.now()) {
      setError("eventDate", { message: "Event date must be in the future" });
      return;
    }
    if (uploading) {
      toast.info("Please wait for the image to finish uploading.");
      return;
    }

    const payload = {
      title: values.title,
      description: values.description,
      venue: values.venue,
      categoryId: Number(values.categoryId),
      eventDate: date.toISOString(),
      price: Number(values.price),
      totalTickets: Number(values.totalTickets),
      imageUrl,
    };

    try {
      if (event) await api.put(`/events/${event.id}`, payload);
      else await api.post("/events", payload);

      toast.success(event ? "Event updated." : "Event created.");
      navigate("/admin/events");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  const sold = event ? event.totalTickets - event.availableTickets : 0;

  return (
    <section>
      <div className="page-head">
        <h1>{event ? "Edit event" : "New event"}</h1>
        <Link to="/admin/events">&larr; Back to events</Link>
      </div>

      <form className="form-card" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="form-grid">
          <div className="field full-row">
            <label htmlFor="title">Title</label>
            <input id="title" type="text" aria-invalid={!!errors.title} {...register("title")} />
            {errors.title && <p className="error">{errors.title.message}</p>}
          </div>

          <div className="field">
            <label htmlFor="categoryId">Category</label>
            <select id="categoryId" aria-invalid={!!errors.categoryId} {...register("categoryId")}>
              <option value="">Select a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {errors.categoryId && <p className="error">{errors.categoryId.message}</p>}
          </div>

          <div className="field">
            <label htmlFor="eventDate">Date and time</label>
            <input
              id="eventDate"
              type="datetime-local"
              aria-invalid={!!errors.eventDate}
              {...register("eventDate")}
            />
            {errors.eventDate && <p className="error">{errors.eventDate.message}</p>}
          </div>

          <div className="field full-row">
            <label htmlFor="venue">Venue</label>
            <input id="venue" type="text" aria-invalid={!!errors.venue} {...register("venue")} />
            {errors.venue && <p className="error">{errors.venue.message}</p>}
          </div>

          <div className="field">
            <label htmlFor="price">Price per ticket (Rs.)</label>
            <input
              id="price"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              aria-invalid={!!errors.price}
              {...register("price")}
            />
            {errors.price && <p className="error">{errors.price.message}</p>}
          </div>

          <div className="field">
            <label htmlFor="totalTickets">Total tickets</label>
            <input
              id="totalTickets"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              aria-invalid={!!errors.totalTickets}
              {...register("totalTickets")}
            />
            {event && (
              <p className="muted">{sold} tickets already sold. Total cannot go below this.</p>
            )}
            {errors.totalTickets && <p className="error">{errors.totalTickets.message}</p>}
          </div>

          <div className="field full-row">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              rows={5}
              aria-invalid={!!errors.description}
              {...register("description")}
            />
            {errors.description && <p className="error">{errors.description.message}</p>}
          </div>

          <div className="field full-row">
            <label htmlFor="image">Event image (optional)</label>
            {imageUrl && <img src={imageUrl} alt="Event preview" className="image-preview" />}
            <div className="image-actions">
              <input
                id="image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onPickImage}
                disabled={uploading}
              />
              {imageUrl && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setImageUrl(null)}
                  disabled={uploading}
                >
                  Remove image
                </button>
              )}
            </div>
            <p className="muted">
              {uploading ? "Uploading..." : "JPG, PNG or WebP, up to 5 MB."}
            </p>
          </div>
        </div>

        <div className="form-actions">
          <Link className="btn btn-outline" to="/admin/events">
            Cancel
          </Link>
          <button className="btn" type="submit" disabled={isSubmitting || uploading}>
            {isSubmitting ? "Saving..." : event ? "Save changes" : "Create event"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function AdminEventFormPage() {
  const { id: idParam } = useParams();
  const editing = idParam !== undefined;
  const id = Number(idParam);
  const validId = !editing || (Number.isInteger(id) && id > 0);

  const dispatch = useAppDispatch();
  const { categories, categoriesStatus } = useAppSelector((state) => state.events);

  const [event, setEvent] = useState<EventItem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  useEffect(() => {
    if (!editing || !validId) return;
    let active = true;

    api
      .get<{ data: EventItem }>(`/events/${id}`)
      .then((res) => {
        if (active) setEvent(res.data.data);
      })
      .catch((e) => {
        if (active) setLoadError(getErrorMessage(e));
      });

    return () => {
      active = false;
    };
  }, [editing, validId, id]);

  if (!validId || loadError) {
    return (
      <section className="card">
        <h1>Could not load this event</h1>
        <p>{loadError ?? "Invalid event id."}</p>
        <Link to="/admin/events">Back to events</Link>
      </section>
    );
  }

  const categoriesReady = categoriesStatus === "succeeded" || categories.length > 0;
  if (!categoriesReady || (editing && !event)) {
    return <p className="center-text">Loading...</p>;
  }

  // key: a different event gets a fresh form
  return <EventForm key={event?.id ?? "new"} event={event} />;
}