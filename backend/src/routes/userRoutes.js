const router = require('express').Router();
const c = require('../controllers/userController');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const v = require('../validators');

router.get('/', c.list); // any signed-in user (task assignment)
router.post('/', authorize('ADMIN'), validate(v.createUserSchema), c.create);
router.put('/:id', authorize('ADMIN'), validate(v.updateUserSchema), c.update);

module.exports = router;
