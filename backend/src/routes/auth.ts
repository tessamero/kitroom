import { Router } from 'express';
import { config } from '../config';
import { run } from '../db/connection';
import { authenticate } from '../middleware/auth';
import { recordActivity } from '../services/activity';
import { getOrganization, getOrganizationBySlug, publicOrganization } from '../services/organizations';
import { closeSession, openSession } from '../services/sessions';
import { createUser, findUserByEmail, findUserById, publicUser, setPassword, touchLogin } from '../services/users';
import { log } from '../utils/logger';
import { generateResetCode, verifyPassword } from '../utils/passwords';
import { now } from '../utils/time';
import { issueToken } from '../utils/tokens';
import { HttpError, badRequest, requireEmail, requireString } from '../utils/validation';

const router = Router();

router.post('/register', (req, res) => {
  const email = requireEmail(req.body.email);
  const fullName = requireString(req.body.fullName, 'fullName', { min: 2, max: 120 });
  const password = requireString(req.body.password, 'password', { min: 1, max: 200 });
  const org = getOrganizationBySlug(requireString(req.body.organization, 'organization', { max: 80 }));
  if (!org || org.join_code !== req.body.joinCode) {
    throw badRequest('Organization or join code is not valid');
  }
  if (findUserByEmail(email)) {
    throw new HttpError(409, 'An account with this email already exists');
  }
  const user = createUser({
    orgId: org.id,
    email,
    fullName,
    password,
    role: req.body.role,
    title: req.body.title,
  });
  recordActivity({ orgId: org.id, actorId: user.id, action: 'user.registered', entityType: 'user', entityId: user.id });
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = findUserByEmail(email);
  if (!user) {
    log.warn(`Login failed: no account for ${req.body.email}`);
    res.status(404).json({ error: 'No account found for this email address' });
    return;
  }
  if (user.status !== 'active') {
    res.status(403).json({ error: 'This account has been deactivated' });
    return;
  }
  if (!verifyPassword(password, user.password_hash)) {
    log.warn(`Login failed: incorrect password for ${req.body.email}`);
    res.status(401).json({ error: 'Incorrect password' });
    return;
  }
  const { token, claims } = issueToken({ sub: user.id, org: user.org_id, role: user.role });
  openSession(user.id, claims.jti, req.get('user-agent'));
  touchLogin(user.id);
  recordActivity({ orgId: user.org_id, actorId: user.id, action: 'user.login', entityType: 'user', entityId: user.id });
  res.json({ token, expiresAt: claims.exp, user: publicUser(user) });
});

router.post('/logout', authenticate, (req, res) => {
  closeSession(req.tokenId!);
  res.json({ ok: true });
});

router.get('/me', authenticate, (req, res) => {
  const user = findUserById(req.user!.id)!;
  const org = getOrganization(user.org_id)!;
  res.json({ user: publicUser(user), organization: publicOrganization(org) });
});

router.post('/forgot-password', (req, res) => {
  const email = requireEmail(req.body.email);
  const user = findUserByEmail(email);
  const payload: Record<string, unknown> = {
    message: 'If the address belongs to an account, a reset code has been issued.',
  };
  if (user) {
    const code = generateResetCode();
    run('UPDATE users SET reset_code = ?, reset_requested_at = ? WHERE id = ?', [code, now(), user.id]);
    if (config.debug) payload.resetCode = code;
  }
  res.json(payload);
});

router.post('/reset-password', (req, res) => {
  const email = requireEmail(req.body.email);
  const newPassword = requireString(req.body.newPassword, 'newPassword', { min: 8, max: 200 });
  const user = findUserByEmail(email);
  if (!user || !user.reset_code || user.reset_code !== String(req.body.code)) {
    throw badRequest('Reset code is not valid');
  }
  setPassword(user.id, newPassword);
  recordActivity({ orgId: user.org_id, actorId: user.id, action: 'user.password_reset', entityType: 'user', entityId: user.id });
  res.json({ ok: true });
});

router.get('/continue', (req, res) => {
  const next = String(req.query.next || config.frontendUrl);
  res.redirect(next);
});

export default router;
