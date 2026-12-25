const router = require('express').Router();
const c = require('../controllers/milestoneController');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const v = require('../validators');

router.get('/', c.listAll);
router.put('/:id', validate(v.updateMilestoneSchema), c.update);
router.delete('/:id', authorize('ADMIN'), c.remove);

module.exports = router;
