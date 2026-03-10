const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

const uploadDir = path.join(__dirname, 'temp', 'uploads');
const outputDir = path.join(__dirname, 'temp', 'compressed');

[uploadDir, outputDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

app.use(cors());
app.use(express.static('public'));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, unique + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpe?g|png|webp|gif/i;
    const ok = allowed.test(path.extname(file.originalname));
    if (ok) cb(null, true);
    else cb(new Error('仅支持 JPG、PNG、WebP、GIF 格式'));
  }
});

function getQualityNum(level) {
  const parsed = Number(level);
  if (!isNaN(parsed)) return Math.min(100, Math.max(1, parsed));
  const map = { high: 85, medium: 70, low: 50 };
  return map[level] ?? 70;
}

app.post('/api/compress', upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择图片' });
  const quality = getQualityNum(req.body.quality ?? 70);
  const format = (req.body.format || 'same').toLowerCase();
  const ext = path.extname(req.file.originalname).toLowerCase();
  const inputPath = req.file.path;
  let outputPath;
  let pipeline = sharp(inputPath);
  try {
    const meta = await pipeline.metadata();
    const inputSize = req.file.size;
    const outName = path.basename(req.file.filename, path.extname(req.file.filename)) + '-compressed';
    const outFormat = format === 'same' ? (ext === '.png' ? 'png' : 'jpeg') : format;
    if (outFormat === 'png') {
      outputPath = path.join(outputDir, outName + '.png');
      pipeline = pipeline.png({ compressionLevel: Math.round((100 - quality) / 10) });
    } else if (outFormat === 'webp') {
      outputPath = path.join(outputDir, outName + '.webp');
      pipeline = pipeline.webp({ quality });
    } else {
      outputPath = path.join(outputDir, outName + '.jpg');
      pipeline = pipeline.jpeg({ quality });
    }
    await pipeline.toFile(outputPath);
    const outputSize = fs.statSync(outputPath).size;
    res.json({
      originalName: req.file.originalname,
      originalSize: inputSize,
      compressedSize: outputSize,
      width: meta.width,
      height: meta.height,
      ratio: ((1 - outputSize / inputSize) * 100).toFixed(1) + '%',
      downloadPath: '/api/download/' + path.basename(outputPath)
    });
  } catch (err) {
    if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    res.status(500).json({ error: '压缩失败: ' + (err.message || '未知错误') });
  }
});

app.post('/api/compress-batch', upload.array('images', 20), async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ error: '请选择图片' });
  const quality = getQualityNum(req.body.quality ?? 70);
  const format = (req.body.format || 'same').toLowerCase();
  const results = [];
  for (const file of req.files) {
    const ext = path.extname(file.originalname).toLowerCase();
    const inputPath = file.path;
    try {
      let pipeline = sharp(inputPath);
      const meta = await pipeline.metadata();
      const inputSize = file.size;
      const outName = path.basename(file.filename, path.extname(file.filename)) + '-compressed';
      const outFormat = format === 'same' ? (ext === '.png' ? 'png' : 'jpeg') : format;
      let outputPath;
      if (outFormat === 'png') {
        outputPath = path.join(outputDir, outName + '.png');
        pipeline = pipeline.png({ compressionLevel: Math.round((100 - quality) / 10) });
      } else if (outFormat === 'webp') {
        outputPath = path.join(outputDir, outName + '.webp');
        pipeline = pipeline.webp({ quality });
      } else {
        outputPath = path.join(outputDir, outName + '.jpg');
        pipeline = pipeline.jpeg({ quality });
      }
      await pipeline.toFile(outputPath);
      const outputSize = fs.statSync(outputPath).size;
      results.push({
        originalName: file.originalname,
        originalSize: inputSize,
        compressedSize: outputSize,
        width: meta.width,
        height: meta.height,
        ratio: ((1 - outputSize / inputSize) * 100).toFixed(1) + '%',
        downloadPath: '/api/download/' + path.basename(outputPath)
      });
    } catch (err) {
      results.push({ originalName: file.originalname, error: err.message });
    }
  }
  res.json(results);
});

app.get('/api/preview/:filename', (req, res) => {
  const file = path.join(outputDir, req.params.filename);
  if (!fs.existsSync(file)) return res.status(404).send('文件不存在');
  res.sendFile(file);
});

app.get('/api/download/:filename', (req, res) => {
  const file = path.join(outputDir, req.params.filename);
  if (!fs.existsSync(file)) return res.status(404).send('文件不存在');
  res.download(file, req.params.filename);
});

app.post('/api/cleanup', (req, res) => {
  try {
    [uploadDir, outputDir].forEach(dir => {
      if (fs.existsSync(dir)) {
        fs.readdirSync(dir).forEach(f => fs.unlinkSync(path.join(dir, f)));
      }
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`图片压缩服务运行在 http://localhost:${PORT}`);
});
