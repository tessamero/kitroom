import { Router } from 'express';
import { authenticate, requireManager, requireRole } from '../middleware/auth';
import { recordActivity } from '../services/activity';
import {
  createDepartment,
  deleteDepartment,
  getDepartment,
  getOrganization,
  listDepartments,
  publicOrganization,
  updateDepartment,
  updateOrganization,
} from '../services/organizations';
import { isAdmin, sameOrg } from '../services/permissions';
import { notFound, optionalString, requireId, requireString } from '../utils/validation';

const router = Router();
router.use(authenticate);

router.get('/current', (req, res) => {
  const org = getOrganization(req.user!.orgId)!;
  res.json({ organization: isAdmin(req.user!) ? org : publicOrganization(org) });
});

router.put('/current', requireRole('admin'), (req, res) => {
  const org = updateOrganization(req.user!.orgId, {
    name: requireString(req.body.name, 'name', { min: 2, max: 120 }),
    support_email: optionalString(req.body.support_email, 'support_email', 254),
  });
  recordActivity({ orgId: org.id, actorId: req.user!.id, action: 'organization.updated', entityType: 'organization', entityId: org.id });
  res.json({ organization: org });
});

router.get('/departments', (req, res) => {
  res.json({ departments: listDepartments(req.user!.orgId) });
});

router.post('/departments', requireManager, (req, res) => {
  const department = createDepartment(
    req.user!.orgId,
    requireString(req.body.name, 'name', { min: 2, max: 80 }),
    optionalString(req.body.cost_center, 'cost_center', 20),
  );
  recordActivity({ orgId: req.user!.orgId, actorId: req.user!.id, action: 'department.created', entityType: 'department', entityId: department.id });
  res.status(201).json({ department });
});

router.put('/departments/:id', requireManager, (req, res) => {
  const existing = getDepartment(requireId(req.params.id));
  if (!sameOrg(req.user!, existing)) throw notFound('Department');
  const department = updateDepartment(
    existing!.id,
    requireString(req.body.name, 'name', { min: 2, max: 80 }),
    optionalString(req.body.cost_center, 'cost_center', 20),
  );
  res.json({ department });
});

router.delete('/departments/:id', requireRole('admin'), (req, res) => {
  const existing = getDepartment(requireId(req.params.id));
  if (!sameOrg(req.user!, existing)) throw notFound('Department');
  deleteDepartment(existing!.id);
  recordActivity({ orgId: req.user!.orgId, actorId: req.user!.id, action: 'department.deleted', entityType: 'department', entityId: existing!.id, detail: existing!.name });
  res.status(204).end();
});

export default router;
