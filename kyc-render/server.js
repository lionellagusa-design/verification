const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage });

app.use(express.static(path.join(__dirname, 'public')));

async function sendToTelegram(filePath, filename, caption = '') {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID');
    return;
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const blob = new Blob([fileBuffer]);
    const formData = new FormData();
    formData.append('chat_id', TELEGRAM_CHAT_ID);
    formData.append('document', blob, filename);
    if (caption) formData.append('caption', caption.slice(0, 1024));

    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument`, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      console.error('Telegram API error:', await res.text());
    }
  } catch (err) {
    console.error('Failed to forward file to Telegram:', err);
  } finally {
    // Optional: clean up local temp file after forwarding
    fs.unlink(filePath, () => {});
  }
}

app.post('/upload-doc', upload.fields([
  { name: 'frontStill', maxCount: 1 },
  { name: 'frontVideo', maxCount: 1 },
  { name: 'backStill', maxCount: 1 },
  { name: 'backVideo', maxCount: 1 }
]), async (req, res) => {
  const info = `📄 New KYC Docs (${req.body.country || 'N/A'} - ${req.body.docType || 'N/A'})`;

  const fields = ['frontStill', 'frontVideo', 'backStill', 'backVideo'];
  for (const field of fields) {
    if (req.files?.[field]?.[0]) {
      const f = req.files[field][0];
      await sendToTelegram(f.path, f.filename, `${info} - ${field}`);
    }
  }

  res.json({ success: true });
});

app.post('/upload-face', upload.single('faceVideo'), async (req, res) => {
  if (req.file) {
    await sendToTelegram(req.file.path, req.file.filename, '🤳 Face Liveness Video');
  }
  res.json({ success: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));