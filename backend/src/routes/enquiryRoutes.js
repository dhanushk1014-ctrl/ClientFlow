const router = require('express').Router();
const c = require('../controllers/enquiryController');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const v = require('../validators');

router.get('/', c.list);
router.get('/options', c.options);
router.post('/', validate(v.createEnquirySchema), c.create);
router.get('/:id', c.getOne);
router.put('/:id', validate(v.updateEnquirySchema), c.update);
router.post('/:id/convert', validate(v.convertEnquirySchema), c.convert);
router.delete('/:id', authorize('ADMIN'), c.remove);

module.exports = router;
