import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthResponse, AuthUser } from "../../types/auth";
import { authApi, getErrorMessage, refreshSession, sessionFlag } from "../../lib/api";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  status: "loading" | "authenticated" | "guest";
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  status: "loading",
};

export const restoreSession = createAsyncThunk<
  AuthResponse,
  void,
  { rejectValue: string }
>("auth/restoreSession", async (_, { rejectWithValue }) => {
  if (!sessionFlag.has()) return rejectWithValue("no-session");
  try {
    return await refreshSession();
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const loginAdmin = createAsyncThunk<
  AuthResponse,
  { email: string; password: string },
  { rejectValue: string }
>("auth/loginAdmin", async ({ email, password }, { rejectWithValue }) => {
  try {
    return await authApi.adminLogin(email, password);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const loginWithGoogle = createAsyncThunk<
  AuthResponse,
  string,
  { rejectValue: string }
>("auth/loginWithGoogle", async (credential, { rejectWithValue }) => {
  try {
    return await authApi.googleLogin(credential);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const logout = createAsyncThunk("auth/logout", async () => {
  try {
    await authApi.logout();
  } catch {
    /* the local state is cleared anyway */
  }
});

function applySession(state: AuthState, payload: AuthResponse) {
  state.user = payload.user;
  state.accessToken = payload.accessToken;
  state.status = "authenticated";
}

function clearSession(state: AuthState) {
  state.user = null;
  state.accessToken = null;
  state.status = "guest";
}

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    sessionRefreshed(state, action: PayloadAction<AuthResponse>) {
      applySession(state, action.payload);
    },
    sessionEnded(state) {
      clearSession(state);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.fulfilled, (state, action) =>
        applySession(state, action.payload)
      )
      .addCase(restoreSession.rejected, (state) => {
        if (state.status === "loading") state.status = "guest";
      })
      .addCase(loginAdmin.fulfilled, (state, action) => 
        applySession(state, action.payload)
      )
      .addCase(loginWithGoogle.fulfilled, (state, action) => 
        applySession(state, action.payload)
      )
      .addCase(logout.fulfilled, (state) => clearSession(state));
  },
});

export const { sessionRefreshed, sessionEnded } = authSlice.actions;
export default authSlice.reducer;