/**
 * Centralized API Client for Hestiiya Admin Dashboard
 * Connects directly to Hestiiya Modular Backend
 */

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

let isRefreshing = false;
// Queue both resolve & reject so waiting requests never hang if token refresh fails
let refreshSubscribers: Array<{
  resolve: (newToken: string) => void;
  reject: (err: Error) => void;
}> = [];

const DEFAULT_TIMEOUT_MS = 25_000;
const REFRESH_BUFFER_MS = 2 * 60 * 1000; // Silently refresh when < 2 min remain

interface CacheEntry<T = any> {
  data: T;
  expiresAt: number;
}

const GET_CACHE_TTL_MS = 20_000;
const MAX_CACHE_ENTRIES = 80;
const getResponseCache = new Map<string, CacheEntry>();
const inflightGetRequests = new Map<string, Promise<any>>();

const NO_CACHE_PREFIXES = ['/admin/auth/', '/staff/auth/', '/notifications', '/dashboard/live'];

function shouldCacheGet(endpoint: string, options?: RequestInit): boolean {
  if (options?.cache === 'no-store') return false;
  return !NO_CACHE_PREFIXES.some((prefix) => endpoint.startsWith(prefix));
}

export function invalidateApiCache(prefix?: string) {
  if (!prefix) {
    getResponseCache.clear();
    return;
  }
  for (const key of getResponseCache.keys()) {
    if (key.includes(prefix)) {
      getResponseCache.delete(key);
    }
  }
}

function onTokenRefreshed(newToken: string) {
  refreshSubscribers.forEach(({ resolve }) => resolve(newToken));
  refreshSubscribers = [];
}

function onTokenRefreshFailed(err: Error) {
  refreshSubscribers.forEach(({ reject }) => reject(err));
  refreshSubscribers = [];
}

function addRefreshSubscriber(resolve: (newToken: string) => void, reject: (err: Error) => void) {
  refreshSubscribers.push({ resolve, reject });
}

/**
 * Safely decodes the JWT `exp` claim (in ms) on the client without verifying signature.
 * Used purely for proactive silent token refresh before a 401 happens.
 */
export function getTokenExpiryMs(token: string | null): number | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64));
    return typeof json?.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenValid(token: string | null, bufferMs = 0): boolean {
  const expMs = getTokenExpiryMs(token);
  if (!expMs) return false;
  return expMs - bufferMs > Date.now();
}

export function isTokenExpiringSoon(token: string | null, bufferMs = REFRESH_BUFFER_MS): boolean {
  const expMs = getTokenExpiryMs(token);
  if (!expMs) return false;
  return expMs - Date.now() <= bufferMs;
}

export const AUTH_STORAGE_KEYS = {
  TOKEN: 'hestiia_admin_token',
  REFRESH_TOKEN: 'hestiia_admin_refresh_token',
  USER: 'hestiia_admin_user',
} as const;

export function saveAuthSession(payload: { token: string; refreshToken?: string; user?: unknown }) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(AUTH_STORAGE_KEYS.TOKEN, payload.token);
  if (payload.refreshToken) {
    localStorage.setItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN, payload.refreshToken);
  }
  if (payload.user !== undefined) {
    localStorage.setItem(AUTH_STORAGE_KEYS.USER, JSON.stringify(payload.user));
  }
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(AUTH_STORAGE_KEYS.TOKEN);
  localStorage.removeItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(AUTH_STORAGE_KEYS.USER);
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(AUTH_STORAGE_KEYS.TOKEN);
}

