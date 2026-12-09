import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { Category, EventFilters, EventItem, EventListMeta } from "../../types/event";
import { api, getErrorMessage } from "../../lib/api";

type Status = "idle" | "loading" | "succeeded" | "failed";

interface EventsState {
  categories: Category[];
  categoriesStatus: Status;
  list: EventItem[];
  meta: EventListMeta | null;
  listStatus: Status;
  listError: string | null;
  listRequestId: string | null;
  current: EventItem | null;
  currentStatus: Status;
  currentError: string | null;
  currentRequestId: string | null;
}

const initialState: EventsState = {
  categories: [],
  categoriesStatus: "idle",
  list: [],
  meta: null,
  listStatus: "idle",
  listError: null,
  listRequestId: null,
  current: null,
  currentStatus: "idle",
  currentError: null,
  currentRequestId: null,
};

function toIso(date: string, endOfDay: boolean): string | undefined {
  if (!date) return undefined;
  const parsed = new Date(`${date}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export const fetchCategories = createAsyncThunk<
  Category[],
  void,
  { rejectValue: string }
>("events/fetchCategories", async (_, { rejectWithValue }) => {
  try {
    const res = await api.get<{ data: Category[] }>("/categories");
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const fetchEvents = createAsyncThunk<
  { data: EventItem[]; meta: EventListMeta },
  EventFilters,
  { rejectValue: string }
>("events/fetchEvents", async (filters, { rejectWithValue }) => {
  try {
    const params: Record<string, string | number> = {
      page: filters.page,
      limit: filters.limit,
    };
    if (filters.search) params.search = filters.search;
    if (filters.categoryId) params.categoryId = filters.categoryId;

    // Finished events are hidden by default; the server only needs the flag when we want them
    if (filters.includePast) params.includePast = "only";

    const from = toIso(filters.from, false);
    const to = toIso(filters.to, true);
    if (from) params.from = from;
    if (to) params.to = to;

    const res = await api.get<{ data: EventItem[]; meta: EventListMeta }>(
      "/events",
      { params }
    );
    return res.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const fetchEventById = createAsyncThunk<
  EventItem,
  number,
  { rejectValue: string }
>("events/fetchEventById", async (id, { rejectWithValue }) => {
  try {
    const res = await api.get<{ data: EventItem }>(`/events/${id}`);
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

const eventsSlice = createSlice({
  name: "events",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      // categories
      .addCase(fetchCategories.pending, (state) => {
        state.categoriesStatus = "loading";
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.categories = action.payload;
        state.categoriesStatus = "succeeded";
      })
      .addCase(fetchCategories.rejected, (state) => {
        state.categoriesStatus = "failed";
      })

      // list (ignore responses that are not the latest request)
      .addCase(fetchEvents.pending, (state, action) => {
        state.listStatus = "loading";
        state.listError = null;
        state.listRequestId = action.meta.requestId;
      })
      .addCase(fetchEvents.fulfilled, (state, action) => {
        if (state.listRequestId !== action.meta.requestId) return;
        state.list = action.payload.data;
        state.meta = action.payload.meta;
        state.listStatus = "succeeded";
      })
      .addCase(fetchEvents.rejected, (state, action) => {
        if (state.listRequestId !== action.meta.requestId) return;
        state.listStatus = "failed";
        state.listError = action.payload ?? "Failed to load events";
      })

      // single event
      .addCase(fetchEventById.pending, (state, action) => {
        state.currentStatus = "loading";
        state.currentError = null;
        state.currentRequestId = action.meta.requestId;
      })
      .addCase(fetchEventById.fulfilled, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return;
        state.current = action.payload;
        state.currentStatus = "succeeded";
      })
      .addCase(fetchEventById.rejected, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return;
        state.currentStatus = "failed";
        state.currentError = action.payload ?? "Failed to load event";
      });
  },
});

export default eventsSlice.reducer;