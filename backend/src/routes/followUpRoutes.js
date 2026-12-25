const router = require('express').Router();
const c = require('../controllers/followUpController');
const validate = require('../middleware/validate');
const v = require('../validators');

router.get('/', c.list);
router.post('/', validate(v.createFollowUpSchema), c.create);
router.get('/:id', c.getOne);
router.put('/:id', validate(v.updateFollowUpSchema), c.update);
router.post('/:id/complete', validate(v.completeFollowUpSchema), c.complete);
router.delete('/:id', c.remove);

module.exports = router;
