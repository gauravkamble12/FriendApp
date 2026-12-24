const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const {
  isCloudinaryEnabled,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
} = require('./cloudinary');

const UPLOAD_DIR = path.join(__dirname, '../../uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/csv',
  'application/json',
];
const ALLOWED_MIME_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES, ...ALLOWED_DOC_TYPES];
const ALLOWED_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp4',
  '.webm',
  '.mov',
  '.pdf',
  '.docx',
  '.xlsx',
  '.xls',
  '.txt',
  '.md',
  '.csv',
  '.json',
]);

function isDocumentFile(file) {
  if (!file) return false;
  if (ALLOWED_DOC_TYPES.includes(file.mimetype)) return true;
  const ext = path.extname(file.originalname || '').toLowerCase();
  return ['.pdf', '.docx', '.xlsx', '.xls', '.txt', '.md', '.csv', '.json'].includes(ext);
}

function createSafeFilename(originalname) {
  const ext = path.extname(originalname || '').toLowerCase();
  const safeExt = ALLOWED_EXTS.has(ext) ? ext : '';
  return `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
}

const diskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, createSafeFilename(file.originalname));
  },
});

const memoryStorage = multer.memoryStorage();
const storage = isCloudinaryEnabled() ? memoryStorage : diskStorage;

const fileFilter = (_req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype) || isDocumentFile(file)) {
    cb(null, true);
  } else {
    const err = new Error(
      'Unsupported file type. Allowed: Images, Videos, PDF, DOCX, XLSX, TXT, MD, CSV, JSON.'
    );
    err.statusCode = 400;
    cb(err, false);
  }
};

const imageOnlyFilter = (_req, file, cb) => {
  if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only image files (JPG, PNG, WEBP, GIF) are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const maxUploadMb = Number(process.env.MAX_UPLOAD_SIZE_MB) || 25;

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxUploadMb * 1024 * 1024,
  },
});

const uploadImage = multer({
  storage,
  fileFilter: imageOnlyFilter,
  limits: {
    fileSize: 8 * 1024 * 1024,
  },
});

async function persistUploadedFile(file, folder = 'friendapp/posts') {
  if (!file) return null;
  const isVideo = ALLOWED_VIDEO_TYPES.includes(file.mimetype);
  const isDoc = isDocumentFile(file);
  const resourceType = isDoc ? 'raw' : isVideo ? 'video' : 'image';

  if (isCloudinaryEnabled() && file.buffer) {
    const result = await uploadBufferToCloudinary(
      file.buffer,
      folder,
      resourceType,
      file.originalname
    );
    return {
      ...result,
      filename: file.originalname || '',
      mimeType: file.mimetype || '',
      sizeBytes: file.size || file.buffer.length || 0,
    };
  }

  return {
    url: `/uploads/${file.filename}`,
    publicId: '',
    type: isDoc ? 'document' : isVideo ? 'video' : 'image',
    filename: file.originalname || file.filename || '',
    mimeType: file.mimetype || '',
    sizeBytes: file.size || 0,
  };
}

function removeLocalFile(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/')) return;
  const filename = path.basename(fileUrl);
  const fullPath = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

async function removeUploadedMedia(media) {
  if (!media) return;
  if (typeof media === 'string') {
    removeLocalFile(media);
    return;
  }
  if (media.publicId) {
    await deleteFromCloudinary(media.publicId, media.type || 'image');
  } else if (media.url) {
    removeLocalFile(media.url);
  }
}

module.exports = {
  UPLOAD_DIR,
  upload,
  uploadImage,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_DOC_TYPES,
  isDocumentFile,
  isCloudinaryEnabled,
  persistUploadedFile,
  removeUploadedFile: removeLocalFile,
  removeUploadedMedia,
};
