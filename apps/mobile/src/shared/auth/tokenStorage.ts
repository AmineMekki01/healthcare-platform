import { Platform } from 'react-native';

import * as SecureStore from 'expo-secure-store';

import { storage } from '@/lib/storage';

const ACCESS_TOKEN_KEY = 'auth.accessToken';
const REFRESH_TOKEN_KEY = 'auth.refreshToken';

const useFallbackStorage = Platform.OS === 'web';

const getItem = async (key: string): Promise<string | null> => {
  if (useFallbackStorage) {
    return storage.getItem(key);
  }

  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return storage.getItem(key);
  }
};

const setItem = async (key: string, value: string | null): Promise<void> => {
  if (useFallbackStorage) {
    if (value === null) {
      await storage.removeItem(key);
      return;
    }
    await storage.setItem(key, value);
    return;
  }

  try {
    if (value === null) {
      await SecureStore.deleteItemAsync(key);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    if (value === null) {
      await storage.removeItem(key);
      return;
    }
    await storage.setItem(key, value);
  }
};

export const tokenStorage = {
  async getAccessToken(): Promise<string | null> {
    return getItem(ACCESS_TOKEN_KEY);
  },
  async setAccessToken(token: string | null): Promise<void> {
    await setItem(ACCESS_TOKEN_KEY, token);
  },
  async getRefreshToken(): Promise<string | null> {
    return getItem(REFRESH_TOKEN_KEY);
  },
  async setRefreshToken(token: string | null): Promise<void> {
    await setItem(REFRESH_TOKEN_KEY, token);
  },
  async clear(): Promise<void> {
    await setItem(ACCESS_TOKEN_KEY, null);
    await setItem(REFRESH_TOKEN_KEY, null);
  },
};
