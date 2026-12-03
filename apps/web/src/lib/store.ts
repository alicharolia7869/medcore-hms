import { useEffect } from 'react';
import { toast } from 'sonner';
import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { create } from 'zustand';

export const API_URL =
  process.env.NEXT_PUBLIC_API_BASE ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000/api/v1';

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
  hospital?: { name?: string; code?: string; currency?: string } | null;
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

export const useAuthStore = create<AuthStore>((set) => ({
  accessToken: null,
  user: null,
  bootstrapped: false,
  refreshAccessToken: async () => {
    if (!refreshInFlight) {
      refreshInFlight = axios
        .post<{ user?: AuthUser; accessToken?: string }>(`${API_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 8000 })
        .then((res) => {
          set({ accessToken: res.data.accessToken ?? null, user: res.data.user ?? null });
          return res.data.accessToken ?? null;
        })
        .catch(() => {
          set({ accessToken: null, user: null });
          return null;
        })
        .finally(() => {
          refreshInFlight = null;
          set({ bootstrapped: true });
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
  withCredentials: true,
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
    const url = original?.url || '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/register');
    if (error.response?.status === 401 && !original?.__retried && !isAuthEndpoint) {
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

export function extractApiError(error: any, fallback = 'Something went wrong. Please try again.'): string {
  const raw = error?.response?.data?.message || error?.response?.data?.error || error?.message;
  if (Array.isArray(raw)) return raw.join(', ');
  if (typeof raw === 'string' && raw.trim()) return raw;
  return fallback;
}

/** Fetch helper that throws plain Error objects and surfaces failures as toasts. */
export async function apiCall<T = any>(
  fn: () => Promise<T>,
  { silent = false }: { silent?: boolean } = {},
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    if (!silent) {
      toast.error(extractApiError(error));
    }
    throw error;
  }
}

export function useBootstrapped() {
  const { bootstrapped, accessToken, user } = useAuthStore();
  useEffect(() => {
    if (!bootstrapped) void useAuthStore.getState().refreshAccessToken();
  }, [bootstrapped]);
  return { accessToken, user, bootstrapped, pending: !bootstrapped };
}
