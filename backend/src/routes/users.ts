import fs from 'node:fs';
import { Router } from 'express';
import { authenticate, requireManager } from '../middleware/auth';
import { recordActivity } from '../services/activity';
import { assetsForUser } from '../services/assets';
import { getDepartment } from '../services/organizations';
import { ROLES, canManageOrg, isAdmin, sameOrg } from '../services/permissions';
import { listSessions } from '../services/sessions';
import { decodeUpload, storagePath, storeAvatar } from '../services/storage';
import { createUser, findUserByEmail, findUserById, listUsers, publicUser, setPassword, updateUser } from '../services/users';
import { generateTemporaryPassword } from '../utils/passwords';
import { HttpError, badRequest, forbidden, notFound, optionalId, optionalString, requireEmail, requireId, requireOneOf, requireString } from '../utils/validation';

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const users = listUsers(req.user!.orgId, {
    departmentId: optionalId(req.query.departmentId, 'departmentId'),
    status: optionalString(req.query.status, 'status', 20),
  });
  res.json({ users });
});

router.post('/', requireManager, (req, res) => {
  const actor = req.user!;
  const email = requireEmail(req.body.email);
  const role = requireOneOf(req.body.role ?? 'employee', 'role', ROLES);
  if (role === 'admin' && !isAdmin(actor)) throw forbidden('Only administrators can create administrator accounts');
  if (findUserByEmail(email)) throw new HttpError(409, 'An account with this email already exists');
  const departmentId = optionalId(req.body.departmentId, 'departmentId');
  if (departmentId && !sameOrg(actor, getDepartment(departmentId))) throw badRequest('Department does not exist');

  const temporaryPassword = generateTemporaryPassword();
  const user = createUser({
    orgId: actor.orgId,
    departmentId,
    email,
    fullName: requireString(req.body.fullName, 'fullName', { min: 2, max: 120 }),
    password: temporaryPassword,
    role,
    title: optionalString(req.body.title, 'title', 120),
    phone: optionalString(req.body.phone, 'phone', 40),
    location: optionalString(req.body.location, 'location', 120),
  });
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'user.created', entityType: 'user', entityId: user.id, detail: email });
  res.status(201).json({ user: publicUser(user), temporaryPassword });
});

router.get('/:id', (req, res) => {
  const user = findUserById(requireId(req.params.id));
  if (!user || !sameOrg(req.user!, user)) throw notFound('Employee');
  res.json({ user: publicUser(user), assets: assetsForUser(user.id) });
});

router.put('/:id', (req, res) => {
  const actor = req.user!;
  const target = findUserById(requireId(req.params.id));
  if (!target || !sameOrg(actor, target)) throw notFound('Employee');
  if (target.id !== actor.id && !canManageOrg(actor)) throw forbidden();
  const updated = updateUser(target.id, req.body);
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'user.updated', entityType: 'user', entityId: target.id });
  res.json({ user: publicUser(updated) });
});

router.put('/:id/password', (req, res) => {
  const actor = req.user!;
  const target = findUserById(requireId(req.params.id));
  if (!target || !sameOrg(actor, target)) throw notFound('Employee');
  if (target.id !== actor.id && !canManageOrg(actor)) throw forbidden();
  setPassword(target.id, requireString(req.body.newPassword, 'newPassword', { min: 8, max: 200 }));
  recordActivity({ orgId: actor.orgId, actorId: actor.id, action: 'user.password_changed', entityType: 'user', entityId: target.id });
  res.json({ ok: true });
});

router.get('/:id/sessions', (req, res) => {
  const id = requireId(req.params.id);
  if (id !== req.user!.id) throw forbidden();
  res.json({ sessions: listSessions(id) });
});

router.post('/:id/avatar', (req, res) => {
  const id = requireId(req.params.id);
  if (id !== req.user!.id) throw forbidden('You can only change your own photo');
  const stored = storeAvatar(req.body.filename, decodeUpload(req.body.contentBase64));
  updateUser(id, { avatar_path: stored.storedName });
  res.status(201).json({ avatar: stored.storedName });
});

router.get('/:id/avatar', (req, res) => {
  const user = findUserById(requireId(req.params.id));
  if (!user || !sameOrg(req.user!, user) || !user.avatar_path) throw notFound('Photo');
  const file = storagePath('avatars', String(user.avatar_path).replace(/[^a-zA-Z0-9.-]/g, ''));
  if (!fs.existsSync(file)) throw notFound('Photo');
  res.setHeader('Content-Type', file.endsWith('.png') ? 'image/png' : 'image/jpeg');
  res.send(fs.readFileSync(file));
});

export default router;
