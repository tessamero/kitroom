import { Router } from 'express';
import { authenticate, requireManager } from '../middleware/auth';
import { sameOrg } from '../services/permissions';
import { deleteSavedReport, getSavedReport, listSavedReports, runReport, saveReport, summary } from '../services/reports';
import { toCsv } from '../utils/csv';
import { escapeHtml } from '../utils/html';
import { notFound, requireId, requireString } from '../utils/validation';

const router = Router();
router.use(authenticate);

router.get('/summary', (req, res) => {
  res.json(summary(req.user!.orgId));
});

router.post('/run', requireManager, (req, res) => {
  const result = runReport(req.user!, req.body);
  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="report.csv"');
    res.send(toCsv(result.rows, result.columns));
    return;
  }
  res.json(result);
});

router.get('/saved', requireManager, (req, res) => {
  res.json({ reports: listSavedReports(req.user!.orgId) });
});

router.post('/saved', requireManager, (req, res) => {
  const name = requireString(req.body.name, 'name', { min: 2, max: 120 });
  runReport(req.user!, req.body.definition);
  res.status(201).json({ report: saveReport(req.user!, name, req.body.definition) });
});

router.delete('/saved/:id', requireManager, (req, res) => {
  const report = getSavedReport(requireId(req.params.id));
  if (!sameOrg(req.user!, report)) throw notFound('Report');
  deleteSavedReport(report!.id);
  res.status(204).end();
});

router.get('/saved/:id/print', requireManager, (req, res) => {
  const report = getSavedReport(requireId(req.params.id));
  if (!sameOrg(req.user!, report)) throw notFound('Report');
  const result = runReport(req.user!, report!.definition);
  const heading = req.query.title ? String(req.query.title) : report!.name;
  const head = result.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join('');
  const body = result.rows
    .map((row) => `<tr>${result.columns.map((column) => `<td>${escapeHtml(row[column])}</td>`).join('')}</tr>`)
    .join('\n');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${heading}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; color: #16263a; }
    table { border-collapse: collapse; min-width: 24rem; }
    th, td { border: 1px solid #c5ccd6; padding: 0.4rem 0.8rem; text-align: left; }
    footer { margin-top: 1.5rem; color: #5b6878; font-size: 0.85rem; }
  </style>
</head>
<body>
  <h1>${heading}</h1>
  <table><thead><tr>${head}</tr></thead><tbody>
${body}
  </tbody></table>
  <footer>Prepared by ${escapeHtml(req.user!.fullName)} on ${escapeHtml(new Date().toISOString().slice(0, 10))}</footer>
</body>
</html>`);
});

export default router;
