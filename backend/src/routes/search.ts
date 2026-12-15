import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { searchAll } from '../services/search';

const SEARCHABLE = ['asset', 'ticket', 'employee', 'document'];

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const term = String(req.query.q || '').trim();
  if (term.length < 2) {
    res.json({ query: term, results: [] });
    return;
  }
  const requested = req.query.types ? String(req.query.types).split(',') : SEARCHABLE;
  const types = requested.filter((type) => SEARCHABLE.includes(type));
  res.json({ query: term, results: searchAll(req.user!, term, types) });
});

export default router;
