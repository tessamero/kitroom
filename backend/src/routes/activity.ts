import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { listActivity } from '../services/activity';
import { canManageOrg } from '../services/permissions';
import { clampInt, optionalId, optionalString } from '../utils/validation';

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const user = req.user!;
  const requestedActor = optionalId(req.query.actorId, 'actorId');
  const activity = listActivity(user.orgId, {
    actorId: canManageOrg(user) ? requestedActor ?? undefined : user.id,
    entityType: optionalString(req.query.entityType, 'entityType', 30) ?? undefined,
    limit: clampInt(req.query.limit, 50, 1, 200),
    offset: clampInt(req.query.offset, 0, 0, 1_000_000),
  });
  res.json({ activity });
});

export default router;
