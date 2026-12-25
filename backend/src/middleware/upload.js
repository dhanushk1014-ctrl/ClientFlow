const multer = require('multer');
const path = require('path');
const config = require('../utils/config');
const { ApiError } = require('../utils/helpers');

// Allow-list of extensions and the MIME types accepted for each.
const ALLOWED = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.txt': ['text/plain'],
  '.csv': ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.gif': ['image/gif'],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
};

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimes = ALLOWED[ext];
  if (!mimes || !mimes.includes(file.mimetype)) {
    return cb(new ApiError(400, `File type not allowed. Allowed: ${Object.keys(ALLOWED).join(', ')}`));
  }
  cb(null, true);
};

// Memory storage + storageService.save() keeps the storage backend swappable (local disk now, cloud later).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxFileSizeBytes, files: 1 },
  fileFilter,
});

module.exports = { uploadSingle: upload.single('file'), ALLOWED_EXTENSIONS: Object.keys(ALLOWED) };
