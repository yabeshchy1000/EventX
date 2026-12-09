import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api, getErrorMessage } from "../../lib/api";
import { logout, sessionEnded } from "../auth/authSlice";
import type { Booking, BookingReceipt } from "../../types/booking";

type Status = "idle" | "loading" | "succeeded" | "failed";

interface BookingsState {
  items: Booking[];
  status: Status;
  error: string | null;
}

const initialState: BookingsState = {
  items: [],
  status: "idle",
  error: null,
};

export const fetchBookings = createAsyncThunk<
  Booking[],
  void,
  { rejectValue: string }
>("bookings/fetch", async (_, { rejectWithValue }) => {
  try {
    const res = await api.get<{ data: Booking[] }>("/bookings");
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const createBooking = createAsyncThunk<
  BookingReceipt,
  { eventId: number; quantity: number },
  { rejectValue: string }
>("bookings/create", async (input, { rejectWithValue }) => {
  try {
    const res = await api.post<{ data: BookingReceipt }>("/bookings", input);
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const cancelBooking = createAsyncThunk<
  { id: number; refunded: boolean },
  number,
  { rejectValue: string }
>("bookings/cancel", async (id, { rejectWithValue }) => {
  try {
    const res = await api.post<{ data: { id: number; refunded: boolean } }>(
      `/bookings/${id}/cancel`
    );
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

const bookingsSlice = createSlice({
  name: "bookings",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchBookings.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchBookings.fulfilled, (state, action) => {
        state.items = action.payload;
        state.status = "succeeded";
      })
      .addCase(fetchBookings.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Failed to load your bookings";
      })
      .addCase(cancelBooking.fulfilled, (state, action) => {
        const booking = state.items.find((item) => item.id === action.payload.id);
        if (booking) {
          booking.status = "cancelled";
          booking.cancelledAt = new Date().toISOString();
        }
      })
      // Another person may sign in on this browser: never keep the old list
      .addCase(logout.fulfilled, () => initialState)
      .addCase(sessionEnded, () => initialState);
  },
});

// Returns the Stripe payment page URL for a pending booking
export async function getPaymentUrl(id: number): Promise<string> {
  const res = await api.post<{ url: string }>(`/bookings/${id}/checkout`);
  return res.data.url;
}

// Asks the server to check with Stripe whether the booking was paid
export async function syncBooking(id: number): Promise<void> {
  await api.post(`/bookings/${id}/sync`);
}

export default bookingsSlice.reducer;