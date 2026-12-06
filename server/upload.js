import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  IMAGE_MIME,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  PRIVATE_UPLOAD_DIR,
  PUBLIC_UPLOAD_DIR,
  VIDEO_MIME,
} from './config.js';

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-m4v': '.m4v',
};

export const isImage = (mime) => IMAGE_MIME.includes(mime);
export const isVideo = (mime) => VIDEO_MIME.includes(mime);

function makeStorage(destination) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, destination),
    filename: (_req, file, cb) => {
      const ext = EXT_BY_MIME[file.mimetype] || path.extname(file.originalname).toLowerCase().slice(0, 8) || '.bin';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  });
}

const fileFilter = (_req, file, cb) => {
  if (isImage(file.mimetype) || isVideo(file.mimetype)) return cb(null, true);
  const err = new Error('Unsupported file type. Upload images (JPG, PNG, WEBP, GIF, AVIF) or video (MP4, MOV, WEBM).');
  err.status = 400;
  return cb(err);
};

/** Private storage for applicant media. */
export const applicationUpload = multer({
  storage: makeStorage(PRIVATE_UPLOAD_DIR),
  fileFilter,
  limits: { fileSize: MAX_VIDEO_BYTES, files: 12 },
});

/** Public storage for website assets managed by the administrator. */
export const assetUpload = multer({
  storage: makeStorage(PUBLIC_UPLOAD_DIR),
  fileFilter,
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
});

export function validateUpload(file, kind) {
  if (!file) return null;
  if (isImage(file.mimetype) && file.size > MAX_IMAGE_BYTES) {
    return `Image "${file.originalname}" exceeds the 10MB limit.`;
  }
  if (isVideo(file.mimetype) && file.size > MAX_VIDEO_BYTES) {
    return `Video "${file.originalname}" exceeds the 120MB limit.`;
  }
  const expectsVideo = kind?.includes('video');
  if (expectsVideo && !isVideo(file.mimetype)) return `"${file.originalname}" must be a video file.`;
  if (!expectsVideo && !isImage(file.mimetype)) return `"${file.originalname}" must be an image file.`;
  return null;
}

export const MEDIA_KINDS = [
  'profile_photo',
  'full_body',
  'audition_video',
  'vocal_video',
  'dance_video',
  'rap_video',
  'other',
];
