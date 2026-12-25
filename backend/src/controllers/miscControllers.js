const prisma = require('../utils/prisma');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { getDashboard } = require('../services/dashboardService');
const { buildReport, toCsv, writePdf, REPORT_TYPES } = require('../services/reportService');

// ---------- dashboard ----------
const dashboard = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await getDashboard() });
});

// ---------- service categories ----------
const listServices = asyncHandler(async (req, res) => {
  const rows = await prisma.serviceCategory.findMany({ orderBy: { name: 'asc' } });
  res.json({ success: true, data: rows });
});

const createService = asyncHandler(async (req, res) => {
  const row = await prisma.serviceCategory.create({ data: { name: req.body.name } });
  res.status(201).json({ success: true, data: row });
});

const deleteService = asyncHandler(async (req, res) => {
  await prisma.serviceCategory.delete({ where: { id: req.params.id } }); // references are set to NULL
  res.json({ success: true, message: 'Service category deleted' });
});

// ---------- reports ----------
const report = asyncHandler(async (req, res) => {
  const { type } = req.params;
  if (!REPORT_TYPES.includes(type)) throw new ApiError(404, `Unknown report type. Choose one of: ${REPORT_TYPES.join(', ')}`);
  const { format = 'json', ...filters } = req.query;
  const data = await buildReport(type, filters, req.user);
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="clientflow-${type}-${stamp}.csv"`);
    return res.send(toCsv(data));
  }
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="clientflow-${type}-${stamp}.pdf"`);
    return writePdf(data, res);
  }
  if (format !== 'json') throw new ApiError(400, 'format must be json, csv or pdf');
  res.json({ success: true, data });
});

module.exports = { dashboard, listServices, createService, deleteService, report };
