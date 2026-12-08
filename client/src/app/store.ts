import { configureStore } from "@reduxjs/toolkit";
import authReducer, { sessionEnded, sessionRefreshed } from "../features/auth/authSlice";
import { configureApi } from "../lib/api";
import eventsReducer from "../features/events/eventsSlice";
import uiReducer, { addToast } from "../features/ui/uiSlice";
import wishlistReducer from "../features/wishlist/wishlistSlice";
import bookingsReducer from "../features/bookings/bookingsSlice";

export const store = configureStore({
  reducer: { 
    auth: authReducer, 
    events: eventsReducer, 
    ui: uiReducer,
    wishlist: wishlistReducer,
    bookings: bookingsReducer,
  },
});

configureApi({
  getToken: () => store.getState().auth.accessToken,
  onRefreshed: (data) => store.dispatch(sessionRefreshed(data)),
  onAuthFailed: () => {
    const wasSignedIn = store.getState().auth.status === "authenticated";
    store.dispatch(sessionEnded());
    if (wasSignedIn) {
      store.dispatch(
        addToast({
          type: "error",
          message: "Your session expired. Please sign in again.",
        })
      );
    }
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;