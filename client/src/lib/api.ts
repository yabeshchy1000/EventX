import axios, { type InternalAxiosRequestConfig } from "axios";
import type { AuthResponse } from "../types/auth";

const baseURL = import.meta.env.VITE_API_URL as string;
const SESSION_FLAG = "eventx_has_session";

// Only a "was logged in" flag, NOT a token. Avoids a useless 401 for new visitors.
export const sessionFlag = {
  has() {
    try {
      return localStorage.getItem(SESSION_FLAG) === "1";
    } catch {
      return false;
    }
  },
  set() {
    try {
      localStorage.setItem(SESSION_FLAG, "1");
    } catch {
      /* ignore */
    }
  },
  clear() {
    try {
      localStorage.removeItem(SESSION_FLAG);
    } catch {
      /* ignore */
    }
  },
};

interface Handlers {
  getToken: () => string | null;
  onRefreshed: (data: AuthResponse) => void;
  onAuthFailed: () => void;
}

let handlers: Handlers = {
  getToken: () => null,
  onRefreshed: () => {},
  onAuthFailed: () => {},
};

export function configureApi(h: Handlers) {
  handlers = h;
}

// 'api' -> attaches the access token + auto-refresh on 401, (for normal API requests)
export const api = axios.create({ baseURL, withCredentials: true });
// 'plain' -> auth endpoints, no interceptors (avoids loops), (for authentication requests)
const plain = axios.create({ baseURL, withCredentials: true });

api.interceptors.request.use((config) => {
  const token = handlers.getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Only ONE refresh request at a time (important with React StrictMode)
let refreshPromise: Promise<AuthResponse> | null = null;

// This function tries to get a new access token from the backend.
export function refreshSession(): Promise<AuthResponse> {
  if (!refreshPromise) {
    refreshPromise = plain
      .post<AuthResponse>("/auth/refresh")
      .then((res) => {
        sessionFlag.set();
        handlers.onRefreshed(res.data);
        return res.data;
      })
      .catch((error) => {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          sessionFlag.clear();
        }
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const original = error.config as RetryConfig | undefined;

      if (
        error.response?.status === 401 &&
        original &&
        !original._retry 
      ) {
        original._retry = true;
        try {
          const { accessToken } = await refreshSession();
          original.headers.Authorization = `Bearer ${accessToken}`;
          return api(original);
        } catch {
          handlers.onAuthFailed();
        }
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorCode(error: unknown):string | undefined {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { code?: string } | undefined;
    return data?.code;
  }
  return undefined;
}

const PENDING_EMAIL = "eventx_pending_email";

// the email waiting for verification (survives a page refresh)
export const pendingEmail = {
  get() {
    try {
      return sessionStorage.getItem(PENDING_EMAIL);
    } catch {
      return null;
    }
  },
  set(email: string) {
    try {
      sessionStorage.setItem(PENDING_EMAIL, email);
    } catch {
      /* ignore */
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(PENDING_EMAIL);
    } catch {
      /* ignore */
    }
  },
};

export const authApi = {
  async adminLogin(email: string, password: string) {
    const res = await plain.post<AuthResponse>("/auth/admin/login", {
      email,
      password,
    });
    sessionFlag.set();
    return res.data;
  },

  async customerLogin(email: string, password: string) {
    const res = await plain.post<AuthResponse>("/auth/login", {
      email,
      password,
    });
    sessionFlag.set();
    return res.data;
  },

  async register(name: string, email: string, password: string) {
    const res = await await plain.post<{ message: string; email: string }>(
      "/auth/register",
      { name, email, password }
    );
    return res.data;
  },

  async verifyEmail(email: string, code: string) {
    const res = await plain.post<AuthResponse>("/auth/verify-email", {
      email,
      code,
    });
    sessionFlag.set();
    return res.data;
  },

  async resendCode(email: string) {
    const res = await plain.post<{ message: string }>("/auth/resend-code", {
      email,
    });
    return res.data;
  },

  async googleLogin(credential: string) {
    const res = await plain.post<AuthResponse>("/auth/google", { credential });
    sessionFlag.set();
    return res.data;
  },

  async logout() {
    try {
      await plain.post("/auth/logout");
    } finally {
      sessionFlag.clear();
    }
  },
};

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    if (!error.response) return "Cannot reach the server. Please try again.";
  }
  return "Something went wrong. Please try again.";
}