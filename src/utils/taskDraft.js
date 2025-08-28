// utils/taskDraft.js
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';

const ROOT = FileSystem.documentDirectory + 'drafts/';

const safe = (s) => String(s || '').replace(/[^a-zA-Z0-9_-]/g, '_');

export const makeProjectDraftKey = (projectId) => {
  const key = `proj_${safe(projectId)}`;
  return safe(key);
};

async function ensureDir(dir) {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
}

async function readJson(path) {
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists) return {};
  try {
    const txt = await FileSystem.readAsStringAsync(path);
    return JSON.parse(txt || '{}');
  } catch { return {}; }
}

async function writeJson(path, obj) {
  const dir = path.split('/').slice(0, -1).join('/') + '/';
  await ensureDir(dir);
  await FileSystem.writeAsStringAsync(path, JSON.stringify(obj || {}));
}

/** ===== Public API ===== */

export async function loadDraft(key) {
  const k = safe(key);
  const jsonPath = ROOT + k + '/draft.json';
  await ensureDir(ROOT + k + '/');
  return readJson(jsonPath);
}

export async function saveDraft(key, data) {
  const k = safe(key);
  const jsonPath = ROOT + k + '/draft.json';
  await writeJson(jsonPath, data || {});
}

export async function clearDraft(key) {
  const k = safe(key);
  const dir = ROOT + k + '/';
  const info = await FileSystem.getInfoAsync(dir);
  if (info.exists) await FileSystem.deleteAsync(dir, { idempotent: true });
}

/**
 * Thêm asset tối ưu (nén + thumbnail) vào 1 section
 * file: { uri, fileName?, type? ('image'|'video') }
 * return: entry { localUri, thumbUri, name, type }
 */
export async function addAsset(key, section, file) {
  const k = safe(key);
  const sec = safe(section || 'misc');
  const dir = ROOT + k + '/' + sec + '/';
  await ensureDir(dir);

  let isVideo = file.type === 'video' || String(file.fileName || '').toLowerCase().endsWith('.mp4');
  let localUri = file.uri;
  let thumbUri = null;
  let name = file.fileName || (file.uri.split('/').pop() || 'media');

  if (!isVideo) {
    // 1) ảnh hi-res (<=1600px)
    const hi = await ImageManipulator.manipulateAsync(
      file.uri,
      [{ resize: { width: 1280 } }],
      { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }
    );
    // 2) thumbnail (<=320px)
    const th = await ImageManipulator.manipulateAsync(
      file.uri,
      [{ resize: { width: 320 } }],
      { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }
    );

    const hiPath = `${dir}${Date.now()}_${Math.random().toString(36).slice(2,8)}.jpg`;
    const thPath = `${dir}${Date.now()}_${Math.random().toString(36).slice(2,8)}_th.jpg`;

    await FileSystem.copyAsync({ from: hi.uri, to: hiPath });
    await FileSystem.copyAsync({ from: th.uri, to: thPath });

    localUri = hiPath;
    thumbUri = thPath;
    name = name.replace(/\.[^.]+$/, '') + '.jpg';
  } else {
    const mp4Path = `${dir}${Date.now()}_${Math.random().toString(36).slice(2,8)}.mp4`;
    await FileSystem.copyAsync({ from: file.uri, to: mp4Path });
    localUri = mp4Path;
  }

  // update draft (không reload toàn bộ từ ổ đĩa nếu đã có)
  const jsonPath = ROOT + k + '/draft.json';
  await ensureDir(ROOT + k + '/');
  const draft = await readJson(jsonPath);
  const arr = Array.isArray(draft[sec]) ? draft[sec] : [];

  const entry = {
    localUri,
    thumbUri: thumbUri || null,
    proxyUrl: localUri, // để code cũ dùng được
    name,
    type: isVideo ? 'video' : 'image',
  };

  arr.push(entry);
  draft[sec] = arr;
  await writeJson(jsonPath, draft);
  return entry;
}
