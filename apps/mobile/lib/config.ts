import Constants from 'expo-constants';

import { storage } from './storage';

const fromEnv = (key: string): string | undefined => {
  const extra = (Constants.expoConfig as any)?.extra;
  return (process.env as any)?.[key] ?? extra?.[key];
};

const getConfiguredApiBaseUrl = (): string => String(fromEnv('EXPO_PUBLIC_API_BASE_URL') || '').trim();

const isLoopbackHost = (hostname: string): boolean => {
  const normalized = String(hostname || '').trim().toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1';
};

const resolveWebApiBaseUrl = (configuredBaseUrl: string): string => {
  if (typeof window === 'undefined' || !window.location?.hostname) {
    return configuredBaseUrl;
  }

  if (!configuredBaseUrl) {
    return configuredBaseUrl;
  }

  try {
    const parsed = new URL(configuredBaseUrl);
    if (!isLoopbackHost(parsed.hostname)) {
      return configuredBaseUrl.replace(/\/+$/, '');
    }

    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    const port = parsed.port || '3001';
    return `${protocol}//${window.location.hostname}${port ? `:${port}` : ''}`;
  } catch {
    return configuredBaseUrl;
  }
};

export const API_BASE_URL = getConfiguredApiBaseUrl();

const isProductionEnv = (): boolean => {
  const raw = fromEnv('EXPO_PUBLIC_APP_ENV') || fromEnv('APP_ENV');
  return String(raw || '').trim().toLowerCase() === 'production';
};

const API_BASE_URL_STORAGE_KEY = 'api.baseUrl';

let apiBaseUrl = typeof window !== 'undefined' ? resolveWebApiBaseUrl(API_BASE_URL) : API_BASE_URL;

export const getApiBaseUrl = (): string => apiBaseUrl;

export const canOverrideApiBaseUrl = (): boolean => {
  const raw = fromEnv('EXPO_PUBLIC_ENABLE_API_BASE_URL_OVERRIDE') || fromEnv('ENABLE_API_BASE_URL_OVERRIDE');
  if (isProductionEnv()) return false;
  return String(raw || '').trim().toLowerCase() === 'true';
};

const normalizeApiBaseUrl = (raw: string): string => {
  const value = String(raw || '').trim();
  if (!value) throw new Error('API base URL is required');

  try {
    const url = new URL(value);
    const protocol = String(url.protocol || '').toLowerCase();
    if (protocol !== 'http:' && protocol !== 'https:') {
      throw new Error('API base URL must start with http:// or https://');
    }
    if (isProductionEnv() && protocol !== 'https:') {
      throw new Error('API base URL must use https in production');
    }
    return value.replace(/\/+$/, '');
  } catch (e: any) {
    const msg = String(e?.message || '').trim();
    if (msg) throw new Error(msg);
    throw new Error('Invalid API base URL');
  }
};

export const initApiBaseUrl = async (): Promise<void> => {
  if (isProductionEnv()) {
    const normalized = String(API_BASE_URL || '').trim().toLowerCase();
    if (!normalized || normalized.includes('localhost')) {
      throw new Error('EXPO_PUBLIC_API_BASE_URL must be set for production');
    }
  }

  if (!canOverrideApiBaseUrl()) {
    apiBaseUrl = typeof window !== 'undefined' ? resolveWebApiBaseUrl(API_BASE_URL) : API_BASE_URL;
    await storage.removeItem(API_BASE_URL_STORAGE_KEY);
    return;
  }

  const saved = await storage.getItem(API_BASE_URL_STORAGE_KEY);
  if (saved && saved.trim()) {
    try {
      apiBaseUrl = normalizeApiBaseUrl(saved);
    } catch {
      apiBaseUrl = API_BASE_URL;
      await storage.removeItem(API_BASE_URL_STORAGE_KEY);
    }
  }
};

export const persistApiBaseUrl = async (next: string): Promise<void> => {
  if (!canOverrideApiBaseUrl()) {
    throw new Error('API base URL override is disabled');
  }

  const value = normalizeApiBaseUrl(next);
  apiBaseUrl = value;
  await storage.setItem(API_BASE_URL_STORAGE_KEY, value);
};
