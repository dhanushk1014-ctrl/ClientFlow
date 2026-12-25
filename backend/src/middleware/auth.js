const jwt = require('jsonwebtoken');
const config = require('../utils/config');
const prisma = require('../utils/prisma');
const { ApiError, asyncHandler } = require('../utils/helpers');

/** Verifies the Bearer token and loads the current user (so deactivated users lose access immediately). */
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch (err) {
    throw new ApiError(401, err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) throw new ApiError(401, 'Account not found or disabled');

  req.user = user;
  next();
});

/** Role-based authorisation: authorize('ADMIN') or authorize('ADMIN','EMPLOYEE') */
const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(new ApiError(403, 'You do not have permission to perform this action'));
    next();
  };

module.exports = { authenticate, authorize };
