const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const misc = require('./miscRoutes');

// Public
router.get('/health', (req, res) => res.json({ success: true, status: 'ok', time: new Date() }));
router.use('/auth', require('./authRoutes'));

// Everything below requires a valid JWT
router.use(authenticate);
router.use('/users', require('./userRoutes'));
router.use('/clients', require('./clientRoutes'));
router.use('/enquiries', require('./enquiryRoutes'));
router.use('/followups', require('./followUpRoutes'));
router.use('/projects', require('./projectRoutes'));
router.use('/milestones', require('./milestoneRoutes'));
router.use('/tasks', require('./taskRoutes'));
router.use('/documents', require('./documentRoutes'));
router.use('/dashboard', misc.dashboard);
router.use('/reports', misc.reports);
router.use('/services', misc.services);

module.exports = router;
