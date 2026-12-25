const router = require('express').Router();
const c = require('../controllers/clientController');
const validate = require('../middleware/validate');
const v = require('../validators');

router.get('/', c.list);
router.get('/options', c.options);
router.post('/', validate(v.createClientSchema), c.create);
router.get('/:id', c.getOne);
router.put('/:id', validate(v.updateClientSchema), c.update);
router.patch('/:id/archive', c.archive);
router.patch('/:id/restore', c.restore);
// Clients are never hard-deleted: archive them instead so project history is preserved.

module.exports = router;
