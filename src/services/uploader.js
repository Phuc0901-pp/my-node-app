// src/services/uploader.js
import { UPLOADER_BASE } from '../config';

/** Build slug an toàn cho path/file */
export function slug(s='') {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s\-./]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s/g, '_');
}

/** dd_MM_yyyy (vd: 12_05_2026) */
export function dateLabel(d=new Date()){
  const dd = String(d.getDate()).padStart(2,'0');
  const mm = String(d.getMonth()+1).padStart(2,'0');
  const yyyy = d.getFullYear();
  return `${dd}_${mm}_${yyyy}`;
}

/** STT + IDCODE + IDPROJECT + IDPROCESS + IDWORK + TEAM + ext */
export function buildFileName(index, ext, meta){
  const stt = String(index).padStart(2,'0');
  const idCode   = slug(meta?.idCode || 'NA');
  const idProject= slug(meta?.projectId || 'NA');
  const idProcess= slug(meta?.processId || meta?.processName || 'NA');
  const idWork   = slug(meta?.workId || meta?.workName || 'NA');
  const team     = slug(meta?.team || 'TEAM');
  return `${stt}+${idCode}+${idProject}+${idProcess}+${idWork}+${team}.${ext || 'jpg'}`;
}

/** UPLOAD 1 file → MinIO */
export async function uploadOne({ fileUri, filename, prefix }) {
  const form = new FormData();
  form.append('image', { uri: fileUri, name: filename, type: 'application/octet-stream' });
  form.append('filename', filename);
  form.append('prefix', prefix);

  const res = await fetch(`${UPLOADER_BASE}/upload`, { method: 'POST', body: form });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch {}
  if (!res.ok || !json?.ok) throw new Error(`Uploader lỗi: ${res.status} - ${text}`);
  return { key: json.key, proxyUrl: `${UPLOADER_BASE}${json.proxyUrl}` };
}

/** UPLOAD theo objectName cố định */
export async function uploadWithObjectName({ fileUri, filename, objectName, contentType='application/octet-stream' }) {
  const form = new FormData();
  form.append('image', { uri:fileUri, name:filename, type:contentType });
  form.append('filename', filename);
  form.append('objectName', objectName);
  form.append('contentType', contentType);
  const res = await fetch(`${UPLOADER_BASE}/upload`, { method:'POST', body:form });
  const text = await res.text(); const json = JSON.parse(text);
  if (!res.ok || !json?.ok) throw new Error(text);
  return { key: json.key, proxyUrl: `${UPLOADER_BASE}${json.proxyUrl}` };
}

/** Upload nhiều hình/video cho task */
export async function uploadBatch({ files, prefix, meta }) {
  const out = [];
  let i = 1;
  for (const f of files) {
    const ext = (f.ext || f.name?.split('.').pop() || 'jpg').toLowerCase();
    // Ưu tiên customName → name → buildFileName
    const filename = f.customName || f.name || buildFileName(i++, ext, meta || {});
    const { key, proxyUrl } = await uploadOne({ fileUri: f.localUri || f.uri, filename, prefix });
    out.push({ key, proxyUrl, name: filename });
  }
  return out;
}
