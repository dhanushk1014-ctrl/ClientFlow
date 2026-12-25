import axios, { AxiosError } from 'axios';
import type { ApiErrorBody } from '../types';

const TOKEN_KEY = 'clientflow_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Called by AuthProvider so an expired session sends the user back to the login page.
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

api.interceptors.response.use(
  (r) => r,
  (error: AxiosError<ApiErrorBody>) => {
    const isLogin = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isLogin) {
      tokenStore.clear();
      onUnauthorized?.();
    }
    return Promise.reject(error);
  }
);

/** Turn any thrown error into a readable message for toasts / forms. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = err as AxiosError<ApiErrorBody>;
  if (e?.response?.data?.message) return e.response.data.message;
  if (e?.code === 'ERR_NETWORK') return 'Cannot reach the server. Check that the backend is running.';
  if (e?.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const errorBody = (err: unknown) => (err as AxiosError<ApiErrorBody>)?.response?.data;

/** Download a file from an authenticated endpoint (documents, CSV and PDF reports). */
export async function downloadFile(url: string, params: Record<string, unknown> = {}, fallbackName = 'download') {
  const res = await api.get(url, { params, responseType: 'blob' });
  const disposition: string = res.headers['content-disposition'] || '';
  let filename = fallbackName;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  if (star) filename = decodeURIComponent(star[1]);
  else if (plain) filename = decodeURIComponent(plain[1]);

  const blobUrl = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

/** Drop empty filter values before sending them as query params. */
export const cleanParams = (p: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false));
