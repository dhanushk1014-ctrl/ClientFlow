class ApiError extends Error {
  constructor(status, message, details, code) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Parse ?page=&limit= into Prisma skip/take values. */
function parsePagination(query, defaultLimit = 10, maxLimit = 100) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit);
  return { page, limit, skip: (page - 1) * limit, take: limit };
}

function paginated(data, total, { page, limit }) {
  return { data, meta: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) } };
}

/** Build a Prisma date-range filter from ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive). */
function dateRange(from, to) {
  const range = {};
  if (from) {
    const d = new Date(from);
    if (!isNaN(d)) range.gte = d;
  }
  if (to) {
    const d = new Date(to);
    if (!isNaN(d)) {
      // Include the whole "to" day when only a date was supplied
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) d.setUTCHours(23, 59, 59, 999);
      range.lte = d;
    }
  }
  return Object.keys(range).length ? range : undefined;
}

/** Strip undefined keys so they do not get passed to Prisma filters. */
function clean(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

/** Allow-listed sorting, e.g. ?sortBy=createdAt&order=desc */
function parseSort(query, allowed, fallback) {
  const field = allowed.includes(query.sortBy) ? query.sortBy : fallback;
  const order = query.order === 'asc' ? 'asc' : 'desc';
  return { [field]: order };
}

module.exports = { ApiError, asyncHandler, parsePagination, paginated, dateRange, clean, parseSort };
