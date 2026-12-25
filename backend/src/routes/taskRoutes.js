const router = require('express').Router();
const c = require('../controllers/taskController');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const v = require('../validators');

router.get('/', c.list);
router.post('/', validate(v.createTaskSchema), c.create);
router.get('/:id', c.getOne);
router.put('/:id', validate(v.updateTaskSchema), c.update);
router.patch('/:id/status', validate(v.taskStatusSchema), c.setStatus);
router.delete('/:id', authorize('ADMIN'), c.remove);

module.exports = router;
