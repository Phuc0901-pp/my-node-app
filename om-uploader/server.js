require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { Client } = require('minio');
const path = require('path');

const app = express();

/* ---------- CORS (toàn cục + preflight) ---------- */
const ALLOW_ORIGIN = process.env.CORS_ORIGIN || '*';
app.use(cors({ origin: ALLOW_ORIGIN }));
app.use(express.json());
// Tự xử lý preflight OPTIONS mà không đăng ký route '*' (tránh path-to-regexp)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', ALLOW_ORIGIN);
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-requested-with');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const upload = multer({ storage: multer.memoryStorage() });

/* ---------- MinIO ---------- */
const minio = new Client({
  endPoint: process.env.MINIO_ENDPT || '127.0.0.1',
  port: parseInt(process.env.MINIO_PORT || '9000', 10),
  useSSL: (process.env.MINIO_USE_SSL || 'false') === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY,
  secretKey: process.env.MINIO_SECRET_KEY,
});
const BUCKET = process.env.MINIO_BUCKET || 'dev';

async function ensureBucket() {
  try {
    const exists = await minio.bucketExists(BUCKET);
    if (!exists) {
      await minio.makeBucket(BUCKET, 'us-east-1');
      console.log('[uploader] created bucket:', BUCKET);
    }
  } catch (e) {
    console.error('[uploader] bucket check/create error:', e);
  }
}
ensureBucket();

/* ---------- Utils ---------- */
function sanitizeSeg(seg) {
  return String(seg || '')
    .replace(/[\\]/g, '/')
    .replace(/\.\./g, '')
    .replace(/\/\/+/g, '/')
    .replace(/[?"<>:*|]/g, '_')
    .trim();
}
function guessContentType(key, fallback = 'application/octet-stream') {
  const ext = (path.extname(key || '').toLowerCase() || '').replace('.', '');
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png')  return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif')  return 'image/gif';
  if (ext === 'mp4')  return 'video/mp4';
  if (ext === 'mov')  return 'video/quicktime';
  if (ext === 'pdf')  return 'application/pdf';
  return fallback;
}

/* ---------- Routes ---------- */
app.get('/', (_req, res) => res.json({ ok: true, bucket: BUCKET }));

// Upload 1 file: ưu tiên objectName (ghi đè), nếu không có → prefix/yyyy/mm/dd/<ts>-<filename>
app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: "Missing 'image' file" });

    const { originalname, mimetype, buffer } = req.file;
    const filenameRaw = req.body.filename || originalname || `file-${Date.now()}.bin`;
    const filename = sanitizeSeg(filenameRaw);
    const contentType = (req.body.contentType || mimetype || 'application/octet-stream');

    let objectName = req.body.objectName ? sanitizeSeg(req.body.objectName).replace(/^\//, '') : null;
    if (!objectName) {
      const prefix = sanitizeSeg(req.body.prefix || '').replace(/^\//, '').replace(/\/$/, '');
      const d = new Date();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const ts = Date.now();
      objectName = [prefix, `${yyyy}/${mm}/${dd}`, `${ts}-${filename}`].filter(Boolean).join('/');
    }

    await minio.putObject(BUCKET, objectName, buffer, { 'Content-Type': contentType });

    res.json({ ok: true, key: objectName, proxyUrl: `/file/${encodeURIComponent(objectName)}` });
  } catch (e) {
    console.error('[uploader] /upload error:', e);
    res.status(500).json({ ok: false, error: e.message || 'Upload failed' });
  }
});

// Kiểm tra object tồn tại (dùng RegExp thay vì pattern có wildcard)
app.get(/^\/exists\/(.+)$/, async (req, res) => {
  try {
    const key = decodeURIComponent(req.params[0]);
    await minio.statObject(BUCKET, key);
    return res.json({ ok: true, exists: true, key });
  } catch (e) {
    if (e.code === 'NoSuchKey' || e.code === 'NotFound') {
      return res.json({ ok: true, exists: false });
    }
    console.error('[uploader] /exists error:', e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Proxy stream: /file/<full key> (dùng RegExp để bắt trọn key có '/')
app.get(/^\/file\/(.+)$/, async (req, res) => {
  try {
    const key = decodeURIComponent(req.params[0]);
    const stream = await minio.getObject(BUCKET, key);
    res.setHeader('Content-Type', guessContentType(key));
    res.setHeader('Cache-Control', 'public, max-age=60');
    stream.on('error', (err) => {
      if (err.code !== 'NoSuchKey') console.error('[uploader] stream error', err);
      if (!res.headersSent) res.status(404).end('not found');
    });
    stream.pipe(res);
  } catch (e) {
    if (e.code !== 'NoSuchKey') console.error('[uploader] /file error:', e);
    if (!res.headersSent) res.status(404).end('not found');
  }
});

/* ---------- Start ---------- */
const PORT = parseInt(process.env.PORT || '3000', 10);
app.listen(PORT, () =>
  console.log(`Uploader running at http://0.0.0.0:${PORT} (bucket=${BUCKET})`)
);
