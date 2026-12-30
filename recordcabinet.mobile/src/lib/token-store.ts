import * as SecureStore from 'expo-secure-store';

// Only the refresh token is kept, encrypted by the phone. Access tokens stay in memory.
const KEY = 'refresh-token';

export const load = () => SecureStore.getItemAsync(KEY);
export const save = (token: string) => SecureStore.setItemAsync(KEY, token);
export const clear = () => SecureStore.deleteItemAsync(KEY);
