// Pluggable file storage. Development uses the local disk ("local" driver).
// To add a cloud provider (S3, Azure Blob, GCS ...) implement the same four functions in a new driver
// object below and select it with STORAGE_DRIVER in .env.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const config = require('../utils/config');

const localDriver = {
  async save(buffer, storedName) {
    await fsp.mkdir(config.uploadDir, { recursive: true });
    await fsp.writeFile(safePath(storedName), buffer, { flag: 'wx' });
  },
  async remove(storedName) {
    try {
      await fsp.unlink(safePath(storedName));
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  },
  async exists(storedName) {
    try {
      await fsp.access(safePath(storedName));
      return true;
    } catch {
      return false;
    }
  },
  createReadStream(storedName) {
    return fs.createReadStream(safePath(storedName));
  },
};

// Guard against path traversal: only plain file names inside the upload directory are accepted.
function safePath(storedName) {
  const base = path.basename(storedName);
  if (base !== storedName) throw new Error('Invalid stored file name');
  return path.join(config.uploadDir, base);
}

const drivers = { local: localDriver };

const driver = drivers[config.storageDriver];
if (!driver) {
  console.error(`Unknown STORAGE_DRIVER "${config.storageDriver}". Available: ${Object.keys(drivers).join(', ')}`);
  process.exit(1);
}

module.exports = driver;
