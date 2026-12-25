const multer = require('multer');
const { ApiError } = require('../utils/helpers');
const config = require('../utils/config');

function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;
  let code = err.code && typeof err.code === 'string' && !err.code.startsWith('P') ? err.code : undefined;

  // Prisma known errors
  if (err.name === 'PrismaClientKnownRequestError') {
    code = undefined;
    switch (err.code) {
      case 'P2002':
        status = 409;
        message = `A record with the same ${(err.meta?.target || []).join(', ') || 'value'} already exists`;
        break;
      case 'P2025':
        status = 404;
        message = 'Record not found';
        break;
      case 'P2003':
      case 'P2014':
        status = 409;
        message = 'This action conflicts with related records (linked data exists or the referenced record is missing)';
        break;
      case 'P2023':
        status = 400;
        message = 'Invalid identifier supplied';
        break;
      default:
        status = 500;
        message = 'Database error';
    }
  } else if (err.name === 'PrismaClientValidationError') {
    status = 400;
    message = 'Invalid data supplied';
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? `File is too large (max ${Math.round(config.maxFileSizeBytes / 1024 / 1024)} MB)` : err.message;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  }

  if (status >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
    if (config.env === 'production') message = 'Internal server error';
  }

  res.status(status).json({ success: false, message, ...(code ? { code } : {}), ...(details ? { details } : {}) });
}

module.exports = { notFound, errorHandler };
