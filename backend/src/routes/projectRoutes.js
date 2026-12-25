const router = require('express').Router();
const c = require('../controllers/projectController');
const milestones = require('../controllers/milestoneController');
const documents = require('../controllers/documentController');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const { uploadSingle } = require('../middleware/upload');
const v = require('../validators');

router.get('/', c.list);
router.get('/options', c.options);
router.post('/', validate(v.createProjectSchema), c.create);
router.get('/:id', c.getOne);
router.put('/:id', validate(v.updateProjectSchema), c.update);
router.patch('/:id', validate(v.updateProjectSchema), c.update); // partial: status / priority changes
router.delete('/:id', authorize('ADMIN'), c.remove);

// Nested resources
router.get('/:projectId/milestones', milestones.listForProject);
router.post('/:projectId/milestones', validate(v.createMilestoneSchema), milestones.create);
router.post('/:projectId/documents', uploadSingle, documents.upload);

module.exports = router;
