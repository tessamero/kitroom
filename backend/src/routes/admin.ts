import { Router } from 'express';
import { all, get } from '../db/connection';
import { authenticate, requireRole } from '../middleware/auth';
import { listActivity, recordActivity } from '../services/activity';
import { TEMPLATE_KEYS, listTemplates, renderMessage, sampleContext, saveTemplate } from '../services/notifications';
import { getOrganization } from '../services/organizations';
import { ROLES, sameOrg } from '../services/permissions';
import { findUserById, listUsers, publicUser, setPassword, setRole, setStatus } from '../services/users';
import { generateTemporaryPassword } from '../utils/passwords';
import { badRequest, notFound, requireId, requireOneOf, requireString } from '../utils/validation';

const router = Router();
router.use(authenticate);

router.post('/users/:id/role', (req, res) => {
  const target = findUserById(requireId(req.params.id));
  if (!target || !sameOrg(req.user!, target)) throw notFound('Employee');
  const role = requireOneOf(req.body.role, 'role', ROLES);
  setRole(target.id, role);
  recordActivity({
    orgId: req.user!.orgId,
    actorId: req.user!.id,
    action: 'user.role_changed',
    entityType: 'user',
    entityId: target.id,
    detail: `${target.role} -> ${role}`,
  });
  res.json({ user: publicUser(findUserById(target.id)!) });
});

router.use(requireRole('admin'));

router.get('/overview', (req, res) => {
  const orgId = req.user!.orgId;
  const count = (sql: string) => get<{ n: number }>(sql, [orgId])!.n;
  res.json({
    organization: getOrganization(orgId),
    counts: {
      users: count('SELECT COUNT(*) AS n FROM users WHERE org_id = ?'),
      inactiveUsers: count("SELECT COUNT(*) AS n FROM users WHERE org_id = ? AND status != 'active'"),
      departments: count('SELECT COUNT(*) AS n FROM departments WHERE org_id = ?'),
      assets: count('SELECT COUNT(*) AS n FROM assets WHERE org_id = ?'),
      tickets: count('SELECT COUNT(*) AS n FROM tickets WHERE org_id = ?'),
      documents: count('SELECT COUNT(*) AS n FROM documents WHERE org_id = ?'),
    },
    roles: all('SELECT role, COUNT(*) AS total FROM users WHERE org_id = ? GROUP BY role ORDER BY total DESC', [orgId]),
    recentActivity: listActivity(orgId, { limit: 15, offset: 0 }),
  });
});

router.get('/users', (req, res) => {
  res.json({ users: listUsers(req.user!.orgId).map(publicUser) });
});

router.post('/users/:id/deactivate', (req, res) => {
  const target = findUserById(requireId(req.params.id));
  if (!target || !sameOrg(req.user!, target)) throw notFound('Employee');
  if (target.id === req.user!.id) throw badRequest('You cannot deactivate your own account');
  setStatus(target.id, 'inactive');
  res.json({ user: publicUser(findUserById(target.id)!) });
});

router.post('/users/:id/reactivate', (req, res) => {
  const target = findUserById(requireId(req.params.id));
  if (!target || !sameOrg(req.user!, target)) throw notFound('Employee');
  setStatus(target.id, 'active');
  res.json({ user: publicUser(findUserById(target.id)!) });
});

router.post('/users/:id/reset-password', (req, res) => {
  const target = findUserById(requireId(req.params.id));
  if (!target || !sameOrg(req.user!, target)) throw notFound('Employee');
  const temporaryPassword = generateTemporaryPassword();
  setPassword(target.id, temporaryPassword);
  res.json({ temporaryPassword });
});

router.get('/templates', (req, res) => {
  res.json({ templates: listTemplates(req.user!.orgId), keys: TEMPLATE_KEYS });
});

router.put('/templates/:key', (req, res) => {
  const key = requireOneOf(req.params.key, 'key', TEMPLATE_KEYS);
  const template = saveTemplate(
    req.user!,
    key,
    requireString(req.body.subject, 'subject', { max: 200 }),
    requireString(req.body.body, 'body', { max: 4000 }),
  );
  recordActivity({ orgId: req.user!.orgId, actorId: req.user!.id, action: 'template.updated', entityType: 'template', detail: key });
  res.json({ template });
});

router.post('/templates/preview', (req, res) => {
  const subject = requireString(req.body.subject, 'subject', { max: 200 });
  const body = requireString(req.body.body, 'body', { max: 4000 });
  res.json({ preview: renderMessage(subject, body, null, sampleContext(req.user!)) });
});

export default router;
