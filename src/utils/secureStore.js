import * as SecureStore from 'expo-secure-store';

const KEY = 'om_credentials';

export async function saveCredentials({ account, password }) {
  await SecureStore.setItemAsync(KEY, JSON.stringify({ account, password }));
}
export async function getCredentials() {
  const t = await SecureStore.getItemAsync(KEY);
  return t ? JSON.parse(t) : null;
}
export async function clearCredentials() {
  await SecureStore.deleteItemAsync(KEY);
}
