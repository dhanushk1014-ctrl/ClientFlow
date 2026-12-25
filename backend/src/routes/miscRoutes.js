const express = require('express');
const c = require('../controllers/miscControllers');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const v = require('../validators');

const dashboard = express.Router();
dashboard.get('/', c.dashboard);

const reports = express.Router();
reports.get('/:type', c.report);

const services = express.Router();
services.get('/', c.listServices);
services.post('/', authorize('ADMIN'), validate(v.serviceCategorySchema), c.createService);
services.delete('/:id', authorize('ADMIN'), c.deleteService);

module.exports = { dashboard, reports, services };
