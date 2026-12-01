import { useEffect } from 'react';
import { toast } from 'sonner';
import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { create } from 'zustand';

export const API_URL = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:4000/api/v1';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  hospitalId: string | null;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  emailVerified: boolean;
  patientId: string | null;
  doctorId: string | null;
  hospital?: { name?: string; code?: string } | null;
}

interface AuthStore {
  accessToken: string | null;
  user: AuthUser | null;
  bootstrapped: boolean;
  refreshAccessToken: () => Promise<string | null>;
  setTokens: (accessToken: string | null, user: AuthUser | null) => void;
  clearAuth: () => void;
}

let refreshInFlight: Promise<string | null> | null = null;

export const useAuthStore = create<AuthStore>((set, get) => ({
  accessToken: null,
  user: null,
  bootstrapped: false,
  refreshAccessToken: async () => {
    const hasCookie =
      typeof document !== 'undefined' &&
      document.cookie.split(';').some((c) => c.split('=')[0].trim() === 'medcore_rt');
    if (!hasCookie) {
      set({ bootstrapped: true });
      return null;
    }
    if (!refreshInFlight) {
      refreshInFlight = axios
        .post<{ user?: AuthUser; accessToken?: string }>(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
        .then((res) => {
          set({ accessToken: res.data.accessToken ?? null, user: res.data.user ?? null });
          return res.data.accessToken ?? null;
        })
        .catch(() => null)
        .finally(() => {
          refreshInFlight = null;
          set((state) => (state.bootstrapped ? state : { ...state, bootstrapped: true }));
        });
    }
    return refreshInFlight;
  },
  setTokens: (accessToken, user) => set({ accessToken, user, bootstrapped: true }),
  clearAuth: () => set({ accessToken: null, user: null, bootstrapped: true }),
}));

export const api = axios.create({
  baseURL: API_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const { accessToken } = useAuthStore.getState();
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as AxiosRequestConfig & { __retried?: boolean };
    if (error.response?.status === 401 && !original.__retried) {
      original.__retried = true;
      await useAuthStore.getState().refreshAccessToken();
      const token = useAuthStore.getState().accessToken;
      if (token) {
        original.headers = original.headers ?? {};
      original.headers.Authorization = `Bearer ${token}`;
        return api.request(original);
      }
    }
    throw error;
  },
);

/** Fetch helper that throws plain Error objects and surfaces failures as toasts. */
export async function apiCall<T = any>(
  fn: () => Promise<T>,
  { silent = false }: { silent?: boolean } = {},
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    if (!silent) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'Something went wrong. Please try again.';
      toast.error(String(message));
    }
    throw error;
  }
}

export function useBootstrapped() {
  const { bootstrapped, accessToken, user } = useAuthStore();
  const pending = !bootstrapped;
  useEffect(() => {
    if (pending) void useAuthStore.getState().refreshAccessToken();
  }, [pending]);
  return { accessToken, user, pending: pending || !user };
}
