const bcrypt = require('bcryptjs');
const prisma = require('../utils/prisma');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { publicUser } = require('./authController');

// Any signed-in user may list active colleagues (needed to assign tasks). Admins also see disabled accounts.
const list = asyncHandler(async (req, res) => {
  const where = req.user.role === 'ADMIN' && req.query.includeInactive === 'true' ? {} : { isActive: true };
  const users = await prisma.user.findMany({ where, orderBy: { name: 'asc' } });
  res.json({ success: true, data: users.map(publicUser) });
});

const create = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  const user = await prisma.user.create({ data: { name, email, role, passwordHash: await bcrypt.hash(password, 12) } });
  res.status(201).json({ success: true, data: publicUser(user) });
});

const update = asyncHandler(async (req, res) => {
  const { password, ...rest } = req.body;
  if (req.params.id === req.user.id && (rest.isActive === false || (rest.role && rest.role !== 'ADMIN'))) {
    throw new ApiError(400, 'You cannot disable or demote your own account');
  }
  const data = { ...rest };
  if (password) data.passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.update({ where: { id: req.params.id }, data });
  res.json({ success: true, data: publicUser(user) });
});

module.exports = { list, create, update };
