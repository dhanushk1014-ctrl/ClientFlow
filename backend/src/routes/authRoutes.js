const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/authController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const v = require('../validators');

// Slow down brute-force attempts on login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT) || 30, // default 30 per 15 min per IP; the automated test server raises it
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again in a few minutes.' },
});

router.post('/login', loginLimiter, validate(v.loginSchema), c.login);
router.get('/me', authenticate, c.me);
router.put('/profile', authenticate, validate(v.updateProfileSchema), c.updateProfile);
router.put('/password', authenticate, validate(v.changePasswordSchema), c.changePassword);

module.exports = router;
