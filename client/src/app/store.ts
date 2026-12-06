import { configureStore } from "@reduxjs/toolkit";
import authReducer, { sessionEnded, sessionRefreshed } from "../features/auth/authSlice";
import { configureApi } from "../lib/api";

export const store = configureStore({
  reducer: { auth: authReducer },
});

configureApi({
  getToken: () => store.getState().auth.accessToken,
  onRefreshed: (data) => store.dispatch(sessionRefreshed(data)),
  onAuthFailed: () => store.dispatch(sessionEnded()),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;