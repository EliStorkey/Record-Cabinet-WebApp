import * as SecureStore from 'expo-secure-store';

/** Small choices kept on this phone. */
type Key = 'reminder-day' | 'listening-pick';

export const load = (key: Key) => SecureStore.getItemAsync(key).catch(() => null);
export const save = (key: Key, value: string) => SecureStore.setItemAsync(key, value).catch(() => {});
export const clear = (key: Key) => SecureStore.deleteItemAsync(key).catch(() => {});
