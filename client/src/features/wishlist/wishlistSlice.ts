import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api, getErrorMessage } from "../../lib/api";
import { logout, sessionEnded } from "../auth/authSlice";
import type { EventItem } from "../../types/event";

type Status = "idle" | "loading" | "succeeded" | "failed";

export interface WishlistItem extends EventItem {
  wishlistedAt: string;
}

interface WishlistState {
  ids: number[];
  items: WishlistItem[];
  idsStatus: Status;
  itemsStatus: Status;
  itemsError: string | null;
  pendingIds: number[];
}

const initialState: WishlistState = {
  ids: [],
  items: [],
  idsStatus: "idle",
  itemsStatus: "idle",
  itemsError: null,
  pendingIds: [],
};

export const fetchWishlistIds = createAsyncThunk<
  number[],
  void,
  { rejectValue: string }
>("wishlist/fetchIds", async (_, { rejectWithValue }) => {
  try {
    const res = await api.get<{ data: number[] }>("/wishlist/ids");
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const fetchWishlist = createAsyncThunk<
  WishlistItem[],
  void,
  { rejectValue: string }
>("wishlist/fetch", async (_, { rejectWithValue }) => {
  try {
    const res = await api.get<{ data: WishlistItem[] }>("/wishlist");
    return res.data.data;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const addToWishlist = createAsyncThunk<
  void,
  number,
  { rejectValue: string }
>("wishlist/add", async (eventId, { rejectWithValue }) => {
  try {
    await api.put(`/wishlist/${eventId}`);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const removeFromWishlist = createAsyncThunk<
  void,
  number,
  { rejectValue: string }
>("wishlist/remove", async (eventId, { rejectWithValue }) => {
  try {
    await api.delete(`/wishlist/${eventId}`);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

function without(list: number[], id: number) {
  return list.filter((value) => value !== id);
}

const wishlistSlice = createSlice({
  name: "wishlist",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWishlistIds.pending, (state) => {
        state.idsStatus = "loading";
      })
      .addCase(fetchWishlistIds.fulfilled, (state, action) => {
        state.ids = action.payload;
        state.idsStatus = "succeeded";
      })
      .addCase(fetchWishlistIds.rejected, (state) => {
        state.idsStatus = "failed";
      })
      .addCase(fetchWishlist.pending, (state) => {
        state.itemsStatus = "loading";
        state.itemsError = null;
      })
      .addCase(fetchWishlist.fulfilled, (state, action) => {
        state.items = action.payload;
        state.ids = action.payload.map((item) => item.id);
        state.itemsStatus = "succeeded";
        state.idsStatus = "succeeded";
      })
      .addCase(fetchWishlist.rejected, (state, action) => {
        state.itemsStatus = "failed";
        state.itemsError = action.payload ?? "Failed to load your wishlist";
      })
      // Optimistic add: the heart fills at once, and is undone if the request fails
      .addCase(addToWishlist.pending, (state, action) => {
        const id = action.meta.arg;
        if (!state.ids.includes(id)) state.ids.push(id);
        if (!state.pendingIds.includes(id)) state.pendingIds.push(id);
      })
      .addCase(addToWishlist.fulfilled, (state, action) => {
        state.pendingIds = without(state.pendingIds, action.meta.arg);
      })
      .addCase(addToWishlist.rejected, (state, action) => {
        const id = action.meta.arg;
        state.ids = without(state.ids, id);
        state.pendingIds = without(state.pendingIds, id);
      })
      // Optimistic remove
      .addCase(removeFromWishlist.pending, (state, action) => {
        const id = action.meta.arg;
        state.ids = without(state.ids, id);
        if (!state.pendingIds.includes(id)) state.pendingIds.push(id);
      })
      .addCase(removeFromWishlist.fulfilled, (state, action) => {
        const id = action.meta.arg;
        state.items = state.items.filter((item) => item.id !== id);
        state.pendingIds = without(state.pendingIds, id);
      })
      .addCase(removeFromWishlist.rejected, (state, action) => {
        const id = action.meta.arg;
        if (!state.ids.includes(id)) state.ids.push(id);
        state.pendingIds = without(state.pendingIds, id);
      })
      // Another person may sign in on this browser: never keep the old list
      .addCase(logout.fulfilled, () => initialState)
      .addCase(sessionEnded, () => initialState);
  },
});

export default wishlistSlice.reducer;