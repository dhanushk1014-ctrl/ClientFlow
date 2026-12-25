const router = require('express').Router();
const c = require('../controllers/documentController');

router.get('/', c.list);
router.get('/meta', c.meta);
router.get('/:id/download', c.download);
router.delete('/:id', c.remove); // admin: any document; employee: own uploads (checked in controller)

module.exports = router;
