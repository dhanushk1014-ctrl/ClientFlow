const PDFDocument = require('pdfkit');
const prisma = require('../utils/prisma');
const { clientWhere, enquiryWhere, followUpWhere, projectWhere, taskWhere } = require('./filters');
const { projectProgressMap } = require('./progressService');

const MAX_ROWS = 5000;

const label = (v) => (v ? String(v).replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : '');
const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

// Each report: title, columns (key/label/width weight) and a loader that returns plain row objects.
const REPORTS = {
  clients: {
    title: 'Clients Report',
    columns: [
      { key: 'companyName', label: 'Company', width: 3 },
      { key: 'contactPerson', label: 'Contact', width: 2 },
      { key: 'email', label: 'Email', width: 3 },
      { key: 'phone', label: 'Phone', width: 2 },
      { key: 'location', label: 'Location', width: 2 },
      { key: 'status', label: 'Status', width: 1.5 },
      { key: 'projects', label: 'Projects', width: 1.2 },
      { key: 'createdAt', label: 'Created', width: 1.8 },
    ],
    async load(f) {
      const rows = await prisma.client.findMany({
        where: clientWhere(f),
        orderBy: { companyName: 'asc' },
        take: MAX_ROWS,
        include: { _count: { select: { projects: true } } },
      });
      return rows.map((c) => ({
        companyName: c.companyName,
        contactPerson: c.contactPerson,
        email: c.email,
        phone: c.phone || '',
        location: c.location || '',
        status: label(c.status),
        projects: c._count.projects,
        createdAt: fmtDate(c.createdAt),
      }));
    },
  },
  enquiries: {
    title: 'Enquiries Report',
    columns: [
      { key: 'title', label: 'Title', width: 3 },
      { key: 'companyName', label: 'Company', width: 2.5 },
      { key: 'contactPerson', label: 'Contact', width: 2 },
      { key: 'service', label: 'Service', width: 2 },
      { key: 'source', label: 'Source', width: 1.6 },
      { key: 'status', label: 'Status', width: 2 },
      { key: 'enquiryDate', label: 'Date', width: 1.8 },
    ],
    async load(f) {
      const rows = await prisma.enquiry.findMany({
        where: enquiryWhere(f),
        orderBy: { enquiryDate: 'desc' },
        take: MAX_ROWS,
        include: { serviceCategory: true },
      });
      return rows.map((e) => ({
        title: e.title,
        companyName: e.companyName,
        contactPerson: e.contactPerson,
        service: e.serviceCategory?.name || '',
        source: label(e.source),
        status: label(e.status),
        enquiryDate: fmtDate(e.enquiryDate),
      }));
    },
  },
  projects: {
    title: 'Projects Report',
    columns: [
      { key: 'title', label: 'Project', width: 3 },
      { key: 'client', label: 'Client', width: 2.5 },
      { key: 'service', label: 'Service', width: 2 },
      { key: 'priority', label: 'Priority', width: 1.4 },
      { key: 'status', label: 'Status', width: 1.8 },
      { key: 'startDate', label: 'Start', width: 1.7 },
      { key: 'deadline', label: 'Deadline', width: 1.7 },
      { key: 'progress', label: 'Progress', width: 1.4 },
      { key: 'budget', label: 'Budget', width: 1.6 },
    ],
    async load(f) {
      const rows = await prisma.project.findMany({
        where: projectWhere(f),
        orderBy: { createdAt: 'desc' },
        take: MAX_ROWS,
        include: { client: { select: { companyName: true } }, serviceCategory: true },
      });
      const progress = await projectProgressMap(rows.map((p) => p.id));
      return rows.map((p) => ({
        title: p.title,
        client: p.client.companyName,
        service: p.serviceCategory?.name || '',
        priority: label(p.priority),
        status: label(p.status),
        startDate: fmtDate(p.startDate),
        deadline: fmtDate(p.deadline),
        progress: `${progress.get(p.id).percent}%`,
        budget: p.budget != null ? Number(p.budget).toFixed(2) : '',
      }));
    },
  },
  tasks: {
    title: 'Tasks Report',
    columns: [
      { key: 'title', label: 'Task', width: 3 },
      { key: 'project', label: 'Project', width: 2.5 },
      { key: 'milestone', label: 'Milestone', width: 2 },
      { key: 'assignee', label: 'Assignee', width: 2 },
      { key: 'priority', label: 'Priority', width: 1.4 },
      { key: 'status', label: 'Status', width: 1.6 },
      { key: 'dueDate', label: 'Due', width: 1.7 },
    ],
    async load(f, user) {
      const rows = await prisma.task.findMany({
        where: taskWhere(f, new Date(), user?.id),
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        take: MAX_ROWS,
        include: { project: { select: { title: true } }, milestone: { select: { title: true } }, assignedTo: { select: { name: true } } },
      });
      return rows.map((t) => ({
        title: t.title,
        project: t.project.title,
        milestone: t.milestone?.title || '',
        assignee: t.assignedTo?.name || 'Unassigned',
        priority: label(t.priority),
        status: label(t.status),
        dueDate: fmtDate(t.dueDate),
      }));
    },
  },
  followups: {
    title: 'Follow-ups Report',
    columns: [
      { key: 'date', label: 'Date', width: 1.8 },
      { key: 'regarding', label: 'Client / Enquiry', width: 3 },
      { key: 'method', label: 'Method', width: 1.6 },
      { key: 'notes', label: 'Notes', width: 4 },
      { key: 'nextAction', label: 'Next action', width: 2.5 },
      { key: 'status', label: 'Status', width: 1.5 },
    ],
    async load(f) {
      const rows = await prisma.followUp.findMany({
        where: followUpWhere(f),
        orderBy: { followUpDate: 'desc' },
        take: MAX_ROWS,
        include: { client: { select: { companyName: true } }, enquiry: { select: { title: true, companyName: true } } },
      });
      return rows.map((r) => ({
        date: fmtDate(r.followUpDate),
        regarding: r.client?.companyName || (r.enquiry ? `${r.enquiry.companyName} – ${r.enquiry.title}` : ''),
        method: label(r.method),
        notes: r.notes,
        nextAction: r.nextAction || '',
        status: label(r.status),
      }));
    },
  },
};

