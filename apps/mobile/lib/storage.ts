import AsyncStorage from '@react-native-async-storage/async-storage';

export type StorageValue = string | null;

export const storage = {
  async getItem(key: string): Promise<StorageValue> {
    return AsyncStorage.getItem(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },
};
