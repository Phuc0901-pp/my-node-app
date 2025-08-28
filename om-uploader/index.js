require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { Client } = require('minio');

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

const minio = new Client({
  endPoint: process.env.MINIO_ENDPT,
  port: parseInt(process.env.MINIO_PORT || '9000', 10),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY,
  secretKey: process.env.MINIO_SECRET_KEY,
});
const BUCKET = process.env.MINIO_BUCKET || 'om-checkin';

async function ensureBucket() {
  try {
    const exists = await minio.bucketExists(BUCKET);
    if (!exists) await minio.makeBucket(BUCKET);
  } catch (e) { console.error('Bucket check/create error:', e); }
}
ensureBucket();

app.get('/', (req,res)=>res.json({ ok:true, bucket: BUCKET }));

app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok:false, error: "Missing 'image' file" });
    const { originalname, mimetype, buffer } = req.file;
    const filename = req.body.filename || originalname || `file-${Date.now()}.jpg`;

    const d = new Date();
    const yyyy = d.getFullYear(), mm = String(d.getMonth()+1).padStart(2,'0'), dd = String(d.getDate()).padStart(2,'0');
    const objectName = `${yyyy}/${mm}/${dd}/${Date.now()}-${filename}`;

    await minio.putObject(BUCKET, objectName, buffer, { 'Content-Type': mimetype || 'application/octet-stream' });

    // presign chỉ để debug; app dùng proxy URL cho chắc
    const presignedUrl = await minio.presignedGetObject(BUCKET, objectName, 7*24*3600);
    const proxyUrl = `/file/${encodeURIComponent(objectName)}`;
    res.json({ ok:true, key: objectName, url: presignedUrl, proxyUrl });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok:false, error: e.message || 'Upload failed' });
  }
});

app.get('/file/:key', async (req, res) => {
  try {
    const key = decodeURIComponent(req.params.key);
    const stream = await minio.getObject(BUCKET, key);
    stream.on('error', (err) => { console.error('stream error', err); if (!res.headersSent) res.status(500).end('stream error'); });
    res.setHeader('Content-Type', 'application/octet-stream');
    stream.pipe(res);
  } catch (e) {
    if (!res.headersSent) res.status(404).end('not found');
  }
});

const PORT = parseInt(process.env.PORT || '3000', 10);
app.listen(PORT, () => console.log(`Uploader running at http://0.0.0.0:${PORT}`));