const FILTER_KEYS = ['q', 'status', 'source', 'priority', 'clientId', 'serviceCategoryId', 'from', 'to', 'overdue', 'view'];

async function buildReport(type, filters = {}, user) {
  const def = REPORTS[type];
  if (!def) return null;
  const rows = await def.load(filters, user);
  const applied = FILTER_KEYS.filter((k) => filters[k] !== undefined && filters[k] !== '').map((k) => `${k}: ${filters[k]}`);
  return { type, title: def.title, columns: def.columns, rows, total: rows.length, filters: applied, generatedAt: new Date() };
}

// ---------- CSV ----------
function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(report) {
  const header = report.columns.map((c) => csvCell(c.label)).join(',');
  const lines = report.rows.map((r) => report.columns.map((c) => csvCell(r[c.key])).join(','));
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n'; // BOM so Excel opens UTF-8 correctly
}

// ---------- PDF ----------
function writePdf(report, stream) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, bufferPages: true });
  doc.pipe(stream);

  const left = doc.page.margins.left;
  const usable = doc.page.width - left - doc.page.margins.right;
  const totalWeight = report.columns.reduce((s, c) => s + c.width, 0);
  const widths = report.columns.map((c) => (c.width / totalWeight) * usable);
  const bottom = () => doc.page.height - doc.page.margins.bottom - 20;

  doc.font('Helvetica-Bold').fontSize(18).fillColor('#1e293b').text('ClientFlow', left, 36);
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#4f46e5').text(report.title);
  doc.font('Helvetica').fontSize(9).fillColor('#64748b').text(`Generated: ${report.generatedAt.toISOString().replace('T', ' ').slice(0, 16)} UTC   |   Records: ${report.total}`);
  doc.text(`Filters: ${report.filters.length ? report.filters.join('; ') : 'none'}`);
  doc.moveDown(0.8);

  const drawRow = (cells, { header = false, shade = false } = {}) => {
    doc.font(header ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    const heights = cells.map((t, i) => doc.heightOfString(String(t ?? ''), { width: widths[i] - 8 }));
    const h = Math.max(...heights, 10) + 8;
    if (doc.y + h > bottom()) {
      doc.addPage();
      drawRow(report.columns.map((c) => c.label), { header: true });
    }
    const y = doc.y;
    if (header) doc.rect(left, y, usable, h).fill('#4f46e5');
    else if (shade) doc.rect(left, y, usable, h).fill('#f1f5f9');
    doc.fillColor(header ? '#ffffff' : '#0f172a');
    let x = left;
    cells.forEach((t, i) => {
      doc.text(String(t ?? ''), x + 4, y + 4, { width: widths[i] - 8 });
      x += widths[i];
    });
    doc.y = y + h;
    doc.x = left;
  };

  drawRow(report.columns.map((c) => c.label), { header: true });
  if (!report.rows.length) {
    doc.moveDown(1).font('Helvetica-Oblique').fillColor('#64748b').text('No records match the selected filters.', left);
  }
  report.rows.forEach((r, i) => drawRow(report.columns.map((c) => r[c.key]), { shade: i % 2 === 1 }));

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // writing in the bottom margin must not trigger an automatic new page
    doc.font('Helvetica').fontSize(8).fillColor('#94a3b8');
    doc.text(`Page ${i + 1} of ${range.count}`, left, doc.page.height - 30, { width: usable, align: 'right', lineBreak: false });
  }
  doc.end();
}

module.exports = { buildReport, toCsv, writePdf, REPORT_TYPES: Object.keys(REPORTS) };
