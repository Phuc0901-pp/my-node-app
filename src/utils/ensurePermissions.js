import * as ImagePicker from 'expo-image-picker';

export async function ensureMediaPermissions() {
  try {
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (cam.status !== 'granted') throw new Error('Không có quyền Camera');
    if (lib.status !== 'granted') throw new Error('Không có quyền Thư viện');
    return true;
  } catch (e) {
    throw e;
  }
}