export function getCachedAuthUser<T = any>(): T | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(AUTH_STORAGE_KEYS.USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function isStaffRole(role?: string): boolean {
  const upper = (role || '').toUpperCase().trim();
  return upper === 'STAFF' || upper === 'MANAGER';
}

export function isManagerRole(role?: string): boolean {
  return isStaffRole(role);
}

/**
 * Maps internal/legacy role strings to user-facing display labels:
 * - 'ADMIN' | 'OWNER' | 'SUPERADMIN' -> 'Owner'
 * - 'STAFF' | 'MANAGER'              -> 'Manager'
 */
export function getRoleDisplayLabel(role?: string): 'Owner' | 'Manager' {
  return isManagerRole(role) ? 'Manager' : 'Owner';
}

function normalizeNetworkError(err: any): ApiError {
  if (err instanceof ApiError) return err;
  const name = err?.name || '';
  const rawMsg = String(err?.message || '').toLowerCase();
  if (name === 'TimeoutError' || name === 'AbortError' || rawMsg.includes('timed out') || rawMsg.includes('aborted')) {
    return new ApiError(
      'Server is taking longer than expected to respond. Please try again in a few seconds.',
      408
    );
  }
  if (rawMsg.includes('failed to fetch') || rawMsg.includes('networkerror')) {
    return new ApiError(
      'Unable to reach the server. Please check your internet connection and try again.',
      0
    );
  }
  return new ApiError(err?.message || 'Something went wrong. Please try again.', 0);
}

/**
 * Single-flight refresh token helper shared by proactive refresh, /login auto-restore, and 401 retry.
 */
export async function refreshAuthToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = localStorage.getItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN);
  if (!refreshToken) return null;

  if (isRefreshing) {
    return new Promise<string>((resolve, reject) => {
      addRefreshSubscriber(resolve, reject);
    });
  }

  isRefreshing = true;
  const baseURL = process.env.NEXT_PUBLIC_API_URL || '/api';
  const cachedUser = getCachedAuthUser<{ role?: string }>();
  const refreshEndpoint = isManagerRole(cachedUser?.role)
    ? '/staff/auth/refresh'
    : '/admin/auth/refresh';

  try {
    const refreshRes = await fetch(`${baseURL}${refreshEndpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal:
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
          : undefined,
    });

    const refreshData = await refreshRes.json().catch(() => ({}));
    if (refreshRes.ok && (refreshData.accessToken || refreshData.token)) {
      const newAccessToken: string = refreshData.accessToken || refreshData.token;
      saveAuthSession({
        token: newAccessToken,
        refreshToken: refreshData.refreshToken,
        user: refreshData.user,
      });
      isRefreshing = false;
      onTokenRefreshed(newAccessToken);
      return newAccessToken;
    }
    throw new ApiError('Your session has expired. Please sign in again.', 401);
  } catch (err: any) {
    const apiErr = normalizeNetworkError(err);
    isRefreshing = false;
    onTokenRefreshFailed(apiErr);
    throw apiErr;
  }
}

export class ApiClient {
  private static baseURL = process.env.NEXT_PUBLIC_API_URL || '/api';

  public static async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const isAuthRoute =
      endpoint.includes('/auth/login') ||
      endpoint.includes('/auth/refresh') ||
      endpoint.includes('/auth/forgot-password') ||
      endpoint.includes('/auth/reset-password') ||
      endpoint.includes('/auth/verify-otp') ||
      endpoint.includes('/auth/resend-otp');

    let token = getAuthToken();

    // Proactive silent refresh before sending request if access token is expired or <2m left
    if (!isAuthRoute && token && isTokenExpiringSoon(token) && typeof window !== 'undefined') {
      const hasRefreshToken = Boolean(localStorage.getItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN));
      if (hasRefreshToken) {
        try {
          const freshToken = await refreshAuthToken();
          if (freshToken) token = freshToken;
        } catch {
          // Fall through; if token is fully expired the server 401 handler below will redirect cleanly
        }
      }
    }

    const headers = new Headers(options.headers || {});

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const method = (options.method || 'GET').toUpperCase();
    const isGet = method === 'GET';
    const cacheKey = isGet ? `${token || 'anon'}:${endpoint}` : '';

    if (isGet) {
      if (shouldCacheGet(endpoint, options)) {
        const cached = getResponseCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          return cached.data as T;
        }
        if (cached) {
          getResponseCache.delete(cacheKey);
        }
      }

      const existingInflight = inflightGetRequests.get(cacheKey);
      if (existingInflight) {
        return existingInflight as Promise<T>;
      }
    } else {
      // Any mutation invalidates cached GET responses so subsequent reads are fresh
      getResponseCache.clear();
    }

    const url = `${this.baseURL}${endpoint}`;

    const executeRequest = async (): Promise<T> => {
      try {
        const res = await fetch(url, {
          ...options,
          headers,
          signal:
            options.signal ||
            (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
              : undefined),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          // Handle 401 Unauthorized for protected endpoints via single-flight refreshAuthToken()
          if (res.status === 401 && !isAuthRoute && typeof window !== 'undefined') {
            const refreshToken = localStorage.getItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN);

            if (refreshToken) {
              try {
                const newAccessToken = await refreshAuthToken();
                if (!newAccessToken) {
                  throw new ApiError('Your session has expired. Please sign in again.', 401);
                }
                headers.set('Authorization', `Bearer ${newAccessToken}`);
                const retryRes = await fetch(url, {
                  ...options,
                  headers,
                  signal:
                    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
                      ? AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
                      : undefined,
                });
                const retryData = await retryRes.json().catch(() => ({}));
                if (!retryRes.ok) {
                  throw new ApiError(
                    retryData.message || `Request failed with status ${retryRes.status}`,
                    retryRes.status,
                    retryData
                  );
                }
                return retryData as T;
              } catch (refreshErr: any) {
                // Only clear session & redirect if the backend explicitly rejected the refresh token with 401
                if (refreshErr?.status === 401) {
                  clearAuthSession();
                  if (!window.location.pathname.includes('/login')) {
                    window.location.href = '/login?expired=true';
                  }
                }
                throw refreshErr instanceof ApiError
                  ? refreshErr
                  : new ApiError('Your session has expired. Please sign in again.', 401);
              }
            } else {
              // No refresh token available
              clearAuthSession();
              if (!window.location.pathname.includes('/login')) {
                window.location.href = '/login?expired=true';
              }
            }
          }

          throw new ApiError(data.message || `Request failed with status ${res.status}`, res.status, data);
        }

        if (isGet && shouldCacheGet(endpoint, options)) {
          if (getResponseCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = getResponseCache.keys().next().value;
            if (oldestKey) getResponseCache.delete(oldestKey);
          }
          getResponseCache.set(cacheKey, {
            data,
            expiresAt: Date.now() + GET_CACHE_TTL_MS,
          });
        }

        return data as T;
      } catch (err: any) {
        throw normalizeNetworkError(err);
      } finally {
        if (isGet) {
          inflightGetRequests.delete(cacheKey);
        }
      }
    };

    const requestPromise = executeRequest();
    if (isGet) {
      inflightGetRequests.set(cacheKey, requestPromise);
    }
    return requestPromise;
  }

  public static get<T>(endpoint: string, headers?: HeadersInit): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET', headers });
  }

  public static post<T>(endpoint: string, body?: any, headers?: HeadersInit): Promise<T> {
    const isFormData = body instanceof FormData;
    return this.request<T>(endpoint, {
      method: 'POST',
      body: isFormData ? body : JSON.stringify(body),
      headers,
    });
  }

  public static put<T>(endpoint: string, body?: any, headers?: HeadersInit): Promise<T> {
    const isFormData = body instanceof FormData;
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: isFormData ? body : JSON.stringify(body),
      headers,
    });
  }

  public static patch<T>(endpoint: string, body?: any, headers?: HeadersInit): Promise<T> {
    const isFormData = body instanceof FormData;
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: isFormData ? body : JSON.stringify(body),
      headers,
    });
  }

  public static delete<T>(endpoint: string, headers?: HeadersInit): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE', headers });
  }
}
