const crypto = require('crypto');
const path = require('path');
const prisma = require('../utils/prisma');
const storage = require('../services/storageService');
const { ApiError, asyncHandler, parsePagination, paginated, parseSort } = require('../utils/helpers');
const { ALLOWED_EXTENSIONS } = require('../middleware/upload');
const config = require('../utils/config');

const SORTABLE = ['createdAt', 'originalName', 'size'];
const include = {
  project: { select: { id: true, title: true, client: { select: { companyName: true } } } },
  uploadedBy: { select: { id: true, name: true } },
};

// multer decodes file names as latin1; restore UTF-8 and strip any path parts
function cleanName(name) {
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return path.basename(decoded).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').slice(0, 200);
}

const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const where = {};
  if (req.query.projectId) where.projectId = req.query.projectId;
  if (req.query.category) where.category = req.query.category;
  if (req.query.type) where.originalName = { endsWith: `.${String(req.query.type).replace(/^\./, '')}`, mode: 'insensitive' };
  if (req.query.q) where.originalName = { ...(where.originalName || {}), contains: String(req.query.q), mode: 'insensitive' };
  const [total, rows] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.findMany({ where, orderBy: parseSort(req.query, SORTABLE, 'createdAt'), skip: pg.skip, take: pg.take, include }),
  ]);
  res.json({ success: true, ...paginated(rows, total, pg) });
});

const upload = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, `Choose a file to upload (allowed: ${ALLOWED_EXTENSIONS.join(', ')})`);
  const project = await prisma.project.findUnique({ where: { id: req.params.projectId }, select: { id: true } });
  if (!project) throw new ApiError(404, 'Project not found');

  const originalName = cleanName(req.file.originalname);
  const storedName = `${crypto.randomUUID()}${path.extname(originalName).toLowerCase()}`;

  await storage.save(req.file.buffer, storedName);
  try {
    const doc = await prisma.document.create({
      data: {
        projectId: project.id,
        originalName,
        storedName,
        mimeType: req.file.mimetype,
        size: req.file.size,
        category: req.body.category?.trim() || null,
        uploadedById: req.user.id,
      },
      include,
    });
    res.status(201).json({ success: true, data: doc });
  } catch (err) {
    await storage.remove(storedName); // do not leave orphaned files behind
    throw err;
  }
});

const download = asyncHandler(async (req, res) => {
  const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!doc) throw new ApiError(404, 'Document not found');
  if (!(await storage.exists(doc.storedName))) throw new ApiError(404, 'The file is missing from storage');

  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Length', doc.size);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.originalName)}"; filename*=UTF-8''${encodeURIComponent(doc.originalName)}`);
  storage.createReadStream(doc.storedName).on('error', () => res.destroy()).pipe(res);
});

// Admins can delete any document; employees only the documents they uploaded.
const remove = asyncHandler(async (req, res) => {
  const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!doc) throw new ApiError(404, 'Document not found');
  if (req.user.role !== 'ADMIN' && doc.uploadedById !== req.user.id) {
    throw new ApiError(403, 'You can only delete documents that you uploaded');
  }
  await prisma.document.delete({ where: { id: doc.id } });
  await storage.remove(doc.storedName);
  res.json({ success: true, message: 'Document deleted' });
});

const meta = (req, res) =>
  res.json({ success: true, data: { allowedExtensions: ALLOWED_EXTENSIONS, maxFileSizeBytes: config.maxFileSizeBytes } });

module.exports = { list, upload, download, remove, meta };
