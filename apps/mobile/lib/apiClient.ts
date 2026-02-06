import { getApiBaseUrl } from './config';
import { tokenStorage } from '@/shared/auth/tokenStorage';

type Json = any;

const isFormDataBody = (body: RequestInit['body']): boolean => {
  if (!body) return false;

  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    return true;
  }

  const anyBody = body as any;

  if (typeof anyBody === 'object' && typeof anyBody.append === 'function') {
    const tag = Object.prototype.toString.call(anyBody);
    if (tag === '[object FormData]') return true;
    if (Array.isArray(anyBody._parts)) return true;
  }

  return false;
};

const fetchSafe = async (url: string, init: RequestInit): Promise<Response> => {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error(`Failed to fetch (${getApiBaseUrl()})`);
  }
};

const joinUrl = (base: string, path: string) => {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const b = base.endsWith('/') ? base.slice(0, -1) : base;
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${b}${p}`;
};

const parseResponse = async (res: Response): Promise<Json> => {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let refreshInFlight: Promise<string | null> | null = null;
let onAuthInvalid: null | (() => void | Promise<void>) = null;

export const setOnAuthInvalid = (handler: null | (() => void | Promise<void>)) => {
  onAuthInvalid = handler;
};

const notifyAuthInvalid = async () => {
  if (!onAuthInvalid) return;
  try {
    await onAuthInvalid();
  } catch {
  }
};

export const refreshAccessToken = async (): Promise<string | null> => {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = await tokenStorage.getRefreshToken();
    if (!refreshToken) return null;

    const res = await fetchSafe(joinUrl(getApiBaseUrl(), '/api/v1/refresh-token'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${refreshToken}`,
      },
    });

    const data = await parseResponse(res);

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        await tokenStorage.clear();
        await notifyAuthInvalid();
      }
      return null;
    }

    const nextAccess = data?.accessToken ?? null;
    const nextRefresh = data?.refreshToken ?? null;

    await tokenStorage.setAccessToken(nextAccess);
    if (nextRefresh) {
      await tokenStorage.setRefreshToken(nextRefresh);
    }

    return nextAccess;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
};

export const apiFetch = async (path: string, init: RequestInit = {}): Promise<Json> => {
  const headers = new Headers(init.headers || undefined);
  const bodyIsFormData = isFormDataBody(init.body);

  if (!headers.has('Content-Type') && !bodyIsFormData) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetchSafe(joinUrl(getApiBaseUrl(), path), {
    ...init,
    headers: {
      ...(Object.fromEntries(headers.entries()) as any),
    },
  });

  const data = await parseResponse(res);
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, data);
  }
  return data;
};

export const apiFetchAuth = async (path: string, init: RequestInit = {}): Promise<Json> => {
  let accessToken = await tokenStorage.getAccessToken();
  if (!accessToken) {
    accessToken = await refreshAccessToken();
  }

  if (!accessToken) {
    throw new ApiError('Not authenticated', 401, null);
  }

  const doRequest = async (token: string | null) => {
    const headers = new Headers(init.headers || undefined);
    const bodyIsFormData = isFormDataBody(init.body);

    if (!headers.has('Content-Type') && !bodyIsFormData) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetchSafe(joinUrl(getApiBaseUrl(), path), {
      ...init,
      headers: {
        ...(Object.fromEntries(headers.entries()) as any),
      },
    });

    const data = await parseResponse(res);

    if (!res.ok) {
      const msg = (data && (data.error || data.message)) || `Request failed (${res.status})`;
      throw new ApiError(msg, res.status, data);
    }

    return data;
  };

  try {
    return await doRequest(accessToken);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return doRequest(refreshed);
      }

      const refreshToken = await tokenStorage.getRefreshToken();
      if (!refreshToken) {
        await tokenStorage.clear();
        await notifyAuthInvalid();
      }
    }
    throw e;
  }
};
